export function parseRecordLimit(value) {
  const text = String(value ?? "").trim();
  if (!text) return null;
  if (!/^[0-9]+$/.test(text)) return undefined;
  const limit = Number(text);
  return Number.isSafeInteger(limit) && limit > 0 ? limit : undefined;
}

import { matchesFilter, numericValue } from "./totals.js";

export function tableBlockRecords(table, config = {}) {
  const fields = table.fields || [];
  const filters = config.tableFilters || [];
  const filtered = (table.records || []).filter((record) => filters.every((filter) => matchesFilter(record, filter, fields)));
  const field = fields.find((item) => item.id === config.sortFieldId);
  if (field) {
    const direction = config.sortDirection === "desc" ? -1 : 1;
    filtered.sort((a, b) => {
      const left = a.values?.[field.id];
      const right = b.values?.[field.id];
      const empty = (value) => value === null || value === undefined || String(value).trim() === "";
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
  const limit = parseRecordLimit(config.recordLimit);
  return { count: filtered.length, filteredRecords: filtered,
    records: limit ? filtered.slice(0, limit) : filtered };
}

