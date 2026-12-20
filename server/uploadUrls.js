const { createHmac, timingSafeEqual, randomBytes } = require("node:crypto");

const secret = randomBytes(32);
const lifetimeSeconds = 60 * 60;

function getExpiration() {
  return Math.floor(Date.now() / 1000) + lifetimeSeconds;
}

function signature(filename, subject, expiration) {
  return createHmac("sha256", secret)
    .update(`${filename}:${subject}:${expiration}`)
    .digest("base64url");
}

function createUploadUrl(filename, subject) {
  const expiration = getExpiration();
  const params = new URLSearchParams({
    exp: String(expiration),
    sub: subject,
    sig: signature(filename, subject, expiration)
  });

  return `/api/uploads/${encodeURIComponent(filename)}?${params.toString()}`;
}

function verifyUploadUrl(filename, subject, expiration, suppliedSignature) {
  if (!subject || !expiration || !suppliedSignature) {
    return false;
  }

  const expirationNumber = Number(expiration);
  if (!Number.isInteger(expirationNumber) || expirationNumber <= Math.floor(Date.now() / 1000)) {
    return false;
  }

  const expected = signature(filename, subject, expirationNumber);
  const expectedBuffer = Buffer.from(expected);
  const suppliedBuffer = Buffer.from(suppliedSignature);

  return expectedBuffer.length === suppliedBuffer.length &&
    timingSafeEqual(expectedBuffer, suppliedBuffer);
}

function signStoredUploadUrl(value, subject) {
  if (typeof value !== "string") {
    return value;
  }

  const match = value.match(/^\/api\/uploads\/([^/?#]+)(?:[?#].*)?$/);
  if (!match) {
    return value;
  }

  try {
    return createUploadUrl(decodeURIComponent(match[1]), subject);
  } catch {
    return value;
  }
}

function createStoredFileUrl(tableId, fileId, name, subject) {
  const expiration = getExpiration();
  const resource = `${tableId}:${fileId}`;
  const params = new URLSearchParams({
    name,
    exp: String(expiration),
    sub: subject,
    sig: signature(resource, subject, expiration)
  });

  return `/api/public/files/${encodeURIComponent(tableId)}/${encodeURIComponent(fileId)}?${params.toString()}`;
}

function verifyStoredFileUrl(tableId, fileId, subject, expiration, suppliedSignature) {
  return verifyUploadUrl(`${tableId}:${fileId}`, subject, expiration, suppliedSignature);
}

module.exports = {
  createUploadUrl,
  createStoredFileUrl,
  signStoredUploadUrl,
  verifyStoredFileUrl,
  verifyUploadUrl
};
