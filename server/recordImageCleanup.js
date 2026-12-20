const fs = require("node:fs/promises");
const path = require("node:path");

function uploadFilename(value) {
  if (typeof value !== "string") return null;
  let url;
  try { url = new URL(value, "http://localhost"); } catch { return null; }
  if (url.hostname !== "localhost" && url.hostname !== "127.0.0.1") return null;
  const parts = url.pathname.split("/");
  if (parts.length !== 4 || parts[1] !== "api" || parts[2] !== "uploads") return null;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.](?:jpg|png|webp|gif|avif|bmp)$/i.test(parts[3]) ? parts[3] : null;
}

async function removeUnusedRecordImages(pool, values, imageFieldIds) {
  const filenames = new Set((imageFieldIds || []).map(id => uploadFilename(values?.[id])).filter(Boolean));
  for (const filename of filenames) {
    const references = await pool.query(
      "SELECT 1 FROM roddy_records WHERE strpos(record_values::text, $1) > 0 LIMIT 1", [filename]);
    if (references.rows.length) continue;
    try { await fs.unlink(path.join(__dirname, "uploads", filename)); }
    catch (error) { if (error.code !== "ENOENT") throw error; }
  }
}

module.exports = { removeUnusedRecordImages, uploadFilename };
