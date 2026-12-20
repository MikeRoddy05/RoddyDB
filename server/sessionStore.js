const { randomBytes } = require("node:crypto");
const pool = require("./db");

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
      accessToken,
      idToken,
      refreshToken,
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
  return result.rows[0] || null;
}

async function updateSession(id, { accessToken, idToken, expiresAt }) {
  await pool.query(
    `UPDATE roddy_auth_sessions
     SET access_token = $2, id_token = $3, access_expires_at = $4, last_used_at = NOW()
     WHERE id = $1 AND expires_at > NOW()`,
    [id, accessToken, idToken, expiresAt]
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
