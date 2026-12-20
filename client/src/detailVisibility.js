export function visibleRecordFields(fields, record, table) {
  const ids = record.detailFieldIds ?? table?.detailFieldIds;
  return Array.isArray(ids) ? fields.filter((field) => ids.includes(field.id)) : fields;
}
