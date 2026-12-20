import { useState } from "react";
import { FileUp } from "lucide-react";
import { apiFetch } from "./api";

const legacyPrefix = "roddy-file:";
const storedPrefix = "roddy-stored-file:";
const maxBytes = 20 * 1024 * 1024;

function parseFile(value) {
  if (value && typeof value === "object" &&
      typeof value.name === "string" &&
      typeof value.url === "string") {
    return value;
  }
  if (typeof value !== "string") return null;
  const prefix = value.startsWith(storedPrefix) ? storedPrefix : value.startsWith(legacyPrefix) ? legacyPrefix : null;
  if (!prefix) return null;
  try {
    const file = JSON.parse(value.slice(prefix.length));
    if (typeof file.name !== "string") return null;
    if (prefix === legacyPrefix && typeof file.data === "string" && file.data.startsWith("data:")) return file;
    if (prefix === storedPrefix && file.id && file.tableId) return file;
  } catch { return null; }
  return null;
}

function fileUrl(file) {
  if (file.url) return file.url;
  return "/api/databases/tables/" + encodeURIComponent(file.tableId) + "/files/" + encodeURIComponent(file.id);
}

export function FileFieldValue({ value }) {
  const file = parseFile(value);
  if (!file) return "—";
  const href = file.data || (fileUrl(file) + "?name=" + encodeURIComponent(file.name));
  return <a className="file-field-download" href={href} download={file.name}
    onClick={event => event.stopPropagation()}>{file.name}</a>;
}

export function FileFieldPicker({ auth, tableId, field, value, onChange, onBusyChange, onUploaded }) {
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const file = parseFile(value);
  async function loadFile(selected) {
    if (!selected || busy) return;
    if (!selected.size || selected.size > maxBytes) {
      setError("Choose a non-empty file up to 20 MB.");
      return;
    }
    setError("");
    setBusy(true);
    onBusyChange(field.id, true);
    try {
      const response = await apiFetch(auth, "/api/databases/tables/" + tableId + "/files", {
        method: "POST",
        headers: { "Content-Type": "application/octet-stream", "X-File-Name": encodeURIComponent(selected.name) },
        body: selected
      });
      if (!response.ok) throw new Error("Upload failed");
      const saved = await response.json();
      onUploaded(fileUrl(saved));
      onChange(storedPrefix + JSON.stringify(saved));
    } catch {
      setError("The file could not be uploaded. Please try again.");
    } finally {
      setBusy(false);
      onBusyChange(field.id, false);
    }
  }
  return <div className="image-picker">
    <label className="image-picker-label" htmlFor={"file-field-" + field.id}>{field.name}</label>
    <div className={dragging ? "image-dropzone image-dropzone-active" : "image-dropzone"}
      onDragOver={e => { e.preventDefault(); setDragging(true); }}
      onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget)) setDragging(false); }}
      onDrop={e => { e.preventDefault(); setDragging(false); loadFile(e.dataTransfer.files[0]); }}>
      <label className="image-browse" htmlFor={"file-field-" + field.id}>
        <input className="image-file-input" type="file" id={"file-field-" + field.id} disabled={busy}
          onChange={e => { loadFile(e.target.files[0]); e.target.value = ""; }} />
        <FileUp size={22} /><span>{busy ? "Uploading file..." : "Browse files"}</span>
        <small>or drag and drop a file, up to 20 MB</small>
      </label>
    </div>
    {error && <p className="image-picker-error" role="alert">{error}</p>}
    {file && <div className="image-picker-preview"><FileFieldValue value={value} />
      <button type="button" className="record-action-button record-action-delete" disabled={busy}
        onClick={() => onChange("")}>Remove</button>
    </div>}
  </div>;
}
