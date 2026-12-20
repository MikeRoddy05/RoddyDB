const { createHmac, randomBytes } = require("node:crypto");
const { lookup } = require("node:dns").promises;
const { isIP } = require("node:net");
const http = require("node:http");
const https = require("node:https");
const pool = require("./db");

function isPrivateIpv4(address) {
  const parts = address.split(".").map(Number);
  return parts[0] === 10 ||
    parts[0] === 127 ||
    parts[0] === 0 ||
    (parts[0] === 169 && parts[1] === 254) ||
    (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) ||
    (parts[0] === 192 && parts[1] === 168) ||
    (parts[0] === 192 && parts[1] === 0 && (parts[2] === 0 || parts[2] === 2)) ||
    (parts[0] === 192 && parts[1] === 88 && parts[2] === 99) ||
    (parts[0] === 198 && (parts[1] === 18 || parts[1] === 19)) ||
    (parts[0] === 198 && parts[1] === 51 && parts[2] === 100) ||
    (parts[0] === 203 && parts[1] === 0 && parts[2] === 113) ||
    (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) ||
    parts[0] >= 224;
}

function isPrivateIpv6(address) {
  const normalized = address.toLowerCase();
  if (normalized.startsWith("::ffff:")) {
    const tail = normalized.slice(7);
    if (tail.includes(".")) {
      if (isIP(tail) === 4) return isPrivateIpv4(tail);
    } else {
      const segments = tail.split(":");
      if (segments.length === 2) {
        const high = Number.parseInt(segments[0], 16);
        const low = Number.parseInt(segments[1], 16);
        if (Number.isFinite(high) && Number.isFinite(low)) {
          return isPrivateIpv4(`${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`);
        }
      }
    }
  }
  if (normalized.startsWith("::") && normalized.includes(".")) {
    const dotted = normalized.match(/([0-9.]+)$/)?.[1];
    if (dotted && isIP(dotted) === 4) return isPrivateIpv4(dotted);
  }
  return normalized === "::1" ||
    normalized === "::" ||
    /^f[cd][0-9a-f]{2}:/.test(normalized) ||
    /^fe[89ab][0-9a-f]:/.test(normalized) ||
    /^fe[c-f][0-9a-f]:/.test(normalized) ||
    normalized === "2001:db8::" ||
    normalized.startsWith("2001:db8:") ||
    normalized.startsWith("2001:0000:") ||
    normalized.startsWith("2001:2:") ||
    normalized.startsWith("2001:20:") ||
    /^3fff:[0-9a-f]{0,3}:/.test(normalized) ||
    normalized.startsWith("2002:");
}

function isPrivateAddress(address) {
  const normalized = address.replace(/^\[|\]$/g, "").split("%")[0];
  const version = isIP(normalized);
  return version === 4
    ? isPrivateIpv4(normalized)
    : version === 6
      ? isPrivateIpv6(normalized) ||
        (Number.parseInt(normalized.split(":")[0], 16) & 0xe000) !== 0x2000
      : true;
}

async function resolveWebhookTarget(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error("Invalid webhook URL");
  }

  if (url.username || url.password || url.hash) {
    throw new Error("Invalid webhook URL");
  }

  const hostname = url.hostname.replace(/^\[|\]$/g, "").replace(/\.+$/, "").toLowerCase();
  if (hostname === "localhost" || hostname.endsWith(".localhost")) {
    throw new Error("Local webhook addresses are not allowed");
  }
  if (url.protocol === "http:") {
    throw new Error("Webhook URL must use HTTPS");
  }
  if (!["http:", "https:"].includes(url.protocol)) {
    throw new Error("Webhook URL must use HTTP or HTTPS");
  }

  const ipVersion = isIP(hostname);
  if (ipVersion && isPrivateAddress(hostname)) {
    throw new Error("Private webhook addresses are not allowed");
  }

  const addresses = await lookup(hostname, { all: true });
  if (!addresses.length || addresses.some(({ address }) => isPrivateAddress(address))) {
    throw new Error("Private webhook addresses are not allowed");
  }

  return {
    address: addresses[0].address,
    hostname,
    url
  };
}

async function validateWebhookUrl(value) {
  const target = await resolveWebhookTarget(value);
  return target.url.toString();
}

function sendWebhook(target, { body, headers, timeoutMs = 5000 }) {
  return new Promise((resolve, reject) => {
    const client = target.url.protocol === "https:" ? https : http;
    const request = client.request({
      protocol: target.url.protocol,
      hostname: target.address,
      port: target.url.port || undefined,
      method: "POST",
      path: `${target.url.pathname}${target.url.search}`,
      headers: {
        ...headers,
        Host: target.url.host
      },
      servername: target.url.protocol === "https:" ? target.hostname : undefined,
      rejectUnauthorized: true
    }, (response) => {
      response.resume();
      response.on("end", () => resolve(response));
    });

    request.setTimeout(timeoutMs, () => {
      request.destroy(new Error("Webhook request timed out"));
    });
    request.on("error", reject);
    request.end(body);
  });
}

function createWebhookSecret() {
  return randomBytes(32).toString("base64url");
}

function createSignature(secret, timestamp, body) {
  return createHmac("sha256", secret)
    .update(`${timestamp}.${body}`)
    .digest("hex");
}

async function deliverWebhookEvent(tableId, event, recordId = null, receiverId = null) {
  const result = await pool.query(
    `SELECT t.name, t.public_endpoint_id,
            r.id AS receiver_id, r.url, r.secret
     FROM roddy_tables t
     JOIN roddy_webhook_receivers r ON r.table_id = t.id
     WHERE t.id = $1
       AND t.public_endpoint_enabled = true
       AND ($2::bigint IS NULL OR r.id = $2::bigint)`,
    [tableId, receiverId]
  );

  if (!result.rows.length) {
    return { delivered: false, reason: "Webhook receiver is not configured" };
  }

  const table = result.rows[0];
  const timestamp = String(Math.floor(Date.now() / 1000));
  const payload = {
    event,
    occurredAt: new Date().toISOString(),
    table: {
      id: Number(tableId),
      name: table.name,
      endpointId: table.public_endpoint_id
    },
    record: recordId == null ? undefined : { id: Number(recordId) }
  };
  const body = JSON.stringify(payload);
  const deliveries = await Promise.all(result.rows.map(async (receiver) => {
    const target = await resolveWebhookTarget(receiver.url);
    const signature = createSignature(receiver.secret, timestamp, body);
    const headers = {
      "Content-Type": "application/json",
      "User-Agent": "RoddyDB-Webhooks/1",
      "X-Roddy-Event": event,
      "X-Roddy-Timestamp": timestamp,
      "X-Roddy-Signature": `sha256=${signature}`
    };

    let lastError;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const response = await sendWebhook(target, { body, headers });
        if (response.statusCode >= 200 && response.statusCode < 300) {
          return {
            receiverId: receiver.receiver_id,
            delivered: true,
            status: response.statusCode
          };
        }
        lastError = new Error(`Webhook returned ${response.status}`);
      } catch (error) {
        lastError = error;
      }

      if (attempt < 2) {
        await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
      }
    }

    return {
      receiverId: receiver.receiver_id,
      delivered: false,
      error: lastError?.message || "Webhook delivery failed"
    };
  }));

  const delivered = deliveries.some((delivery) => delivery.delivered);
  if (!delivered) {
    throw new Error(deliveries.map((delivery) => delivery.error).join("; "));
  }

  return { delivered: true, deliveries };
}

function queueWebhookEvent(tableId, event, recordId = null) {
  void deliverWebhookEvent(tableId, event, recordId)
    .catch((error) => console.error("Webhook delivery failed:", error.message));
}

module.exports = {
  createWebhookSecret,
  deliverWebhookEvent,
  queueWebhookEvent,
  resolveWebhookTarget,
  sendWebhook,
  validateWebhookUrl
};
