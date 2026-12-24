const { createPublicKey, verify } = require("node:crypto");
const { getSession, updateSession } = require("./sessionStore");

const authority = process.env.COGNITO_AUTHORITY?.replace(/\/$/, "");
const clientId = process.env.COGNITO_CLIENT_ID;
const sessionCookie = "roddy_session";
let jwksPromise;

function configurationError(message) {
  const error = new Error(message);
  error.code = "AUTH_CONFIG";
  return error;
}

async function getCognitoJwks() {
  if (!authority) {
    throw configurationError("COGNITO_AUTHORITY is not configured");
  }

  if (!jwksPromise) {
    jwksPromise = fetch(`${authority}/.well-known/jwks.json`)
      .then(async (response) => {
        if (!response.ok) {
          const error = new Error(`Cognito JWKS request failed with ${response.status}`);
          error.code = "JWKS_FETCH";
          throw error;
        }
        return response.json();
      })
      .catch((error) => {
        jwksPromise = null;
        throw error;
      });
  }

  return jwksPromise;
}

function decodeJsonSegment(segment) {
  return JSON.parse(Buffer.from(segment, "base64url").toString("utf8"));
}

async function verifyCognitoAccessToken(token) {
  if (!clientId) {
    throw configurationError("COGNITO_CLIENT_ID is not configured");
  }

  const segments = token.split(".");
  if (segments.length !== 3) {
    throw new Error("Malformed JWT");
  }

  const header = decodeJsonSegment(segments[0]);
  const payload = decodeJsonSegment(segments[1]);

  if (header.alg !== "RS256" || !header.kid) {
    throw new Error("Unsupported JWT");
  }
  if (payload.iss !== authority) {
    throw new Error("Invalid issuer");
  }
  if (payload.token_use !== "access") {
    throw new Error("Invalid token type");
  }
  if (payload.client_id !== clientId) {
    throw new Error("Invalid client");
  }
  if (typeof payload.sub !== "string" || !payload.sub) {
    throw new Error("Missing subject");
  }
  if (typeof payload.exp !== "number" || payload.exp <= Math.floor(Date.now() / 1000)) {
    throw new Error("Expired token");
  }

  const jwks = await getCognitoJwks();
  const jwk = jwks.keys?.find((key) => key.kid === header.kid);
  if (!jwk) {
    throw new Error("Signing key not found");
  }

  const publicKey = createPublicKey({ key: jwk, format: "jwk" });
  const signature = Buffer.from(segments[2], "base64url");
  const signedData = Buffer.from(`${segments[0]}.${segments[1]}`);

  if (!verify("RSA-SHA256", signedData, publicKey, signature)) {
    throw new Error("Invalid signature");
  }

  return payload;
}

async function verifyCognitoIdToken(token) {
  if (!clientId) {
    throw configurationError("COGNITO_CLIENT_ID is not configured");
  }

  const segments = token.split(".");
  if (segments.length !== 3) {
    throw new Error("Malformed JWT");
  }

  const header = decodeJsonSegment(segments[0]);
  const payload = decodeJsonSegment(segments[1]);
  if (header.alg !== "RS256" || !header.kid) {
    throw new Error("Unsupported JWT");
  }
  if (payload.iss !== authority) {
    throw new Error("Invalid issuer");
  }
  if (payload.token_use !== "id") {
    throw new Error("Invalid token type");
  }
  if (payload.aud !== clientId) {
    throw new Error("Invalid client");
  }
  if (typeof payload.sub !== "string" || !payload.sub) {
    throw new Error("Missing subject");
  }
  if (typeof payload.exp !== "number" || payload.exp <= Math.floor(Date.now() / 1000)) {
    throw new Error("Expired token");
  }

  const jwks = await getCognitoJwks();
  const jwk = jwks.keys?.find((key) => key.kid === header.kid);
  if (!jwk) {
    throw new Error("Signing key not found");
  }

  const publicKey = createPublicKey({ key: jwk, format: "jwk" });
  const signature = Buffer.from(segments[2], "base64url");
  const signedData = Buffer.from(`${segments[0]}.${segments[1]}`);
  if (!verify("RSA-SHA256", signedData, publicKey, signature)) {
    throw new Error("Invalid signature");
  }

  return payload;
}

async function requireCognitoAuth(req, res, next) {
  try {
    const session = await getValidSession(req);
    if (!session) {
      return res.status(401).json({ error: "Authentication required" });
    }
    req.user = { sub: session.sub };
    next();
  } catch (error) {
    if (error.code === "AUTH_CONFIG") {
      console.error(error.message);
      return res.status(500).json({ error: "Authentication is not configured" });
    }
    if (error.code === "JWKS_FETCH") {
      console.error(error.message);
      return res.status(503).json({ error: "Could not validate authentication" });
    }
    return res.status(401).json({ error: "Invalid or expired authentication" });
  }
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

async function refreshTokens(refreshToken) {
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    client_id: clientId,
    refresh_token: refreshToken
  });

  const cognitoDomain = process.env.COGNITO_DOMAIN?.replace(/\/$/, "");
  if (!cognitoDomain) {
    throw configurationError("COGNITO_DOMAIN is not configured");
  }

  const response = await fetch(`${cognitoDomain}/oauth2/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body
  });

  if (!response.ok) {
    throw new Error(`Cognito refresh failed with ${response.status}`);
  }

  return response.json();
}

async function getValidSession(req) {
  const sessionId = getCookie(req, sessionCookie);
  if (!sessionId) {
    return null;
  }

  const session = await getSession(sessionId);
  if (!session) {
    return null;
  }

  let accessToken = session.access_token;
  let idToken = session.id_token;
  let expiresAt = new Date(session.access_expires_at);

  if (expiresAt.getTime() <= Date.now() + 60000) {
    const refreshed = await refreshTokens(session.refresh_token);
    accessToken = refreshed.access_token;
    idToken = refreshed.id_token || idToken;
    expiresAt = new Date(Date.now() + (refreshed.expires_in || 3600) * 1000);
    await updateSession(sessionId, { accessToken, idToken, expiresAt });
  }

  const payload = await verifyCognitoAccessToken(accessToken);
  const profile = await verifyCognitoIdToken(idToken);
  if (profile.sub !== payload.sub) {
    throw new Error("Cognito ID and access tokens do not match");
  }

  return {
    sessionId,
    sub: payload.sub,
    profile: {
      sub: profile.sub,
      email: profile.email,
      name: profile.name,
      preferred_username: profile.preferred_username
    }
  };
}

module.exports = {
  getValidSession,
  requireCognitoAuth,
  verifyCognitoAccessToken,
  verifyCognitoIdToken
};
