async function validateRecordLinks(pool, tableId, values) {
  const fields = await pool.query(
    "SELECT id FROM roddy_fields WHERE table_id = $1 AND type = 'Record Link'", [tableId]);
  const keys = new Set();
  for (const field of fields.rows) {
    const value = values[field.id];
    if (value === undefined || value === null || value === "") continue;
    if (typeof value !== "string") return false;
    const parts = value.split(",");
    if (parts.some(key => !/^[1-9][0-9]*:[1-9][0-9]*$/.test(key))) return false;
    for (const key of parts) keys.add(key);
  }
  if (!keys.size) return true;
  const targets = await pool.query(
    "SELECT t.id::text || ':' || r.id::text AS key FROM roddy_tables source " +
    "JOIN roddy_tables t ON t.database_id = source.database_id " +
    "JOIN roddy_records r ON r.table_id = t.id " +
    "WHERE source.id = $1 AND (t.id::text || ':' || r.id::text) = ANY($2::text[])",
    [tableId, [...keys]]);
  return targets.rows.length === keys.size;
}
module.exports = { validateRecordLinks };
