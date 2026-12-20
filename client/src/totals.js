export function numericValue(value) {
  if (value === null || value === undefined || String(value).trim() === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function matchesFilter(record, filter, fields) {
  if (!filter?.fieldId) return true;
  const field = fields.find((item) => item.id === filter.fieldId);
  if (!field) return false;
  const value = record.values?.[field.id];
  const empty = value === null || value === undefined || String(value).trim() === "";
  if (filter.operator === "empty") return empty;
  if (filter.operator === "notEmpty") return !empty;
  if (empty) return false;
  let left = String(value).trim().toLowerCase();
  let right = String(filter.value ?? "").trim().toLowerCase();
  if (field.type === "Number") {
    left = numericValue(value);
    right = numericValue(filter.value);
    if (left === null || right === null) return false;
  }
  switch (filter.operator) {
    case "eq": return left === right;
    case "ne": return left !== right;
    case "lt": return left < right;
    case "lte": return left <= right;
    case "gt": return left > right;
    case "gte": return left >= right;
    case "contains": return String(left).includes(String(right));
    default: return false;
  }
}

export function calculateTotal(total, records, fields) {
  const filtered = records.filter((record) => matchesFilter(record, total.filter, fields));
  if (total.operation === "count") return filtered.length;
  const field = fields.find((item) => item.id === total.fieldId && item.type === "Number");
  if (!field) return null;
  const values = filtered.map((record) => numericValue(record.values?.[field.id])).filter((value) => value !== null);
  const sum = values.reduce((result, value) => result + value, 0);
  if (total.operation === "sum") return sum;
  if (total.operation === "average") return values.length ? sum / values.length : null;
  return null;
}
