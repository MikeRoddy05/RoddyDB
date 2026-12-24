const express = require("express");
const path = require("node:path");
const fs = require("node:fs/promises");
const { randomUUID } = require("node:crypto");
const pool = require("./db");
const { requireCognitoAuth } = require("./auth");
const authRoutes = require("./authRoutes");
const { createUploadUrl, verifyUploadUrl } = require("./uploadUrls");
const { storedFilePath } = require("./storedFiles");
const { removeUnusedRecordImages, uploadFilename } = require("./recordImageCleanup");
const { verifyStoredFileUrl } = require("./uploadUrls");
const { serializePublicDatabase, serializePublicTable, verifyApiKey } = require("./publicApi");

const app = express();
const PORT = Number(process.env.PORT) || 3001;

const uploadDirectory = path.join(__dirname, "uploads");
const imageExtensions = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "image/avif": ".avif",
  "image/bmp": ".bmp"
};

app.get("/api/uploads/:filename", (req, res) => {
  const filename = req.params.filename;
  const subject = req.query.sub;
  const expiration = req.query.exp;
  const suppliedSignature = req.query.sig;

  if (!verifyUploadUrl(filename, subject, expiration, suppliedSignature)) {
    return res.status(403).json({ error: "Invalid or expired upload URL" });
  }

  const filePath = path.join(uploadDirectory, filename);
  if (path.basename(filePath) !== filename) {
    return res.status(404).json({ error: "Upload not found" });
  }

  res.sendFile(filePath, (error) => {
    if (error && !res.headersSent) {
      res.status(404).json({ error: "Upload not found" });
    }
  });
});

app.post("/api/uploads", requireCognitoAuth, express.raw({ type: "image/*", limit: "20mb" }), async (req, res) => {
  const type = (req.get("Content-Type") || "").split(";")[0].trim().toLowerCase();
  const extension = imageExtensions[type];
  if (!extension || !Buffer.isBuffer(req.body) || !req.body.length) {
    return res.status(400).json({ error: "Choose a supported image file" });
  }

  try {
    await fs.mkdir(uploadDirectory, { recursive: true });
    const filename = randomUUID() + extension;
    await fs.writeFile(path.join(uploadDirectory, filename), req.body);
    res.status(201).json({
      url: createUploadUrl(filename, req.user.sub)
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Could not save image" });
  }
});

app.use(express.json());

app.delete("/api/uploads", requireCognitoAuth, async (req, res) => {
  let url;
  try { url = new URL(req.body?.url, "http://localhost"); } catch { return res.sendStatus(400); }
  const filename = uploadFilename(url.pathname);
  if (!filename || url.searchParams.get("sub") !== req.user.sub ||
      !verifyUploadUrl(filename, req.user.sub, url.searchParams.get("exp"), url.searchParams.get("sig"))) {
    return res.sendStatus(400);
  }
  try {
    await removeUnusedRecordImages(pool, { image: url.pathname }, ["image"]);
    res.json({ ok: true });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Could not remove image" });
  }
});
app.use("/api/auth", authRoutes);
app.use("/api/databases", requireCognitoAuth, require("./databases"));
app.use("/api/following", requireCognitoAuth, require("./following"));

app.get("/api/public/databases/:publicId", async (req, res) => {
  try {
    const databaseResult = await pool.query(
      `SELECT id, name, description, owner_cognito_sub, public_id
       FROM roddy_databases
       WHERE public_id = $1 AND public_enabled = true`,
      [req.params.publicId]
    );

    if (!databaseResult.rows.length) {
      return res.status(404).json({ error: "Public database not found" });
    }

    const database = databaseResult.rows[0];
    const [tables, fields, records, blocks] = await Promise.all([
      pool.query(
        "SELECT * FROM roddy_tables WHERE database_id = $1 ORDER BY id",
        [database.id]
      ),
      pool.query(
        `SELECT f.id, f.table_id, f.name, f.type, f.position
         FROM roddy_fields f
         JOIN roddy_tables t ON t.id = f.table_id
         WHERE t.database_id = $1
         ORDER BY f.table_id, f.position, f.id`,
        [database.id]
      ),
      pool.query(
        `SELECT r.id, r.table_id, r.record_values, r.detail_field_ids
         FROM roddy_records r
         JOIN roddy_tables t ON t.id = r.table_id
         WHERE t.database_id = $1
         ORDER BY r.table_id, r.id`,
        [database.id]
      ),
      pool.query(
        "SELECT * FROM roddy_overview_blocks WHERE database_id = $1 ORDER BY position, id",
        [database.id]
      )
    ]);

    res.json(serializePublicDatabase(
      database,
      tables.rows,
      fields.rows,
      records.rows,
      blocks.rows,
      database.owner_cognito_sub
    ));
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Could not load public database" });
  }
});

app.options("/api/public/tables/:endpointId", (req, res) => {
  res.set({
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Allow-Methods": "GET, OPTIONS"
  });
  res.sendStatus(204);
});

app.get("/api/public/tables/:endpointId", async (req, res) => {
  res.set("Access-Control-Allow-Origin", "*");

  const authorization = req.get("Authorization");
  const bearer = authorization?.match(/^Bearer ([^\s]+)$/i)?.[1];
  const apiKey = bearer || req.get("X-API-Key");

  try {
    const tableResult = await pool.query(
      `SELECT t.id, t.name, t.database_id, d.owner_cognito_sub, t.public_api_key_hash
       FROM roddy_tables t
       JOIN roddy_databases d ON d.id = t.database_id
       WHERE t.public_endpoint_id = $1
         AND t.public_endpoint_enabled = true`,
      [req.params.endpointId]
    );

    if (!tableResult.rows.length ||
        !verifyApiKey(apiKey, tableResult.rows[0].public_api_key_hash)) {
      return res.status(401).json({ error: "Invalid public endpoint key" });
    }

    const table = tableResult.rows[0];
    const [tables, fields, records] = await Promise.all([
      pool.query(
        "SELECT id, name FROM roddy_tables WHERE database_id = $1 ORDER BY id",
        [table.database_id]
      ),
      pool.query(
        `SELECT f.id, f.table_id, f.name, f.type
         FROM roddy_fields f
         JOIN roddy_tables t ON t.id = f.table_id
         WHERE t.database_id = $1
         ORDER BY f.table_id, f.position, f.id`,
        [table.database_id]
      ),
      pool.query(
        `SELECT r.id, r.table_id, r.record_values
         FROM roddy_records r
         JOIN roddy_tables t ON t.id = r.table_id
         WHERE t.database_id = $1
         ORDER BY r.table_id, r.id`,
        [table.database_id]
      )
    ]);

    res.json(serializePublicTable(
      table,
      tables.rows,
      fields.rows,
      records.rows
    ));
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Could not load public table" });
  }
});

app.options("/api/public/files/:tableId/:fileId", (req, res) => {
  res.set({
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "GET, OPTIONS"
  });
  res.sendStatus(204);
});

app.get("/api/public/files/:tableId/:fileId", async (req, res) => {
  res.set("Access-Control-Allow-Origin", "*");
  if (!verifyStoredFileUrl(
    req.params.tableId,
    req.params.fileId,
    req.query.sub,
    req.query.exp,
    req.query.sig
  )) {
    return res.status(403).json({ error: "Invalid or expired file URL" });
  }

  const file = storedFilePath(req.params.tableId, req.params.fileId);
  if (!file) return res.status(404).json({ error: "File not found" });

  try {
    await fs.access(file);
    res.download(file, typeof req.query.name === "string" ? req.query.name : "file");
  } catch {
    if (!res.headersSent) res.status(404).json({ error: "File not found" });
  }
});

app.get("/api/health", async (req, res) => {
  try {
    await pool.query("SELECT 1");

    res.json({
      status: "ok",
      database: "connected"
    });
  } catch (error) {
    res.status(503).json({
      status: "error",
      database: "disconnected"
    });
  }
});

async function startServer() {
  await pool.query("SELECT 1");

  app.listen(PORT, "127.0.0.1", () => {
    console.log(`RoddyDB backend running on http://localhost:${PORT}`);
  });
}

startServer().catch((error) => {
  console.error("Could not start RoddyDB:", error.message);
  process.exitCode = 1;
});
