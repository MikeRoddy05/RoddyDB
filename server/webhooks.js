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
    (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) ||
    parts[0] >= 224;
}

function isPrivateIpv6(address) {
  const normalized = address.toLowerCase();
  return normalized === "::1" ||
    normalized === "::" ||
    normalized.startsWith("fc") ||
    normalized.startsWith("fd") ||
    normalized.startsWith("fe8") ||
    normalized.startsWith("fe9") ||
    normalized.startsWith("fea") ||
    normalized.startsWith("feb");
}

function isPrivateAddress(address) {
  const version = isIP(address);
  return version === 4
    ? isPrivateIpv4(address)
    : version === 6 && isPrivateIpv6(address);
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

  const isLocalhost = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  if (url.protocol === "http:" && (process.env.NODE_ENV === "production" || !isLocalhost)) {
    throw new Error("Webhook URL must use HTTPS");
  }
  if (!["http:", "https:"].includes(url.protocol)) {
    throw new Error("Webhook URL must use HTTP or HTTPS");
  }

  if (isLocalhost) {
    return {
      address: "127.0.0.1",
      hostname: url.hostname,
      url
    };
  }

  const ipVersion = isIP(url.hostname);
  if (ipVersion && isPrivateAddress(url.hostname)) {
    throw new Error("Private webhook addresses are not allowed");
  }

  const addresses = await lookup(url.hostname, { all: true });
  if (!addresses.length || addresses.some(({ address }) => isPrivateAddress(address))) {
    throw new Error("Private webhook addresses are not allowed");
  }

  return {
    address: addresses[0].address,
    hostname: url.hostname,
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
