const operators = new Set(["eq", "ne", "lt", "lte", "gt", "gte", "contains", "empty", "notEmpty"]);

function normalizeSavedViews(input, fields) {
  if (!Array.isArray(input)) return null;
  const ids = new Set(fields.map(f => f.id));
  const filterIds = new Set(fields.filter(f => !["Image", "File", "Record Link"].includes(f.type)).map(f => f.id));
  const seenIds = new Set(), seenNames = new Set(), result = [];
  for (const view of input) {
    if (!view || typeof view.id !== "string" || !view.id || view.id.length > 100 ||
        typeof view.name !== "string" || !view.name.trim() || view.name.trim().length > 100) return null;
    const name = view.name.trim();
    if (seenIds.has(view.id) || seenNames.has(name.toLowerCase())) return null;
    seenIds.add(view.id); seenNames.add(name.toLowerCase());
    const c = view.config || {};
    result.push({ id: view.id, name, config: {
      layout: c.layout === "table" ? "table" : "cards",
      search: typeof c.search === "string" ? c.search : "",
      filters: Array.isArray(c.filters) ? c.filters.filter(f => filterIds.has(f?.fieldId) && operators.has(f.operator))
        .map(f => ({ fieldId: f.fieldId, operator: f.operator, value: String(f.value ?? "") })) : [],
      sortFieldId: filterIds.has(c.sortFieldId) ? c.sortFieldId : null,
      sortDirection: c.sortDirection === "desc" ? "desc" : "asc",
      fieldIds: Array.isArray(c.fieldIds) ? [...new Set(c.fieldIds.filter(id => ids.has(id)))] : null
    }});
  }
  return result;
}
module.exports = { normalizeSavedViews };
