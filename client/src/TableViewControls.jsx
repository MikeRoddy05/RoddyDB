import { useState } from "react";
import { defaultTableView } from "./tableViews";

const basic = [["eq", "Equals"], ["ne", "Does not equal"], ["empty", "Is empty"], ["notEmpty", "Is not empty"]];
const ordered = [["lt", "Less than / before"], ["lte", "At most / on or before"], ["gt", "Greater than / after"], ["gte", "At least / on or after"]];
function conditions(field) {
  return field?.type === "Number" || field?.type === "Date" ? [...basic, ...ordered] : [...basic, ["contains", "Contains"]];
}

export function TableViewControls({ fields, config, setConfig, views, selectedId, onSelect, onSave, onDelete }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const filterFields = fields.filter(f => !["Image", "File", "Record Link"].includes(f.type));
  const visible = config.fieldIds ?? fields.map(f => f.id);
  const update = (key, value) => setConfig(current => ({ ...current, [key]: value }));
  const updateFilter = (index, patch) => update("filters", config.filters.map((f, i) => i === index ? { ...f, ...patch } : f));
  async function save(asNew) {
    const selected = views.find(v => v.id === selectedId);
    const title = asNew ? name.trim() : selected?.name;
    if (!title) { setError("Enter a name for the view."); return; }
    if (asNew && views.some(v => v.name.toLowerCase() === title.toLowerCase())) {
      setError("A view with that name already exists."); return;
    }
    setError(""); setBusy(true);
    try {
      const id = asNew ? (globalThis.crypto?.randomUUID?.() || String(Date.now()) + Math.random()) : selectedId;
      if (await onSave({ id, name: title, config }, asNew)) setName("");
    } finally { setBusy(false); }
  }
  async function remove() {
    if (!selectedId || !window.confirm("Delete this saved view? The records will remain.")) return;
    setBusy(true);
    try { await onDelete(selectedId); } finally { setBusy(false); }
  }
  return <section className="table-view-tools" aria-label="Record views">
    <div className="table-view-toolbar">
      <label>Saved view
        <select value={selectedId || ""} onChange={e => { setError(""); onSelect(e.target.value); }}>
          <option value="">All Records</option>
          {views.map(view => <option key={view.id} value={view.id}>{view.name}</option>)}
        </select>
      </label>
      <label>Search records
        <input type="search" placeholder="Search field values" value={config.search}
          onChange={e => update("search", e.target.value)} />
      </label>
    </div>
    <details className="table-view-options">
      <summary>Filters, sorting and fields</summary>
      <div className="table-view-options-content">
        <div className="table-view-sort">
          <label>Sort by
            <select value={config.sortFieldId || ""} onChange={e => update("sortFieldId", Number(e.target.value) || null)}>
              <option value="">Default order</option>
              {filterFields.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          </label>
          <label>Direction
            <select value={config.sortDirection} disabled={!config.sortFieldId}
              onChange={e => update("sortDirection", e.target.value)}>
              <option value="asc">Ascending</option><option value="desc">Descending</option>
            </select>
          </label>
        </div>
        <div className="table-view-filter-heading"><strong>Filters</strong>
          <button type="button" className="cancel-button" disabled={!filterFields.length}
            onClick={() => update("filters", [...config.filters, { fieldId: filterFields[0].id, operator: "eq", value: "" }])}>Add filter</button>
        </div>
        {config.filters.length > 0 && <small>Records must match every filter.</small>}
        {config.filters.map((filter, index) => {
          const field = filterFields.find(f => f.id === filter.fieldId);
          return <div className="table-view-filter" key={index}>
            <select aria-label="Filter field" value={filter.fieldId}
              onChange={e => updateFilter(index, { fieldId: Number(e.target.value), operator: "eq", value: "" })}>
              {filterFields.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
            <select aria-label="Filter condition" value={filter.operator} onChange={e => updateFilter(index, { operator: e.target.value })}>
              {conditions(field).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            {!["empty", "notEmpty"].includes(filter.operator) &&
              <input aria-label="Filter value" type={field?.type === "Number" ? "number" : field?.type === "Date" ? "date" : "text"}
                step={field?.type === "Number" ? "any" : undefined} value={filter.value ?? ""}
                onChange={e => updateFilter(index, { value: e.target.value })} />}
            <button type="button" className="record-action-button" onClick={() => update("filters", config.filters.filter((_, i) => i !== index))}>Remove</button>
          </div>;
        })}
        <fieldset className="table-view-fields"><legend>Visible fields</legend>
          {fields.map(f => <label key={f.id}><input type="checkbox" checked={visible.includes(f.id)}
            onChange={() => update("fieldIds", visible.includes(f.id) ? visible.filter(id => id !== f.id) : [...visible, f.id])} /> {f.name}</label>)}
          <button type="button" className="record-action-button" onClick={() => update("fieldIds", null)}>Show all</button>
        </fieldset>
        <button type="button" className="cancel-button" onClick={() => setConfig(defaultTableView())}>Reset view options</button>
      </div>
    </details>
    <div className="table-view-save">
      <input aria-label="New view name" placeholder="New view name" value={name} onChange={e => setName(e.target.value)} />
      <button type="button" className="cancel-button" disabled={busy} onClick={() => save(true)}>Save as new</button>
      {selectedId && <>
        <button type="button" className="cancel-button" disabled={busy} onClick={() => save(false)}>Update view</button>
        <button type="button" className="record-action-button record-action-delete" disabled={busy} onClick={remove}>Delete view</button>
      </>}
    </div>
    {error && <p role="alert" className="image-picker-error">{error}</p>}
  </section>;
}
