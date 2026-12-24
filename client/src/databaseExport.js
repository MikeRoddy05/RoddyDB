const encoder = new TextEncoder();
const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let i = 0; i < 8; i++) c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 255] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function header(size) {
  const bytes = new Uint8Array(size);
  return { bytes, view: new DataView(bytes.buffer) };
}

export async function makeZip(entries) {
  if (entries.length > 65535) throw new Error("Too many files for this archive.");
  const local = [], central = [];
  let offset = 0, centralSize = 0;
  const now = new Date();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((Math.max(1980, now.getFullYear()) - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  for (const entry of entries) {
    const name = encoder.encode(entry.name);
    const blob = entry.data instanceof Blob ? entry.data : new Blob([entry.data]);
    if (name.length > 65535 || blob.size > 0xffffffff || offset + blob.size + name.length + 30 > 0xffffffff)
      throw new Error("This backup is too large for a standard ZIP archive.");
    const data = new Uint8Array(await blob.arrayBuffer());
    const crc = crc32(data);
    const l = header(30);
    l.view.setUint32(0, 0x04034b50, true);
    l.view.setUint16(4, 20, true);
    l.view.setUint16(6, 0x800, true);
    l.view.setUint16(10, time, true); l.view.setUint16(12, date, true);
    l.view.setUint32(14, crc, true);
    l.view.setUint32(18, data.length, true); l.view.setUint32(22, data.length, true);
    l.view.setUint16(26, name.length, true);
    const c = header(46);
    c.view.setUint32(0, 0x02014b50, true);
    c.view.setUint16(4, 20, true); c.view.setUint16(6, 20, true);
    c.view.setUint16(8, 0x800, true);
    c.view.setUint16(12, time, true); c.view.setUint16(14, date, true);
    c.view.setUint32(16, crc, true);
    c.view.setUint32(20, data.length, true); c.view.setUint32(24, data.length, true);
    c.view.setUint16(28, name.length, true); c.view.setUint32(42, offset, true);
    local.push(l.bytes, name, blob);
    central.push(c.bytes, name);
    offset += 30 + name.length + data.length;
    centralSize += 46 + name.length;
  }
  if (offset + centralSize + 22 > 0xffffffff) throw new Error("This backup is too large for a standard ZIP archive.");
  const end = header(22);
  end.view.setUint32(0, 0x06054b50, true);
  end.view.setUint16(8, entries.length, true); end.view.setUint16(10, entries.length, true);
  end.view.setUint32(12, centralSize, true); end.view.setUint32(16, offset, true);
  return new Blob([...local, ...central, end.bytes], { type: "application/zip" });
}

function safeName(value, fallback) {
  return String(value || fallback).replace(/[^a-zA-Z0-9._-]/g, "_").replace(/^[.]+/, "").slice(0, 120) || fallback;
}

function fileReference(value) {
  const prefix = value.startsWith("roddy-stored-file:") ? "roddy-stored-file:"
    : value.startsWith("roddy-file:") ? "roddy-file:" : null;
  if (!prefix) return null;
  try { return JSON.parse(value.slice(prefix.length)); } catch { return null; }
}

function csvCell(value) {
  let text = value == null ? "" : typeof value === "object" ? JSON.stringify(value) : String(value);
  return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}

export async function buildDatabaseArchive(database, onProgress = () => {}) {
  const entries = [];
  const tables = database.tables || [];
  let count = 0;
  for (const table of tables) for (const record of table.records || []) {
    for (const field of table.fields || []) {
      if (["Image", "File"].includes(field.type) && record.values?.[field.id]) count++;
    }
  }
  let completed = 0;
  for (const [ti, table] of tables.entries()) {
    const fields = table.fields || [];
    const rows = [fields.map((field) => csvCell(field.name)).join(",")];
    for (const [ri, record] of (table.records || []).entries()) {
      const cells = [];
      for (const [fi, field] of fields.entries()) {
        const value = record.values?.[field.id];
        if (!["Image", "File"].includes(field.type) || !value) {
          cells.push(csvCell(value));
          continue;
        }
        let url = value, name = "", kind = field.type;
        if (field.type === "File") {
          const file = typeof value === "string" ? fileReference(value) : null;
          if (!file?.name) throw new Error("A file reference could not be read.");
          name = file.name;
          url = file.data || ("/api/databases/tables/" + encodeURIComponent(file.tableId) + "/files/" + encodeURIComponent(file.id));
        }
        onProgress("Collecting file " + (completed + 1) + " of " + count + "…");
        let blob;
        try {
          const response = await fetch(url, { credentials: "same-origin" });
          if (!response.ok) throw new Error("Download failed");
          blob = await response.blob();
        } catch {
          throw new Error("Could not include an attachment in " + table.name + " / " + field.name + ". No backup was downloaded.");
        }
        if (!name) {
          const ext = ({ "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp",
            "image/gif": ".gif", "image/avif": ".avif", "image/bmp": ".bmp" })[blob.type] || ".bin";
          name = "image" + ext;
        }
        const folder = kind === "Image" ? "Photos" : "Files";
        const archivePath = "Tables/" + folder + "/" + (ti + 1) + "/" + (ri + 1) + "-" + (fi + 1) + "-" + safeName(name, "file");
        entries.push({ name: archivePath, data: blob });
        cells.push(csvCell(archivePath));
        completed++;
      }
      rows.push(cells.join(","));
    }
    entries.push({ name: "Tables/" + (ti + 1) + "-" + safeName(table.name, "table") + ".csv", data: rows.join("\r\n") });
  }
  onProgress("Preparing ZIP archive…");
  return makeZip(entries);
}
export async function downloadDatabaseArchive(database, onProgress) {
  const blob = await buildDatabaseArchive(database, onProgress);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = safeName(database.name, "database") + "-backup.zip";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
