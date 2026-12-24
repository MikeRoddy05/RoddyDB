const { createHash, randomBytes, timingSafeEqual } = require("node:crypto");
const { createStoredFileUrl, signStoredUploadUrl } = require("./uploadUrls");

const storedFilePrefix = "roddy-stored-file:";

function createEndpointId() {
  return randomBytes(18).toString("base64url");
}

function createApiKey() {
  return randomBytes(32).toString("base64url");
}

function hashApiKey(apiKey) {
  return createHash("sha256").update(apiKey).digest("hex");
}

function verifyApiKey(apiKey, storedHash) {
  if (!apiKey || !storedHash) {
    return false;
  }

  const expected = Buffer.from(storedHash, "hex");
  const actual = Buffer.from(hashApiKey(apiKey), "hex");

  return expected.length === actual.length &&
    timingSafeEqual(expected, actual);
}

function parseStoredFile(value) {
  if (typeof value !== "string" || !value.startsWith(storedFilePrefix)) {
    return null;
  }

  try {
    const file = JSON.parse(value.slice(storedFilePrefix.length));
    if (!file.id || !file.tableId || typeof file.name !== "string") {
      return null;
    }
    return file;
  } catch {
    return null;
  }
}

function serializePublicTable(table, tables, fields, records) {
  const tablesById = new Map(tables.map((item) => [item.id, item]));
  const fieldsByTable = new Map();
  const recordsByTable = new Map();

  for (const field of fields) {
    const tableFields = fieldsByTable.get(field.table_id) || [];
    tableFields.push(field);
    fieldsByTable.set(field.table_id, tableFields);
  }
  for (const record of records) {
    const tableRecords = recordsByTable.get(record.table_id) || [];
    tableRecords.push(record);
    recordsByTable.set(record.table_id, tableRecords);
  }

  function serializeRecord(tableId, recordId, depth = 0, visited = new Set()) {
    const record = (recordsByTable.get(tableId) || [])
      .find((item) => item.id === recordId);
    if (!record) return null;

    const pathKey = `${tableId}:${recordId}`;
    if (depth > 3 || visited.has(pathKey)) {
      return { id: recordId, values: null, truncated: true };
    }

    const nextVisited = new Set(visited);
    nextVisited.add(pathKey);
    const values = {};

    for (const field of fieldsByTable.get(tableId) || []) {
      const value = record.record_values?.[field.id];
      if (field.type === "Record Link") {
        const linkKeys = typeof value === "string"
          ? [...new Set(value.split(",").filter(Boolean))]
          : [];
        values[field.name] = linkKeys.map((key) => {
          const [targetTableId, targetRecordId] = key.split(":").map(Number);
          const targetTable = tablesById.get(targetTableId);
          const targetRecord = (recordsByTable.get(targetTableId) || [])
            .find((item) => item.id === targetRecordId);

          if (!targetTable || !targetRecord) {
            return {
              tableId: targetTableId,
              tableName: targetTable?.name || "Unavailable table",
              recordId: targetRecordId,
              values: null,
              unavailable: true
            };
          }

          const target = serializeRecord(
            targetTableId,
            targetRecordId,
            depth + 1,
            nextVisited
          );
          return target
            ? {
                tableId: targetTableId,
                tableName: targetTable.name,
                recordId: targetRecordId,
                values: target.values,
                truncated: target.truncated
              }
            : {
                tableId: targetTableId,
                tableName: targetTable.name,
                recordId: targetRecordId,
                values: null,
                unavailable: true
              };
        });
      } else if (field.type === "File") {
        const file = parseStoredFile(value);
        values[field.name] = file
          ? {
              name: file.name,
              size: file.size ?? null,
              url: createStoredFileUrl(
                file.tableId,
                file.id,
                file.name,
                table.owner_cognito_sub
              )
            }
          : null;
      } else {
        values[field.name] = signStoredUploadUrl(value, table.owner_cognito_sub);
      }
    }

    return { id: recordId, values };
  }

  const currentFields = fieldsByTable.get(table.id) || [];
  return {
    table: {
      id: table.id,
      name: table.name,
      fields: currentFields.map(({ id, name, type }) => ({ id, name, type })),
      records: (recordsByTable.get(table.id) || []).map((record) =>
        serializeRecord(table.id, record.id)
      ).filter(Boolean)
    }
  };
}

function serializePublicDatabase(database, tables, fields, records, blocks, ownerSub) {
  const fieldsByTable = new Map();
  const recordsByTable = new Map();

  for (const field of fields) {
    const tableFields = fieldsByTable.get(field.table_id) || [];
    tableFields.push(field);
    fieldsByTable.set(field.table_id, tableFields);
  }
  for (const record of records) {
    const tableRecords = recordsByTable.get(record.table_id) || [];
    tableRecords.push(record);
    recordsByTable.set(record.table_id, tableRecords);
  }

  function serializeValue(field, value) {
    if (field.type === "Record Link") {
      return value;
    }
    if (field.type === "File") {
      const file = parseStoredFile(value);
      return file
        ? {
            name: file.name,
            size: file.size ?? null,
            url: createStoredFileUrl(
              file.tableId,
              file.id,
              file.name,
              ownerSub
            )
          }
        : null;
    }
    return signStoredUploadUrl(value, ownerSub);
  }

  return {
    id: database.id,
    publicId: database.public_id,
    name: database.name,
    description: database.description || "",
    blocks: blocks.map((block) => ({
      id: block.id,
      tableId: block.table_id,
      title: block.title,
      type: block.type,
      config: block.config || {}
    })),
    tables: tables.map((table) => ({
      id: table.id,
      name: table.name,
      cardTitleFieldId: table.card_title_field_id ?? null,
        cardDisplay: table.card_display || {},
      detailFieldIds: table.detail_field_ids ?? null,
      fields: (fieldsByTable.get(table.id) || []).map((field) => ({
        id: field.id,
        name: field.name,
        type: field.type
      })),
      records: (recordsByTable.get(table.id) || []).map((record) => {
        const values = {};
        for (const field of fieldsByTable.get(table.id) || []) {
          values[field.id] = serializeValue(field, record.record_values?.[field.id]);
        }
        return {
          id: record.id,
          detailFieldIds: record.detail_field_ids ?? null,
          values
        };
      })
    }))
  };
}

module.exports = {
  createApiKey,
  createEndpointId,
  hashApiKey,
  serializePublicDatabase,
  serializePublicTable,
  verifyApiKey
};
