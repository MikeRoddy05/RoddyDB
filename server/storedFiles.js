const fs = require("node:fs/promises");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const root = path.join(__dirname, "files");
const prefix = "roddy-stored-file:";

function storedFilePath(tableId, fileId) {
  if (!/^[1-9][0-9]*$/.test(String(tableId)) ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(fileId))) return null;
  return path.join(root, String(tableId), String(fileId));
}

async function saveStoredFile(tableId, name, body) {
  const id = randomUUID();
  const file = storedFilePath(tableId, id);
  if (!file) throw new Error("Invalid table");
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, body, { flag: "wx" });
  return { id, tableId: String(tableId), name: path.basename(name) || "file", size: body.length };
}

async function removeUnreferencedFile(pool, tableId, fileId) {
  const file = storedFilePath(tableId, fileId);
  if (!file) return null;
  const refs = await pool.query(
    "SELECT 1 FROM roddy_records WHERE strpos(record_values::text, $1) > 0 LIMIT 1", [String(fileId)]);
  if (refs.rows.length) return false;
  try { await fs.unlink(file); }
  catch (error) { if (error.code !== "ENOENT") throw error; }
  return true;
}

async function removeUnusedStoredFiles(pool, values) {
  for (const value of Object.values(values || {})) {
    if (typeof value !== "string" || !value.startsWith(prefix)) continue;
    let file;
    try { file = JSON.parse(value.slice(prefix.length)); } catch { continue; }
    await removeUnreferencedFile(pool, file.tableId, file.id);
  }
}

async function removeTableStoredFiles(tableId) {
  if (!/^[1-9][0-9]*$/.test(String(tableId))) throw new Error("Invalid table");
  await fs.rm(path.join(root, String(tableId)), { recursive: true, force: true });
}

module.exports = { saveStoredFile, storedFilePath, removeUnusedStoredFiles, removeUnreferencedFile, removeTableStoredFiles };
