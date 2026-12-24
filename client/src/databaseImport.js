function csvRows(text) {
  const rows = [];
  let row = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === ",") { row.push(cell); cell = ""; }
    else if (char === "\n") { row.push(cell.replace(/\r$/, "")); rows.push(row); row = []; cell = ""; }
    else cell += char;
  }
  if (cell || row.length) { row.push(cell.replace(/\r$/, "")); rows.push(row); }
  if (quoted) throw new Error("A CSV file has an unclosed quoted value.");
  return rows.filter((item) => item.some((value) => value !== ""));
}

async function unzip(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) { end = i; break; }
  }
  if (end < 0) throw new Error("This ZIP archive is invalid or incomplete.");
  const count = view.getUint16(end + 10, true), directoryOffset = view.getUint32(end + 16, true);
  const files = new Map();
  let cursor = directoryOffset;
  for (let n = 0; n < count; n++) {
    if (view.getUint32(cursor, true) !== 0x02014b50) throw new Error("This ZIP archive has an invalid file entry.");
    const method = view.getUint16(cursor + 10, true), compressedSize = view.getUint32(cursor + 20, true);
    const nameLength = view.getUint16(cursor + 28, true), extraLength = view.getUint16(cursor + 30, true), commentLength = view.getUint16(cursor + 32, true);
    const name = new TextDecoder().decode(bytes.subarray(cursor + 46, cursor + 46 + nameLength));
    const local = view.getUint32(cursor + 42, true);
    const localName = view.getUint16(local + 26, true), localExtra = view.getUint16(local + 28, true);
    const start = local + 30 + localName + localExtra;
    if (name && !name.endsWith("/")) {
      const compressed = bytes.slice(start, start + compressedSize);
      let data;
      if (method === 0) data = compressed;
      else if (method === 8) {
        try { data = new Uint8Array(await new Response(new Blob([compressed]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer()); }
        catch { throw new Error("This browser cannot read compressed ZIP files. Try extracting the ZIP and importing its CSV files individually."); }
      } else throw new Error("The ZIP archive uses an unsupported compression method.");
      files.set(name.replace(/\\/g, "/").replace(/^\/+/, ""), data);
    }
    cursor += 46 + nameLength + extraLength + commentLength;
  }
  return files;
}

function databaseArchiveFromFiles(files, name = "Imported database") {
  const entries = [...files.keys()];
  const validEntry = (path) => /^Tables\/[^/]+\.csv$/i.test(path) || /^Tables\/(Photos|Files)\/.+/i.test(path);
  const unexpected = entries.find((path) => !validEntry(path));
  if (unexpected) throw new Error(`“${unexpected}” is outside the expected Tables, Tables/Photos, or Tables/Files structure.`);
  const csvs = [...files.keys()].filter((name) => /^Tables\/[^/]+\.csv$/i.test(name)).sort();
  if (!csvs.length) throw new Error("The ZIP must contain one or more CSV files in its Tables folder.");
  const tables = csvs.map((path) => {
      const rows = csvRows(new TextDecoder().decode(files.get(path)));
      if (!rows.length || !rows[0].some((field) => field.trim())) throw new Error(path + " has no field names.");
      const fields = rows[0].map((field) => field.trim());
      if (new Set(fields.map((field) => field.toLowerCase())).size !== fields.length) throw new Error(path + " has duplicate field names.");
      return { name: path.split("/").pop().replace(/\.csv$/i, "").replace(/^\d+-/, "") || "Imported table", fields,
        rows: rows.slice(1).map((row) => fields.map((_, i) => row[i] ?? "")), path };
    });
  const assetPaths = new Set(entries.map((path) => path.toLowerCase()));
  for (const table of tables) for (const row of table.rows) for (const value of row) {
    if (typeof value !== "string") continue;
    const reference = value.replace(/^\uFEFF/, "").trim().replace(/\\/g, "/").replace(/^\.\//, "");
    if (/^(Photos|Files)\//i.test(reference)) {
      throw new Error(`Attachment paths must start with Tables/Photos or Tables/Files. Found “${reference}”.`);
    }
    if (/^Tables\/(Photos|Files)\//i.test(reference) && !assetPaths.has(reference.toLowerCase())) {
      throw new Error(`The archive references “${reference}”, but that file is missing from the selected backup.`);
    }
  }
  return { files, tables, name };
}

export async function readDatabaseImport(file) {
  const files = await unzip(file);
  return databaseArchiveFromFiles(files, file.name.replace(/\.zip$/i, "").replace(/-backup$/i, "") || "Imported database");
}

export async function readDatabaseFolderImport(selectedFiles) {
  const selected = [...selectedFiles];
  if (!selected.length) throw new Error("Choose the extracted database folder.");
  const entries = [];
  let rootName = "";
  for (const selectedEntry of selected) {
    const file = selectedEntry.file || selectedEntry;
    const parts = (selectedEntry.path || file.webkitRelativePath || "").replace(/\\/g, "/").split("/").filter(Boolean);
    if (parts.length < 3 || parts[1].toLowerCase() !== "tables") {
      throw new Error("Choose the database folder that contains a Tables folder, not the Tables folder itself.");
    }
    if (rootName && rootName !== parts[0]) throw new Error("Select files from one database folder only.");
    rootName = parts[0];
    entries.push({ path: "Tables/" + parts.slice(2).join("/"), file });
  }
  const files = new Map();
  for (const entry of entries) files.set(entry.path, new Uint8Array(await entry.file.arrayBuffer()));
  return databaseArchiveFromFiles(files, rootName || "Imported database");
}

export async function readTableFolderImport(selectedFiles) {
  const files = new Map();
  const csvFiles = [];
  for (const selectedEntry of [...selectedFiles]) {
    const file = selectedEntry.file || selectedEntry;
    const relative = selectedEntry.path || file.webkitRelativePath || file.name;
    const parts = relative.replace(/\\/g, "/").split("/").filter(Boolean);
    const tablesIndex = parts.findIndex((part) => part.toLowerCase() === "tables");
    if (tablesIndex < 0) continue;
    const path = "Tables/" + parts.slice(tablesIndex + 1).join("/");
    if (/^Tables\/[^/]+\.csv$/i.test(path)) csvFiles.push({ file, path });
    else if (/^Tables\/(Photos|Files)\/.+/i.test(path)) files.set(path, new Uint8Array(await file.arrayBuffer()));
  }
  if (!csvFiles.length) throw new Error("Choose the exported Tables folder containing one or more table CSV files.");
  const tables = [];
  for (const { file, path } of csvFiles.sort((a, b) => a.path.localeCompare(b.path))) {
    const rows = csvRows(await file.text());
    if (!rows.length || !rows[0].some((field) => field.trim())) throw new Error(path + " has no field names.");
    const fields = rows[0].map((field) => field.trim());
    if (new Set(fields.map((field) => field.toLowerCase())).size !== fields.length) throw new Error(path + " has duplicate field names.");
    tables.push({ name: path.split("/").pop().replace(/\.csv$/i, "").replace(/^\d+-/, "") || "Imported table",
      fields, rows: rows.slice(1).map((row) => fields.map((_, i) => row[i] ?? "")), path });
  }
  return { files, tables };
}

export async function readDirectoryFiles(directoryHandle) {
  const selected = [];
  async function walk(handle, relative = "") {
    for await (const [name, entry] of handle.entries()) {
      const path = relative ? relative + "/" + name : name;
      if (entry.kind === "directory") await walk(entry, path);
      else selected.push({ file: await entry.getFile(), path: directoryHandle.name + "/" + path });
    }
  }
  await walk(directoryHandle);
  return selected;
}

export async function readDroppedDirectoryItems(dataTransferItems) {
  const roots = [...dataTransferItems].map((item) => item.webkitGetAsEntry?.()).filter(Boolean);
  if (!roots.length) throw new Error("Drop a folder from your computer to select its files.");
  const selected = [];
  async function readBatch(reader) {
    return new Promise((resolve, reject) => reader.readEntries(resolve, reject));
  }
  async function readFile(entry) {
    return new Promise((resolve, reject) => entry.file(resolve, reject));
  }
  async function walk(entry, rootName, relative = "") {
    if (entry.isFile) {
      selected.push({ file: await readFile(entry), path: rootName + "/" + relative });
      return;
    }
    if (!entry.isDirectory) return;
    const reader = entry.createReader();
    while (true) {
      const batch = await readBatch(reader);
      if (!batch.length) break;
      await Promise.all(batch.map((child) => walk(child, rootName, relative ? relative + "/" + child.name : child.name)));
    }
  }
  if (roots.some((root) => !root.isDirectory)) throw new Error("Drop a folder, not individual files.");
  for (const root of roots) await walk(root, root.name);
  if (!selected.length) throw new Error("The selected folder contains no files.");
  return selected;
}

export function readTableCsv(text, name = "Imported table") {
  const rows = csvRows(text);
  if (!rows.length || !rows[0].some((field) => field.trim())) throw new Error("The CSV must contain a header row with field names.");
  const fields = rows[0].map((field) => field.trim());
  if (new Set(fields.map((field) => field.toLowerCase())).size !== fields.length) throw new Error("The CSV contains duplicate field names.");
  return { name, fields, rows: rows.slice(1).map((row) => fields.map((_, i) => row[i] ?? "")) };
}
