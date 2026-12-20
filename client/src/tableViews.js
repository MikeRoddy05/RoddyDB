import { matchesFilter, numericValue } from "./totals";

export function defaultTableView() {
  return { layout: "cards", search: "", filters: [], sortFieldId: null, sortDirection: "asc", fieldIds: null };
}

export function normalizeTableView(config, fields) {
  const validIds = new Set(fields.map(field => field.id));
  const filterIds = new Set(fields.filter(field => !["Image", "File", "Record Link"].includes(field.type)).map(field => field.id));
  const operators = new Set(["eq", "ne", "lt", "lte", "gt", "gte", "contains", "empty", "notEmpty"]);
  return {
    layout: config?.layout === "table" ? "table" : "cards",
    search: typeof config?.search === "string" ? config.search : "",
    filters: Array.isArray(config?.filters) ? config.filters.filter(f => filterIds.has(f?.fieldId) && operators.has(f.operator)) : [],
    sortFieldId: validIds.has(config?.sortFieldId) ? config.sortFieldId : null,
    sortDirection: config?.sortDirection === "desc" ? "desc" : "asc",
    fieldIds: Array.isArray(config?.fieldIds) ? config.fieldIds.filter(id => validIds.has(id)) : null
  };
}

function searchableValue(field, value, database) {
  if (value === null || value === undefined) return "";
  if (field.type === "Image") return "";
  if (field.type === "File" && typeof value === "string") {
    const colon = value.indexOf(":");
    try { return JSON.parse(value.slice(colon + 1)).name || ""; } catch { return ""; }
  }
  if (field.type === "Record Link" && typeof value === "string") {
    return value.split(",").map(key => {
      const [tableId, recordId] = key.split(":");
      const table = database?.tables?.find(t => String(t.id) === tableId);
      const record = table?.records?.find(r => String(r.id) === recordId);
      const title = table?.fields?.find(f => f.id === table.cardTitleFieldId && f.type === "Text")
        || table?.fields?.find(f => f.type === "Text");
      return record ? table.name + " " + (record.values?.[title?.id] || record.id) : "";
    }).join(" ");
  }
  return String(value);
}

export function applyTableView(table, config, database) {
  const fields = table.fields || [];
  const view = normalizeTableView(config, fields);
  const query = view.search.trim().toLocaleLowerCase();
  const records = (table.records || []).filter(record =>
    view.filters.every(filter => matchesFilter(record, filter, fields)) &&
    (!query || fields.some(field => searchableValue(field, record.values?.[field.id], database)
      .toLocaleLowerCase().includes(query))));
  const field = fields.find(f => f.id === view.sortFieldId);
  if (field) {
    const direction = view.sortDirection === "desc" ? -1 : 1;
    const empty = value => value === null || value === undefined || String(value).trim() === "";
    records.sort((a, b) => {
      const left = a.values?.[field.id], right = b.values?.[field.id];
      if (empty(left)) return empty(right) ? 0 : 1;
      if (empty(right)) return -1;
      if (field.type === "Number") {
        const x = numericValue(left), y = numericValue(right);
        if (x === null) return y === null ? 0 : 1;
        if (y === null) return -1;
        return direction * (x - y);
      }
      return direction * String(left).localeCompare(String(right), undefined, { numeric: true, sensitivity: "base" });
    });
  }
  return records;
}
