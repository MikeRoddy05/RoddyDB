const { createCipheriv, createDecipheriv, randomBytes } = require("node:crypto");
const pool = require("./db");

const encryptionPrefix = "enc:v1:";

function encryptionKey() {
  const configured = process.env.AUTH_TOKEN_ENCRYPTION_KEY;
  if (!configured) {
    throw new Error("AUTH_TOKEN_ENCRYPTION_KEY is not configured");
  }

  let key;
  if (/^[0-9a-f]{64}$/i.test(configured)) {
    key = Buffer.from(configured, "hex");
  } else {
    key = Buffer.from(configured, "base64");
  }
  if (key.length !== 32) {
    throw new Error("AUTH_TOKEN_ENCRYPTION_KEY must be 32 bytes");
  }
  return key;
}

function encryptToken(value) {
  if (typeof value !== "string" || !value) return value;
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${encryptionPrefix}${iv.toString("base64url")}.${tag.toString("base64url")}.${ciphertext.toString("base64url")}`;
}

function decryptToken(value) {
  if (typeof value !== "string" || !value) return value;
  if (!value.startsWith(encryptionPrefix)) {
    throw new Error("Stored authentication credential is not encrypted");
  }

  const parts = value.slice(encryptionPrefix.length).split(".");
  if (parts.length !== 3) throw new Error("Invalid encrypted authentication credential");
  const iv = Buffer.from(parts[0], "base64url");
  const tag = Buffer.from(parts[1], "base64url");
  const ciphertext = Buffer.from(parts[2], "base64url");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}

function decryptSessionCredentials(session) {
  if (!session) return session;
  return {
    ...session,
    access_token: decryptToken(session.access_token),
    id_token: decryptToken(session.id_token),
    refresh_token: decryptToken(session.refresh_token)
  };
}

function createId() {
  return randomBytes(32).toString("base64url");
}

async function createFlow(id, state, codeVerifier, expiresAt) {
  await pool.query("DELETE FROM roddy_auth_flows WHERE expires_at <= NOW()");
  await pool.query(
    `INSERT INTO roddy_auth_flows (id, state, code_verifier, expires_at)
     VALUES ($1, $2, $3, $4)`,
    [id, state, codeVerifier, expiresAt]
  );
}

async function consumeFlow(id, state) {
  const result = await pool.query(
    `DELETE FROM roddy_auth_flows
     WHERE id = $1 AND state = $2 AND expires_at > NOW()
     RETURNING code_verifier`,
    [id, state]
  );
  return result.rows[0]?.code_verifier || null;
}

async function createSession({ sub, accessToken, idToken, refreshToken, expiresAt }) {
  const id = createId();
  await pool.query(
    `INSERT INTO roddy_auth_sessions
       (id, cognito_sub, access_token, id_token, refresh_token, access_expires_at, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      id,
      sub,
      encryptToken(accessToken),
      encryptToken(idToken),
      encryptToken(refreshToken),
      expiresAt,
      new Date(Date.now() + Number(process.env.AUTH_SESSION_MAX_AGE_DAYS || 7) * 86400000)
    ]
  );
  return id;
}

async function getSession(id) {
  const result = await pool.query(
    `SELECT *
     FROM roddy_auth_sessions
     WHERE id = $1 AND expires_at > NOW()`,
    [id]
  );
  return decryptSessionCredentials(result.rows[0] || null);
}

async function updateSession(id, { accessToken, idToken, expiresAt }) {
  await pool.query(
    `UPDATE roddy_auth_sessions
     SET access_token = $2, id_token = $3, access_expires_at = $4, last_used_at = NOW()
     WHERE id = $1 AND expires_at > NOW()`,
    [id, encryptToken(accessToken), encryptToken(idToken), expiresAt]
  );
}

async function deleteSession(id) {
  await pool.query("DELETE FROM roddy_auth_sessions WHERE id = $1", [id]);
}

async function cleanupExpiredAuthData() {
  await pool.query("DELETE FROM roddy_auth_flows WHERE expires_at <= NOW()");
  await pool.query("DELETE FROM roddy_auth_sessions WHERE expires_at <= NOW()");
}

module.exports = {
  cleanupExpiredAuthData,
  consumeFlow,
  createFlow,
  createSession,
  deleteSession,
  getSession,
  updateSession
};
