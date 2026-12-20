import { FileFieldValue } from "./FileField";
import { DismissibleOverlay } from "./DismissibleOverlay";
import { useContext, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowUpRight, Link2 } from "lucide-react";
import { RecordLinksContext } from "./recordLinksContext";

function linkKeys(value) {
  return typeof value === "string" ? [...new Set(value.split(",").filter(Boolean))] : [];
}

function recordLabel(table, record) {
  const fields = table.fields || [];
  const title = fields.find(f => f.id === table.cardTitleFieldId && f.type === "Text")
    || fields.find(f => f.type === "Text");
  return String((title && record.values?.[title.id]) || ("Record " + record.id));
}

function optionsFor(database) {
  return (database?.tables || []).flatMap(table => (table.records || []).map(record => ({
    key: table.id + ":" + record.id, tableId: table.id, recordId: record.id,
    table: table.name, label: recordLabel(table, record)
  })));
}

export function LinkedValue({ field, value, onViewRecord }) {
  const { database, onView } = useContext(RecordLinksContext);
  if (!value) return "—";
  if (field.type === "Link") {
    return /^https?:\/\//i.test(String(value))
      ? <a href={value} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()}>{value}</a>
      : String(value);
  }
  const options = optionsFor(database);
  return <span>{linkKeys(value).map((key, index) => {
    const item = options.find(o => o.key === key);
    return <span key={key}>{index > 0 && ", "}{item ?
      <button type="button" className="linked-record-button" onClick={e => {
        e.stopPropagation(); (onViewRecord || onView)(item.tableId, item.recordId);
      }}><Link2 size={14} aria-hidden="true" /> {item.table} / {item.label}
        <ArrowUpRight size={13} aria-hidden="true" /></button> : "Unavailable record"}</span>;
  })}</span>;
}

export function RecordLinkPicker({ field, value, onChange }) {
  const { database } = useContext(RecordLinksContext);
  const keys = linkKeys(value);
  const options = optionsFor(database);
  const [previewKey, setPreviewKey] = useState(null);
  return <div>
    <label htmlFor={"record-" + field.id}>{field.name}</label>
    <select id={"record-" + field.id} value="" onChange={e => {
      if (e.target.value && !keys.includes(e.target.value)) onChange([...keys, e.target.value].join(","));
    }}>
      <option value="">Select a record to link</option>
      {(database?.tables || []).map(table => <optgroup key={table.id} label={table.name}>
        {options.filter(o => o.tableId === table.id && !keys.includes(o.key)).map(o =>
          <option key={o.key} value={o.key}>{o.label} (#{o.recordId})</option>)}
      </optgroup>)}
    </select>
    {keys.map(key => {
      const item = options.find(o => o.key === key);
      return <div key={key} style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 6 }}>
        {item ? <button type="button" className="linked-record-button" onClick={() => setPreviewKey(key)}>
          <Link2 size={14} aria-hidden="true" /> {item.table} / {item.label}
          <ArrowUpRight size={13} aria-hidden="true" />
        </button> : <span>Unavailable record</span>}
        <button type="button" className="record-action-button"
          onClick={() => onChange(keys.filter(k => k !== key).join(","))}>Remove</button>
      </div>;
    })}
    {previewKey && <LinkedRecordPreview recordKey={previewKey} onNavigate={setPreviewKey}
      onClose={() => setPreviewKey(null)} />}
  </div>;
}

function LinkedRecordPreview({ recordKey, onNavigate, onClose }) {
  const { database } = useContext(RecordLinksContext);
  const closeRef = useRef(null);
  useEffect(() => {
    const previous = document.activeElement;
    closeRef.current?.focus();
    return () => previous?.focus();
  }, []);
  const [tableId, recordId] = recordKey.split(":");
  const table = database?.tables?.find(t => String(t.id) === tableId);
  const record = table?.records?.find(r => String(r.id) === recordId);
  const fieldIds = record?.detailFieldIds ?? table?.detailFieldIds;
  const fields = (table?.fields || []).filter(field =>
    (!Array.isArray(fieldIds) || fieldIds.includes(field.id)) &&
    record?.values?.[field.id] !== null && record?.values?.[field.id] !== undefined &&
    record?.values?.[field.id] !== "");
  return createPortal(
    <DismissibleOverlay className="modal-overlay linked-preview-overlay" onDismiss={onClose} onKeyDown={e => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } }}>
      <div className="modal linked-preview" role="dialog" aria-modal="true"
        aria-label="Linked record preview" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <div><p>{table?.name || "Record"}</p>
            <h2>{record ? recordLabel(table, record) : "Unavailable record"}</h2></div>
          <button ref={closeRef} type="button" className="cancel-button" onClick={onClose}>Close</button>
        </div>
        <dl className="linked-preview-fields">
          {fields.map(field => {
            const value = record.values[field.id];
            return <div key={field.id}>
              <dt>{field.name}</dt>
              <dd>{field.type === "Image" ? <img src={value} alt={field.name} />
                : field.type === "File" ? <FileFieldValue value={value} /> : field.type === "Link" || field.type === "Record Link" ?
                  <LinkedValue field={field} value={value}
                    onViewRecord={(t, r) => onNavigate(t + ":" + r)} />
                : String(value)}</dd>
            </div>;
          })}
        </dl>
      </div>
    </DismissibleOverlay>, document.body
  );
}
