const { normalizeSavedViews } = require("./savedTableViews");
const { saveStoredFile, storedFilePath, removeUnusedStoredFiles, removeUnreferencedFile, removeTableStoredFiles } = require("./storedFiles");
const { validateRecordLinks } = require("./recordLinks");
const { removeUnusedRecordImages } = require("./recordImageCleanup");
const express = require("express");
const pool = require("./db");
const { signStoredUploadUrl } = require("./uploadUrls");
const {
  createApiKey,
  createEndpointId,
  hashApiKey
} = require("./publicApi");
const {
  createWebhookSecret,
  deliverWebhookEvent,
  queueWebhookEvent,
  validateWebhookUrl
} = require("./webhooks");

const router = express.Router();

function isPositiveInteger(value) {
  return /^[1-9][0-9]*$/.test(value);
}

async function collectTableAttachments(connection, tableIds) {
  if (!tableIds.length) return [];
  const result = await connection.query(
    `SELECT r.table_id, r.record_values,
       COALESCE(ARRAY(SELECT f.id::text FROM roddy_fields f
         WHERE f.table_id = r.table_id AND lower(f.type) = 'image'), ARRAY[]::text[]) AS image_field_ids
     FROM roddy_records r WHERE r.table_id = ANY($1::int[])`, [tableIds]
  );
  return result.rows;
}

async function cleanupDeletedTableAttachments(tableIds, attachmentRows) {
  for (const row of attachmentRows) {
    try { await removeUnusedRecordImages(pool, row.record_values, row.image_field_ids); }
    catch (error) { console.error("Could not remove an unused table image:", error.message); }
    try { await removeUnusedStoredFiles(pool, row.record_values); }
    catch (error) { console.error("Could not remove an unused table file:", error.message); }
  }
  for (const tableId of tableIds) {
    try { await removeTableStoredFiles(tableId); }
    catch (error) { console.error("Could not remove table file storage:", error.message); }
  }
}

router.param("databaseId", async (req, res, next, databaseId) => {
  if (!isPositiveInteger(databaseId)) {
    return res.status(404).json({ error: "Database not found" });
  }

  try {
    const result = await pool.query(
      "SELECT 1 FROM roddy_databases WHERE id = $1 AND owner_cognito_sub = $2",
      [databaseId, req.user.sub]
    );
    if (!result.rows.length) {
      return res.status(404).json({ error: "Database not found" });
    }
    next();
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Could not verify database ownership" });
  }
});

router.param("tableId", async (req, res, next, tableId) => {
  if (!isPositiveInteger(tableId)) {
    return res.status(404).json({ error: "Table not found" });
  }

  try {
    const result = await pool.query(
      `SELECT 1
       FROM roddy_tables t
       JOIN roddy_databases d ON d.id = t.database_id
       WHERE t.id = $1 AND d.owner_cognito_sub = $2`,
      [tableId, req.user.sub]
    );
    if (!result.rows.length) {
      return res.status(404).json({ error: "Table not found" });
    }
    next();
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Could not verify table ownership" });
  }
});

router.get("/", async (req, res) => {
  try {
    const [databases, tables, fields, records, blocks, webhookReceivers] = await Promise.all([
      pool.query(
        "SELECT * FROM roddy_databases WHERE owner_cognito_sub = $1 ORDER BY id",
        [req.user.sub]
      ),
      pool.query("SELECT * FROM roddy_tables ORDER BY id"),
      pool.query("SELECT * FROM roddy_fields ORDER BY position, id"),
      pool.query("SELECT * FROM roddy_records ORDER BY id"),
      pool.query("SELECT * FROM roddy_overview_blocks ORDER BY position, id"),
      pool.query("SELECT id, table_id, url, created_at FROM roddy_webhook_receivers ORDER BY id")
    ]);

    const result = databases.rows.map((database) => ({
      id: database.id,
      name: database.name,
      description: database.description || "",
      publicEnabled: database.public_enabled ?? false,
      publicId: database.public_id ?? null,
      blocks: blocks.rows.filter((block) => block.database_id === database.id).map((block) => ({
        id: block.id, tableId: block.table_id, title: block.title, type: block.type, config: block.config || {}
      })),

      tables: tables.rows
        .filter((table) => table.database_id === database.id)
        .map((table) => ({
          id: table.id,
          name: table.name,
          savedViews: table.saved_views ?? [],
          cardTitleFieldId: table.card_title_field_id ?? null,
          cardDisplay: table.card_display || {},
          detailFieldIds: table.detail_field_ids ?? null,
          publicEndpointEnabled: table.public_endpoint_enabled ?? false,
          publicEndpointId: table.public_endpoint_id ?? null,
          publicWebhookReceivers: webhookReceivers.rows
            .filter((receiver) => receiver.table_id === table.id)
            .map((receiver) => ({
              id: receiver.id,
              url: receiver.url,
              createdAt: receiver.created_at
            })),

          fields: fields.rows
            .filter((field) => field.table_id === table.id)
            .map((field) => ({
              id: field.id,
              name: field.name,
              type: field.type
            })),

          records: records.rows
            .filter((record) => record.table_id === table.id)
            .map((record) => ({
              id: record.id,
              detailFieldIds: record.detail_field_ids ?? null,
              values: Object.fromEntries(
                Object.entries(record.record_values || {}).map(([fieldId, value]) =>
                  [fieldId, signStoredUploadUrl(value, req.user.sub)]
                )
              )
            }))
        }))
    }));

    res.json(result);
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Could not load databases" });
  }
});

router.post("/", async (req, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const description = typeof req.body?.description === "string"
    ? req.body.description.trim()
    : "";

  if (!name) {
    return res.status(400).json({ error: "Database name is required" });
  }

  try {
    const result = await pool.query(
      `INSERT INTO roddy_databases (name, description, owner_cognito_sub)
       VALUES ($1, $2, $3)
       RETURNING id, name, description`,
      [name, description, req.user.sub]
    );

    res.status(201).json({
      id: result.rows[0].id, name: result.rows[0].name, description: result.rows[0].description,
      tables: []
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Could not create database" });
  }
});

router.post("/:databaseId/tables", async (req, res) => {
  const name = typeof req.body?.name === "string"
    ? req.body.name.trim()
    : "";

  if (!name) {
    return res.status(400).json({ error: "Table name is required" });
  }

  try {
    const result = await pool.query(
      `INSERT INTO roddy_tables (database_id, name)
       SELECT id, $2
       FROM roddy_databases
       WHERE id = $1
       RETURNING id, name`,
      [req.params.databaseId, name]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Database not found" });
    }

    res.status(201).json({
      ...result.rows[0],
      fields: [],
      records: []
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Could not create table" });
  }
});

router.post("/tables/:tableId/fields", async (req, res) => {
  const name = typeof req.body?.name === "string"
    ? req.body.name.trim()
    : "";

  const type = req.body?.type;

  if (!name || !["Text", "Number", "Date", "Image", "File", "Link", "Record Link"].includes(type)) {
    return res.status(400).json({ error: "Invalid field" });
  }

  try {
    const result = await pool.query(
      `INSERT INTO roddy_fields (table_id, name, type, position)
       SELECT t.id, $2, $3,
         COALESCE(
           (SELECT MAX(position) + 1
            FROM roddy_fields
            WHERE table_id = t.id), 0
         )
       FROM roddy_tables t
       WHERE t.id = $1
       RETURNING id, name, type`,
      [req.params.tableId, name, type]
    );

    if (!result.rows.length) {
      return res.status(404).json({ error: "Table not found" });
    }

    res.status(201).json(result.rows[0]);
    queueWebhookEvent(req.params.tableId, "table.updated");
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Could not create field" });
  }
});

router.delete("/tables/:tableId/fields/:fieldId", async (req, res) => {
  const { tableId, fieldId } = req.params;
  if (!/^[1-9][0-9]*$/.test(tableId) || !/^[1-9][0-9]*$/.test(fieldId)) {
    return res.status(400).json({ error: "Invalid field or table ID" });
  }

  let connection;
  try {
    connection = await pool.connect();
    await connection.query("BEGIN");
    const table = await connection.query(
      "SELECT id FROM roddy_tables WHERE id = $1 FOR UPDATE", [tableId]
    );
    if (!table.rows.length) {
      await connection.query("ROLLBACK");
      return res.status(404).json({ error: "Table not found" });
    }
    const field = await connection.query(
      "DELETE FROM roddy_fields WHERE id = $1 AND table_id = $2 RETURNING id",
      [fieldId, tableId]
    );
    if (!field.rows.length) {
      await connection.query("ROLLBACK");
      return res.status(404).json({ error: "Field not found" });
    }
    const remaining = await connection.query(
      "SELECT 1 FROM roddy_fields WHERE table_id = $1 LIMIT 1", [tableId]
    );
    const recordsCleared = remaining.rows.length === 0;
    if (recordsCleared) {
      await connection.query("DELETE FROM roddy_records WHERE table_id = $1", [tableId]);
    } else {
      await connection.query(
        "UPDATE roddy_records SET record_values = record_values - $2::text, updated_at = NOW() WHERE table_id = $1",
        [tableId, fieldId]
      );
    }
    await connection.query("COMMIT");
    res.json({ deleted: true, recordsCleared });
    queueWebhookEvent(tableId, "table.updated");
  } catch (error) {
    if (connection) await connection.query("ROLLBACK").catch(() => {});
    console.error(error.message);
    res.status(500).json({ error: "Could not delete field" });
  } finally {
    connection?.release();
  }
});

router.post("/tables/:tableId/files", express.raw({ type: "application/octet-stream", limit: "20mb" }), async (req, res) => {
  if (!Buffer.isBuffer(req.body) || !req.body.length) {
    return res.status(400).json({ error: "Choose a non-empty file" });
  }
  let name;
  try { name = decodeURIComponent(req.get("X-File-Name") || "file"); }
  catch { return res.status(400).json({ error: "Invalid filename" }); }
  try {
    const file = await saveStoredFile(req.params.tableId, name, req.body);
    res.status(201).json(file);
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Could not save file" });
  }
});

router.get("/tables/:tableId/files/:fileId", async (req, res) => {
  const file = storedFilePath(req.params.tableId, req.params.fileId);
  if (!file) return res.status(404).json({ error: "File not found" });
  try {
    const fs = require("node:fs/promises");
    await fs.access(file);
    res.download(file, typeof req.query.name === "string" ? req.query.name : "file");
  } catch {
    if (!res.headersSent) res.status(404).json({ error: "File not found" });
  }
});

router.delete("/tables/:tableId/files/:fileId", async (req, res) => {
  try {
    const removed = await removeUnreferencedFile(pool, req.params.tableId, req.params.fileId);
    if (removed === null) return res.status(404).json({ error: "File not found" });
    res.json({ removed });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Could not remove file" });
  }
});

router.post("/tables/:tableId/records", async (req, res) => {
  const values = req.body?.values;

  if (!values || typeof values !== "object" || Array.isArray(values)) {
    return res.status(400).json({ error: "Invalid record values" });
  }

  try {
    if (!await validateRecordLinks(pool, req.params.tableId, values)) {
      return res.status(400).json({ error: "Record links must refer to existing records in this database" });
    }
    const result = await pool.query(
      `INSERT INTO roddy_records (table_id, record_values)
       SELECT id, $2::jsonb
       FROM roddy_tables
       WHERE id = $1
       RETURNING id, record_values`,
      [req.params.tableId, JSON.stringify(values)]
    );

    if (!result.rows.length) {
      return res.status(404).json({ error: "Table not found" });
    }

    res.status(201).json({
      id: result.rows[0].id,
      values: result.rows[0].record_values
    });
    queueWebhookEvent(req.params.tableId, "table.record.created", result.rows[0].id);
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Could not create record" });
  }
});


router.put("/tables/:tableId/records/:recordId", async (req, res) => {
  const values = req.body?.values;

  if (!values || typeof values !== "object" || Array.isArray(values)) {
    return res.status(400).json({ error: "Invalid record values" });
  }

  try {
    if (!await validateRecordLinks(pool, req.params.tableId, values)) {
      return res.status(400).json({ error: "Record links must refer to existing records in this database" });
    }
    const result = await pool.query(
      "WITH previous AS (" +
      " SELECT id, record_values FROM roddy_records WHERE table_id = $1 AND id = $2 FOR UPDATE" +
      "), updated AS (" +
      " UPDATE roddy_records r SET record_values = $3::jsonb, updated_at = NOW()" +
      " FROM previous p WHERE r.id = p.id AND r.table_id = $1" +
      " RETURNING r.id, r.record_values, p.record_values AS previous_values" +
      ") SELECT updated.*, ARRAY(SELECT id::text FROM roddy_fields" +
      " WHERE table_id = $1 AND lower(type) = 'image') AS image_field_ids FROM updated",
      [req.params.tableId, req.params.recordId, JSON.stringify(values)]
    );

    if (!result.rows.length) {
      return res.status(404).json({ error: "Record not found" });
    }

    const record = result.rows[0];
    let imageCleanupPending = false;
    try {
      await removeUnusedRecordImages(pool, record.previous_values, record.image_field_ids);
    } catch (error) {
      imageCleanupPending = true;
      console.error("Record updated, but image cleanup failed:", error.message);
    }
    let fileCleanupPending = false;
    try { await removeUnusedStoredFiles(pool, record.previous_values); }
    catch (error) {
      fileCleanupPending = true;
      console.error("Record updated, but file cleanup failed:", error.message);
    }
    res.json({
      id: record.id,
      values: record.record_values,
      imageCleanupPending,
      fileCleanupPending
    });
    queueWebhookEvent(req.params.tableId, "table.record.updated", record.id);
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Could not update record" });
  }
});

router.delete("/tables/:tableId/records/:recordId", async (req, res) => {
  try {
    const result = await pool.query(
      "DELETE FROM roddy_records WHERE table_id = $1 AND id = $2 " +
      "RETURNING id, record_values, ARRAY(SELECT id::text FROM roddy_fields " +
      "WHERE table_id = $1 AND lower(type) = 'image') AS image_field_ids",
      [req.params.tableId, req.params.recordId]
    );
    if (!result.rows.length) return res.status(404).json({ error: "Record not found" });
    const record = result.rows[0];
    let imageCleanupPending = false;
    try { await removeUnusedRecordImages(pool, record.record_values, record.image_field_ids); }
    catch (error) {
      imageCleanupPending = true;
      console.error("Record deleted, but image cleanup failed:", error.message);
    }
    let fileCleanupPending = false;
    try { await removeUnusedStoredFiles(pool, record.record_values); }
    catch (error) {
      fileCleanupPending = true;
      console.error("Record deleted, but file cleanup failed:", error.message);
    }
    res.json({ deleted: true, imageCleanupPending, fileCleanupPending });
    queueWebhookEvent(req.params.tableId, "table.record.deleted", record.id);
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Could not delete record" });
  }
});

async function saveVisibility(req, res, allRecords) {
  const { tableId, recordId } = req.params;
  const { fieldIds } = req.body || {};
  if (!/^[1-9][0-9]*$/.test(tableId) || (!allRecords && !/^[1-9][0-9]*$/.test(recordId)) ||
      !Array.isArray(fieldIds) || fieldIds.some((id) => !Number.isInteger(id) || id < 1) ||
      new Set(fieldIds).size !== fieldIds.length) {
    return res.status(400).json({ error: "Invalid overview fields" });
  }
  let connection;
  try {
    connection = await pool.connect();
    await connection.query("BEGIN");
    const fields = await connection.query("SELECT id FROM roddy_fields WHERE table_id = $1 AND id = ANY($2::int[])", [tableId, fieldIds]);
    if (fields.rows.length !== fieldIds.length) {
      await connection.query("ROLLBACK");
      return res.status(400).json({ error: "Field not found" });
    }
    const result = allRecords
      ? await connection.query("UPDATE roddy_tables SET detail_field_ids = $2 WHERE id = $1 RETURNING detail_field_ids", [tableId, fieldIds])
      : await connection.query("UPDATE roddy_records SET detail_field_ids = $3 WHERE table_id = $1 AND id = $2 RETURNING detail_field_ids", [tableId, recordId, fieldIds]);
    if (!result.rows.length) {
      await connection.query("ROLLBACK");
      return res.status(404).json({ error: "Table or record not found" });
    }
    if (allRecords) await connection.query("UPDATE roddy_records SET detail_field_ids = NULL WHERE table_id = $1", [tableId]);
    await connection.query("COMMIT");
    res.json({ fieldIds: result.rows[0].detail_field_ids });
  } catch (error) {
    if (connection) await connection.query("ROLLBACK").catch(() => {});
    console.error(error.message);
    res.status(500).json({ error: "Could not save overview fields" });
  } finally {
    connection?.release();
  }
}

router.put("/tables/:tableId/detail-fields", (req, res) => saveVisibility(req, res, true));
router.put("/tables/:tableId/records/:recordId/detail-fields", (req, res) => saveVisibility(req, res, false));

router.put("/tables/:tableId/saved-views", async (req, res) => {
  try {
    const fields = await pool.query("SELECT id, type FROM roddy_fields WHERE table_id = $1", [req.params.tableId]);
    const views = normalizeSavedViews(req.body?.views, fields.rows);
    if (!views) return res.status(400).json({ error: "Invalid saved views" });
    const result = await pool.query("UPDATE roddy_tables SET saved_views = $2::jsonb WHERE id = $1 RETURNING saved_views",
      [req.params.tableId, JSON.stringify(views)]);
    if (!result.rows.length) return res.status(404).json({ error: "Table not found" });
    res.json(result.rows[0].saved_views);
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Could not save views" });
  }
});

router.put("/tables/:tableId/settings", async (req, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const fields = req.body?.fields;
  const cardTitleFieldId = req.body?.cardTitleFieldId ?? null;
  const display = req.body?.cardDisplay ?? {};
  if (!display || typeof display !== "object" || Array.isArray(display) ||
      (display.showTitle !== undefined && typeof display.showTitle !== "boolean") ||
      (display.imageFieldId != null && display.imageFieldId !== "none" &&
        (!Number.isInteger(display.imageFieldId) || display.imageFieldId < 1)) ||
      (display.imageFit !== undefined && !["cover", "contain"].includes(display.imageFit)) ||
      (display.imageHeight !== undefined && ![140, 200, 300].includes(display.imageHeight))) {
    return res.status(400).json({ error: "Invalid card appearance" });
  }
  if ((cardTitleFieldId !== null && (!Number.isInteger(cardTitleFieldId) || cardTitleFieldId < 1)) ||
      !/^[1-9][0-9]*$/.test(req.params.tableId) || !name ||
      !fields || typeof fields !== "object" || Array.isArray(fields) ||
      Object.entries(fields).some(([id, value]) =>
        !/^[1-9][0-9]*$/.test(id) || typeof value !== "string" || !value.trim()
      )) {
    return res.status(400).json({ error: "Invalid table settings" });
  }

  let connection;
  try {
    connection = await pool.connect();
    await connection.query("BEGIN");
    if (cardTitleFieldId !== null) {
        const titleField = await connection.query(
          "SELECT id FROM roddy_fields WHERE id = $1 AND table_id = $2 AND type = 'Text'",
          [cardTitleFieldId, req.params.tableId]
        );
        if (!titleField.rows.length) {
          await connection.query("ROLLBACK");
          return res.status(400).json({ error: "Invalid card title field" });
        }
      }
      if (Number.isInteger(display.imageFieldId)) {
        const image = await connection.query("SELECT id FROM roddy_fields WHERE id = $1 AND table_id = $2 AND type = 'Image'",
          [display.imageFieldId, req.params.tableId]);
        if (!image.rows.length) {
          await connection.query("ROLLBACK");
          return res.status(400).json({ error: "Invalid cover image field" });
        }
      }
      const table = await connection.query(
      "UPDATE roddy_tables SET name = $2, card_title_field_id = $3, card_display = $4::jsonb WHERE id = $1 RETURNING id, name, card_title_field_id, card_display",
      [req.params.tableId, name, cardTitleFieldId, JSON.stringify(display)]
    );
    if (!table.rows.length) {
      await connection.query("ROLLBACK");
      return res.status(404).json({ error: "Table not found" });
    }
    for (const [id, fieldName] of Object.entries(fields)) {
      const requestedType = req.body?.fieldTypes?.[id];
      if (requestedType !== undefined) {
        if (!["Text", "Number", "Date", "Image", "File", "Link", "Record Link"].includes(requestedType)) {
          await connection.query("ROLLBACK");
          return res.status(400).json({ error: "Invalid field type" });
        }
        const existing = await connection.query(
          "SELECT type FROM roddy_fields WHERE id = $1 AND table_id = $2", [id, req.params.tableId]);
        const oldType = existing.rows[0]?.type;
        if (!oldType) {
          await connection.query("ROLLBACK");
          return res.status(404).json({ error: "Field not found" });
        }
        if ((oldType === "File" || oldType === "Image" || requestedType === "File" || requestedType === "Image") && oldType !== requestedType) {
          await connection.query("ROLLBACK");
          return res.status(400).json({ error: "File and Image field types cannot be changed." });
        }
        await connection.query("UPDATE roddy_fields SET type = $3 WHERE id = $1 AND table_id = $2", [id, req.params.tableId, requestedType]);
      }
      const result = await connection.query(
        "UPDATE roddy_fields SET name = $3 WHERE id = $1 AND table_id = $2",
        [id, req.params.tableId, fieldName.trim()]
      );
      if (!result.rowCount) {
        await connection.query("ROLLBACK");
        return res.status(404).json({ error: "Field not found" });
      }
    }
    await connection.query("COMMIT");
    res.json(table.rows[0]);
    queueWebhookEvent(req.params.tableId, "table.updated");
  } catch (error) {
    if (connection) await connection.query("ROLLBACK").catch(() => {});
    console.error(error.message);
    res.status(500).json({ error: "Could not save table settings" });
  } finally {
    connection?.release();
  }
});

router.post("/tables/:tableId/public-api", async (req, res) => {
  const requestedEndpointId = req.body?.endpointId;
  const requestedApiKey = req.body?.apiKey;
  const validEndpointId = typeof requestedEndpointId === "string" &&
    /^[A-Za-z0-9_-]{24}$/.test(requestedEndpointId);
  const validApiKey = typeof requestedApiKey === "string" &&
    /^[A-Za-z0-9_-]{43}$/.test(requestedApiKey);

  if ((requestedEndpointId !== undefined && !validEndpointId) ||
      (requestedApiKey !== undefined && !validApiKey)) {
    return res.status(400).json({ error: "Invalid public endpoint credentials" });
  }

  const endpointId = validEndpointId ? requestedEndpointId : createEndpointId();
  const apiKey = validApiKey ? requestedApiKey : createApiKey();

  try {
    const result = await pool.query(
      `UPDATE roddy_tables
       SET public_endpoint_enabled = true,
           public_endpoint_id = $2,
           public_api_key_hash = $3
       WHERE id = $1
       RETURNING public_endpoint_id`,
      [req.params.tableId, endpointId, hashApiKey(apiKey)]
    );

    if (!result.rows.length) {
      return res.status(404).json({ error: "Table not found" });
    }

    res.json({
      publicEndpointEnabled: true,
      publicEndpointId: result.rows[0].public_endpoint_id,
      publicApiKey: apiKey
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Could not enable public endpoint" });
  }
});

router.post("/tables/:tableId/public-api/regenerate", async (req, res) => {
  const apiKey = createApiKey();

  try {
    const result = await pool.query(
      `UPDATE roddy_tables
       SET public_api_key_hash = $2
       WHERE id = $1 AND public_endpoint_enabled = true
       RETURNING public_endpoint_id`,
      [req.params.tableId, hashApiKey(apiKey)]
    );

    if (!result.rows.length) {
      return res.status(404).json({ error: "Public endpoint is not enabled" });
    }

    res.json({
      publicEndpointId: result.rows[0].public_endpoint_id,
      publicApiKey: apiKey
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Could not regenerate API key" });
  }
});

router.delete("/tables/:tableId/public-api", async (req, res) => {
  let connection;
  try {
    connection = await pool.connect();
    await connection.query("BEGIN");
    const result = await connection.query(
      `UPDATE roddy_tables
       SET public_endpoint_enabled = false,
           public_endpoint_id = NULL,
           public_api_key_hash = NULL
       WHERE id = $1
       RETURNING id`,
      [req.params.tableId]
    );

    if (!result.rows.length) {
      await connection.query("ROLLBACK");
      return res.status(404).json({ error: "Table not found" });
    }

    await connection.query(
      "DELETE FROM roddy_webhook_receivers WHERE table_id = $1",
      [req.params.tableId]
    );
    await connection.query("COMMIT");
    res.json({ publicEndpointEnabled: false });
  } catch (error) {
    if (connection) await connection.query("ROLLBACK").catch(() => {});
    console.error(error.message);
    res.status(500).json({ error: "Could not disable public endpoint" });
  } finally {
    connection?.release();
  }
});

router.post("/tables/:tableId/public-api/webhooks", async (req, res) => {
  const url = typeof req.body?.url === "string" ? req.body.url.trim() : "";
  if (!url) {
    return res.status(400).json({ error: "Webhook URL is required" });
  }

  try {
    const validatedUrl = await validateWebhookUrl(url);
    const secret = createWebhookSecret();
    const result = await pool.query(
      `INSERT INTO roddy_webhook_receivers (table_id, url, secret)
       SELECT id, $2, $3
       FROM roddy_tables
       WHERE id = $1 AND public_endpoint_enabled = true
       RETURNING id, url`,
      [req.params.tableId, validatedUrl, secret]
    );

    if (!result.rows.length) {
      return res.status(404).json({ error: "Public endpoint is not enabled" });
    }

    res.json({
      publicWebhookReceiver: {
        id: result.rows[0].id,
        url: result.rows[0].url
      },
      publicWebhookSecret: secret
    });
  } catch (error) {
    console.error(error.message);
    res.status(400).json({ error: error.message });
  }
});

router.delete("/tables/:tableId/public-api/webhooks/:receiverId", async (req, res) => {
  try {
    const result = await pool.query(
      `DELETE FROM roddy_webhook_receivers
       WHERE table_id = $1 AND id = $2
       RETURNING id`,
      [req.params.tableId, req.params.receiverId]
    );

    if (!result.rows.length) {
      return res.status(404).json({ error: "Table not found" });
    }

    res.json({ deleted: true });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Could not remove webhook" });
  }
});

router.post("/tables/:tableId/public-api/webhooks/:receiverId/test", async (req, res) => {
  try {
    const result = await deliverWebhookEvent(
      req.params.tableId,
      "table.test",
      null,
      req.params.receiverId
    );
    if (!result.delivered) {
      return res.status(404).json({ error: result.reason });
    }
    res.json({ delivered: true });
  } catch (error) {
    console.error(error.message);
    res.status(502).json({ error: "Webhook test failed" });
  }
});

router.delete("/tables/:tableId", async (req, res) => {
  if (!/^[1-9][0-9]*$/.test(req.params.tableId)) {
    return res.status(400).json({ error: "Invalid table ID" });
  }
  let connection;
  try {
    connection = await pool.connect();
    await connection.query("BEGIN");
    const attachments = await collectTableAttachments(connection, [Number(req.params.tableId)]);
    const result = await connection.query("DELETE FROM roddy_tables WHERE id = $1 RETURNING id", [req.params.tableId]);
    if (!result.rows.length) {
      await connection.query("ROLLBACK");
      return res.status(404).json({ error: "Table not found" });
    }
    await connection.query("COMMIT");
    await cleanupDeletedTableAttachments([Number(req.params.tableId)], attachments);
    res.json({ deleted: true });
  } catch (error) {
    if (connection) await connection.query("ROLLBACK").catch(() => {});
    console.error(error.message);
    res.status(500).json({ error: "Could not delete table" });
  } finally {
    connection?.release();
  }
});

router.put("/:databaseId", async (req, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const description = typeof req.body?.description === "string" ? req.body.description.trim() : null;
  const isPublic = typeof req.body?.isPublic === "boolean" ? req.body.isPublic : null;
  if (!/^[1-9][0-9]*$/.test(req.params.databaseId) || !name || description === null) {
    return res.status(400).json({ error: "Invalid database settings" });
  }
  try {
    const publicId = isPublic ? createEndpointId() : null;
    const result = await pool.query(
      `UPDATE roddy_databases
       SET name = $2,
           description = $3,
           public_enabled = CASE WHEN $4::boolean IS NULL THEN public_enabled ELSE $4 END,
           public_id = CASE
             WHEN $4::boolean IS NULL THEN public_id
             WHEN $4 THEN COALESCE(public_id, $5)
             ELSE NULL
           END
       WHERE id = $1
       RETURNING id, name, description, public_enabled, public_id`,
      [req.params.databaseId, name, description, isPublic, publicId]
    );
    if (!result.rows.length) return res.status(404).json({ error: "Database not found" });
    res.json({
      id: result.rows[0].id,
      name: result.rows[0].name,
      description: result.rows[0].description,
      publicEnabled: result.rows[0].public_enabled,
      publicId: result.rows[0].public_id
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Could not update database" });
  }
});

router.delete("/:databaseId", async (req, res) => {
  if (!/^[1-9][0-9]*$/.test(req.params.databaseId) || req.body?.confirm !== true) {
    return res.status(400).json({ error: "Confirmation is required" });
  }
  let connection;
  try {
    connection = await pool.connect();
    await connection.query("BEGIN");
    const database = await connection.query(
      "SELECT name FROM roddy_databases WHERE id = $1 FOR UPDATE", [req.params.databaseId]
    );
    if (!database.rows.length) {
      await connection.query("ROLLBACK");
      return res.status(404).json({ error: "Database not found" });
    }
    const tables = await connection.query(
      "SELECT id FROM roddy_tables WHERE database_id = $1", [req.params.databaseId]
    );
    if (tables.rows.length &&
        (req.body.confirmName !== database.rows[0].name || req.body.acknowledgeDataLoss !== true)) {
      await connection.query("ROLLBACK");
      return res.status(409).json({ error: "Database contains tables; typed confirmation is required" });
    }
    const tableIds = tables.rows.map((row) => Number(row.id));
    const attachments = await collectTableAttachments(connection, tableIds);
    await connection.query("DELETE FROM roddy_databases WHERE id = $1", [req.params.databaseId]);
    await connection.query("COMMIT");
    await cleanupDeletedTableAttachments(tableIds, attachments);
    res.json({ deleted: true });
  } catch (error) {
    if (connection) await connection.query("ROLLBACK").catch(() => {});
    console.error(error.message);
    res.status(500).json({ error: "Could not delete database" });
  } finally {
    connection?.release();
  }
});

function blockResponse(block) {
  return { id: block.id, tableId: block.table_id, title: block.title, type: block.type, config: block.config || {} };
}

function blockOptions(body) {
  const type = body?.type;
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  if (!["gallery", "summary", "table"].includes(type)) return null;
  const input = body?.config || {};
  const id = (value) => Number.isInteger(value) && value > 0 ? value : null;
  const config = {
    cardDisplay: type === "gallery" && input.cardDisplay && typeof input.cardDisplay === "object" ? {
      showTitle: input.cardDisplay.showTitle !== false,
      imageFieldId: input.cardDisplay.imageFieldId === "none" ? "none" : id(input.cardDisplay.imageFieldId),
      imageFit: input.cardDisplay.imageFit === "contain" ? "contain" : "cover",
      imageHeight: [140, 200, 300].includes(input.cardDisplay.imageHeight) ? input.cardDisplay.imageHeight : 200
    } : null,
    showData: input.showData !== false,
    showTotal: input.showTotal !== false,
    layoutWidth: [4, 6, 8, 12].includes(input.layoutWidth) ? input.layoutWidth : 12,
    fieldIds: Array.isArray(input.fieldIds) ? input.fieldIds.filter((value) => id(value)) : null,
    metric: input.metric === "sum" ? "sum" : "count",
    numberFieldId: id(input.numberFieldId),
    groupFieldId: id(input.groupFieldId),
    sortFieldId: id(input.sortFieldId),
    sortDirection: input.sortDirection === "desc" ? "desc" : "asc",
    recordLimit: id(input.recordLimit),
    tableFilters: Array.isArray(input.tableFilters) ? input.tableFilters
      .filter((filter) => id(filter?.fieldId))
      .map((filter) => ({
        fieldId: id(filter.fieldId),
        operator: ["eq", "ne", "lt", "lte", "gt", "gte", "contains", "empty", "notEmpty"].includes(filter.operator)
          ? filter.operator : "eq",
        value: String(filter.value ?? "")
      })) : [],
    totalLabel: typeof input.totalLabel === "string" ? input.totalLabel.trim() : "",
    customTotals: Array.isArray(input.customTotals) ? input.customTotals
      .filter((total) => typeof total?.label === "string" && total.label.trim()
        && ["count", "sum", "average"].includes(total.operation))
      .map((total) => ({
        label: total.label.trim(), operation: total.operation,
        fieldId: total.operation === "count" ? null : id(total.fieldId),
        filter: id(total.filter?.fieldId) ? {
          fieldId: id(total.filter.fieldId),
          operator: ["eq", "ne", "lt", "lte", "gt", "gte", "contains", "empty", "notEmpty"].includes(total.filter.operator)
            ? total.filter.operator : "eq",
          value: String(total.filter.value ?? "")
        } : null
      })) : []
  };
  return { type, title: title || null, config };
}

router.post("/:databaseId/overview-blocks", async (req, res) => {
  const { databaseId } = req.params;
  const { tableId } = req.body || {};
  const options = blockOptions(req.body);
  if (!/^[1-9][0-9]*$/.test(databaseId) || !Number.isInteger(tableId) || tableId < 1 || !options) {
    return res.status(400).json({ error: "Invalid block" });
  }
  try {
    const result = await pool.query(
      "INSERT INTO roddy_overview_blocks (database_id, table_id, title, type, position, config) " +
      "SELECT t.database_id, t.id, $3, $4, " +
      "COALESCE((SELECT MAX(position) + 1 FROM roddy_overview_blocks WHERE database_id = $1), 0), $5::jsonb " +
      "FROM roddy_tables t WHERE t.database_id = $1 AND t.id = $2 RETURNING *",
      [databaseId, tableId, options.title, options.type, JSON.stringify(options.config)]
    );
    if (!result.rows.length) return res.status(404).json({ error: "Table not found" });
    res.status(201).json(blockResponse(result.rows[0]));
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Could not add block" });
  }
});

router.put("/:databaseId/overview-blocks/order", async (req, res) => {
  const { databaseId } = req.params;
  const ids = req.body?.ids;
  if (!/^[1-9][0-9]*$/.test(databaseId) || !Array.isArray(ids) ||
      ids.some((id) => !Number.isInteger(id) || id < 1) || new Set(ids).size !== ids.length) {
    return res.status(400).json({ error: "Invalid block order" });
  }
  let connection;
  try {
    connection = await pool.connect();
    await connection.query("BEGIN");
    const database = await connection.query(
      "SELECT id FROM roddy_databases WHERE id = $1 FOR UPDATE", [databaseId]
    );
    if (!database.rows.length) {
      await connection.query("ROLLBACK");
      return res.status(404).json({ error: "Database not found" });
    }
    const existing = await connection.query(
      "SELECT id FROM roddy_overview_blocks WHERE database_id = $1", [databaseId]
    );
    const allowed = new Set(existing.rows.map((row) => row.id));
    if (ids.length !== allowed.size || ids.some((id) => !allowed.has(id))) {
      await connection.query("ROLLBACK");
      return res.status(409).json({ error: "Block list changed. Refresh and try again." });
    }
    for (let position = 0; position < ids.length; position++) {
      await connection.query(
        "UPDATE roddy_overview_blocks SET position = $3 WHERE database_id = $1 AND id = $2",
        [databaseId, ids[position], position]
      );
    }
    await connection.query("COMMIT");
    res.json({ saved: true });
  } catch (error) {
    if (connection) await connection.query("ROLLBACK").catch(() => {});
    console.error(error.message);
    res.status(500).json({ error: "Could not reorder blocks" });
  } finally {
    connection?.release();
  }
});

router.put("/:databaseId/overview-blocks/:blockId", async (req, res) => {
  const { databaseId, blockId } = req.params;
  const options = blockOptions(req.body);
  if (!/^[1-9][0-9]*$/.test(databaseId) || !/^[1-9][0-9]*$/.test(blockId) || !options) {
    return res.status(400).json({ error: "Invalid block" });
  }
  try {
    const result = await pool.query(
      "UPDATE roddy_overview_blocks SET title = $3, config = $4::jsonb " +
      "WHERE database_id = $1 AND id = $2 AND type = $5 RETURNING *",
      [databaseId, blockId, options.title, JSON.stringify(options.config), options.type]
    );
    if (!result.rows.length) return res.status(404).json({ error: "Block not found" });
    res.json(blockResponse(result.rows[0]));
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Could not update block" });
  }
});

router.delete("/:databaseId/overview-blocks/:blockId", async (req, res) => {
  const { databaseId, blockId } = req.params;
  if (!/^[1-9][0-9]*$/.test(databaseId) || !/^[1-9][0-9]*$/.test(blockId)) {
    return res.status(400).json({ error: "Invalid block ID" });
  }
  try {
    const result = await pool.query(
      "DELETE FROM roddy_overview_blocks WHERE database_id = $1 AND id = $2 RETURNING id",
      [databaseId, blockId]
    );
    if (!result.rows.length) return res.status(404).json({ error: "Block not found" });
    res.json({ deleted: true });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: "Could not remove block" });
  }
});

module.exports = router;
