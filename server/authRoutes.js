const express = require("express");
const { createHash, randomBytes } = require("node:crypto");
const {
  consumeFlow,
  createFlow,
  createSession,
  deleteSession,
  getSession
} = require("./sessionStore");
const {
  getValidSession,
  verifyCognitoAccessToken,
  verifyCognitoIdToken
} = require("./auth");

const router = express.Router();
const authority = process.env.COGNITO_AUTHORITY?.replace(/\/$/, "");
const clientId = process.env.COGNITO_CLIENT_ID;
const cognitoDomain = process.env.COGNITO_DOMAIN?.replace(/\/$/, "");
const callbackUri = process.env.AUTH_CALLBACK_URI || "http://localhost:5173/api/auth/callback";
const frontendUri = process.env.AUTH_FRONTEND_URI || "http://localhost:5173/";
const production = process.env.NODE_ENV === "production";
const cookieSecure = process.env.AUTH_COOKIE_SECURE === "true";
const sessionCookie = "roddy_session";

if (production && !cookieSecure) {
  throw new Error("AUTH_COOKIE_SECURE=true is required when NODE_ENV=production");
}

function cookieOptions(maxAge) {
  return {
    httpOnly: true,
    secure: cookieSecure,
    sameSite: "lax",
    path: "/",
    maxAge
  };
}

function getCookie(req, name) {
  const cookie = req.headers.cookie
    ?.split(";")
    .map((item) => item.trim())
    .find((item) => item.startsWith(`${name}=`));
  return cookie ? decodeURIComponent(cookie.slice(name.length + 1)) : null;
}

function decodeJwtPayload(token) {
  const segment = token.split(".")[1];
  if (!segment) throw new Error("Malformed ID token");
  return JSON.parse(Buffer.from(segment, "base64url").toString("utf8"));
}

router.get("/config", (req, res) => {
  if (!authority || !clientId) {
    return res.status(500).json({ error: "Authentication is not configured" });
  }

  const userPoolId = authority.split("/").pop();
  const regionMatch = authority.match(/cognito-idp\.([^.]+(?:-[^.]+)+)\.amazonaws\.com/);
  if (!regionMatch || !userPoolId) {
    return res.status(500).json({ error: "Authentication is not configured" });
  }

  res.json({ userPoolId, clientId, region: regionMatch[1] });
});

router.post("/session", express.json(), async (req, res) => {
  try {
    const accessToken = typeof req.body?.accessToken === "string" ? req.body.accessToken : "";
    const idToken = typeof req.body?.idToken === "string" ? req.body.idToken : "";
    const refreshToken = typeof req.body?.refreshToken === "string" ? req.body.refreshToken : "";
    if (!accessToken || !idToken || !refreshToken) {
      return res.status(400).json({ error: "Cognito tokens are required" });
    }

    const accessPayload = await verifyCognitoAccessToken(accessToken);
    const idPayload = await verifyCognitoIdToken(idToken);
    if (accessPayload.sub !== idPayload.sub) {
      throw new Error("Cognito ID and access tokens do not match");
    }

    const expiresAt = new Date(accessPayload.exp * 1000);
    const sessionId = await createSession({
      sub: accessPayload.sub,
      accessToken,
      idToken,
      refreshToken,
      expiresAt
    });

    res.cookie(sessionCookie, sessionId, cookieOptions(
      Number(process.env.AUTH_SESSION_MAX_AGE_DAYS || 7) * 86400000
    ));
    res.json({ ok: true });
  } catch (error) {
    console.error("Custom authentication failed:", error.message);
    res.status(401).json({ error: "Could not complete authentication" });
  }
});

function tokenEndpoint() {
  return `${cognitoDomain}/oauth2/token`;
}

async function exchangeCode(code, verifier) {
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    client_id: clientId,
    code,
    redirect_uri: callbackUri,
    code_verifier: verifier
  });

  const response = await fetch(tokenEndpoint(), {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body
  });

  if (!response.ok) {
    const responseBody = await response.text();
    throw new Error(
      `Cognito code exchange failed with ${response.status}: ${responseBody}`
    );
  }

  return response.json();
}

router.get("/login", async (req, res) => {
  if (!authority || !clientId || !cognitoDomain) {
    return res.status(500).json({ error: "Authentication is not configured" });
  }

  const flowId = randomBytes(32).toString("base64url");
  const state = `${flowId}.${randomBytes(32).toString("base64url")}`;
  const verifier = randomBytes(64).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  await createFlow(flowId, state, verifier, new Date(Date.now() + 600000));

  const params = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: callbackUri,
    scope: "openid email phone profile",
    state,
    code_challenge: challenge,
    code_challenge_method: "S256"
  });

  res.redirect(`${cognitoDomain}/oauth2/authorize?${params.toString()}`);
});

router.get("/callback", async (req, res) => {
  const state = typeof req.query.state === "string" ? req.query.state : "";
  const code = typeof req.query.code === "string" ? req.query.code : "";
  const flowId = state.split(".")[0];

  if (!flowId || !state || !code) {
    return res.status(400).json({ error: "Invalid authentication callback" });
  }

  try {
    const verifier = await consumeFlow(flowId, state);
    if (!verifier) {
      return res.status(400).json({ error: "Invalid authentication state" });
    }

    const tokens = await exchangeCode(code, verifier);
    const payload = await verifyCognitoAccessToken(tokens.access_token);
    const idProfile = await verifyCognitoIdToken(tokens.id_token);
    if (idProfile.sub !== payload.sub) {
      throw new Error("Cognito ID and access tokens do not match");
    }

    const sessionId = await createSession({
      sub: payload.sub,
      accessToken: tokens.access_token,
      idToken: tokens.id_token,
      refreshToken: tokens.refresh_token,
      expiresAt: new Date(Date.now() + (tokens.expires_in || 3600) * 1000)
    });

    res.cookie(sessionCookie, sessionId, cookieOptions(
      Number(process.env.AUTH_SESSION_MAX_AGE_DAYS || 7) * 86400000
    ));
    res.redirect(frontendUri);
  } catch (error) {
    console.error("Authentication callback failed:", error);
    res.status(401).json({ error: "Could not complete authentication" });
  }
});

router.get("/session", async (req, res) => {
  try {
    const session = await getValidSession(req);
    if (!session) {
      return res.status(401).json({ error: "Authentication required" });
    }
    res.json({ profile: session.profile });
  } catch (error) {
    console.error(error.message);
    res.status(401).json({ error: "Invalid or expired authentication" });
  }
});

function trustedLogoutOrigin(req) {
  const origin = req.get("origin");
  if (!origin) return false;
  const allowedOrigins = [frontendUri, callbackUri]
    .map((uri) => {
      try {
        return new URL(uri).origin;
      } catch {
        return null;
      }
    })
    .filter(Boolean);
  return allowedOrigins.includes(origin);
}

async function revokeRefreshToken(refreshToken) {
  if (!refreshToken || !cognitoDomain || !clientId) return;
  const body = new URLSearchParams({
    token: refreshToken,
    client_id: clientId
  });
  const response = await fetch(`${cognitoDomain}/oauth2/revoke`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body
  });
  if (!response.ok) {
    throw new Error(`Cognito refresh-token revocation failed with ${response.status}`);
  }
}

router.post("/logout", async (req, res) => {
  if (!trustedLogoutOrigin(req)) {
    return res.status(403).json({ error: "Invalid logout origin" });
  }

  const sessionId = getCookie(req, sessionCookie);
  let refreshToken = null;
  if (sessionId) {
    const session = await getSession(sessionId);
    refreshToken = session?.refresh_token || null;
  }
  try {
    await revokeRefreshToken(refreshToken);
  } catch (error) {
    console.error("Cognito refresh-token revocation failed:", error.message);
  }
  if (sessionId) await deleteSession(sessionId);
  res.clearCookie(sessionCookie, { path: "/" });

  const params = new URLSearchParams({
    client_id: clientId,
    logout_uri: frontendUri
  });
  res.json({ logoutUrl: `${cognitoDomain}/logout?${params.toString()}` });
});

module.exports = router;
