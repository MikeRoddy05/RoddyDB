import { useState } from "react";

const comparisonOptions = [
  ["eq", "Equals"], ["ne", "Does not equal"], ["lt", "Less than"],
  ["lte", "Less than or equal"], ["gt", "Greater than"], ["gte", "Greater than or equal"],
  ["empty", "Is empty"], ["notEmpty", "Is not empty"]
];

function operatorsFor(field) {
  return field?.type === "Number" || field?.type === "Date" ? comparisonOptions
    : [...comparisonOptions.filter(([key]) => ["eq", "ne", "empty", "notEmpty"].includes(key)), ["contains", "Contains"]];
}

export default function TotalSettings({ fields, totals, onChange, draft, setDraft }) {
  const numbers = fields.filter((field) => field.type === "Number");
  const filterFields = fields.filter((field) => field.type !== "Image");
  const [editingIndex, setEditingIndex] = useState(null);
  const filterField = filterFields.find((field) => field.id === draft?.filter?.fieldId);
  const needsValue = !!filterField && !["empty", "notEmpty"].includes(draft?.filter?.operator);
  const valid = !!draft?.label.trim() && (draft.operation === "count" || numbers.some((field) => field.id === draft.fieldId))
    && (!needsValue || (String(draft.filter.value ?? "").trim() !== ""
      && (filterField.type !== "Number" || Number.isFinite(Number(draft.filter.value)))));

  function start(index = null) {
    setEditingIndex(index);
    setDraft(index === null
      ? { label: "", operation: "count", fieldId: numbers[0]?.id ?? null, filter: null }
      : { ...totals[index], filter: totals[index].filter ? { ...totals[index].filter } : null });
  }

  function change(key, value) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  function changeFilter(key, value) {
    setDraft((current) => ({ ...current, filter: { ...current.filter, [key]: value } }));
  }

  function save() {
    if (!valid) return;
    const total = { ...draft, label: draft.label.trim(),
      fieldId: draft.operation === "count" ? null : draft.fieldId,
      filter: draft.filter?.fieldId ? draft.filter : null };
    onChange(editingIndex === null ? [...totals, total] : totals.map((item, index) => index === editingIndex ? total : item));
    setDraft(null);
    setEditingIndex(null);
  }

  return (
    <section className="custom-total-settings">
      <h3>Additional totals</h3>
      <p>Optional calculations appear only when you add them.</p>
      {totals.map((total, index) => <div className="custom-total-item" key={index}>
        <span>{total.label}</span>
        <button type="button" className="record-action-button" disabled={!!draft} onClick={() => start(index)}>Edit</button>
        <button type="button" className="record-action-button record-action-delete" disabled={!!draft}
          onClick={() => onChange(totals.filter((_, position) => position !== index))}>Remove</button>
      </div>)}
      {draft ? <div className="total-draft">
        <label htmlFor="total-name">Total Label</label>
        <input id="total-name" value={draft.label} onChange={(event) => change("label", event.target.value)}
          placeholder="e.g. Average age" />
        <label htmlFor="total-operation">Calculation</label>
        <select id="total-operation" value={draft.operation} onChange={(event) => {
          const operation = event.target.value;
          setDraft((current) => ({ ...current, operation, fieldId: current.fieldId || numbers[0]?.id || null }));
        }}>
          <option value="count">Count records</option>
          <option value="sum" disabled={!numbers.length}>Sum</option>
          <option value="average" disabled={!numbers.length}>Average</option>
        </select>
        {draft.operation !== "count" && <>
          <label htmlFor="total-number">Number Field</label>
          <select id="total-number" value={draft.fieldId || ""} onChange={(event) => change("fieldId", Number(event.target.value))}>
            {!numbers.length && <option value="">No number fields</option>}
            {numbers.map((field) => <option key={field.id} value={field.id}>{field.name}</option>)}
          </select>
        </>}
        <label htmlFor="total-filter">Filter Field (optional)</label>
        <select id="total-filter" value={draft.filter?.fieldId || ""}
          onChange={(event) => change("filter", event.target.value
            ? { fieldId: Number(event.target.value), operator: "eq", value: "" } : null)}>
          <option value="">All records</option>
          {filterFields.map((field) => <option key={field.id} value={field.id}>{field.name}</option>)}
        </select>
        {filterField && <>
          <label htmlFor="total-operator">Condition</label>
          <select id="total-operator" value={draft.filter.operator}
            onChange={(event) => changeFilter("operator", event.target.value)}>
            {operatorsFor(filterField).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
          {needsValue && <>
            <label htmlFor="total-value">Value</label>
            <input id="total-value" type={filterField.type === "Number" ? "number" : filterField.type === "Date" ? "date" : "text"}
              step={filterField.type === "Number" ? "any" : undefined} value={draft.filter.value}
              onChange={(event) => changeFilter("value", event.target.value)} />
          </>}
        </>}
        <div className="modal-actions">
          <button type="button" className="cancel-button" onClick={() => { setDraft(null); setEditingIndex(null); }}>Cancel</button>
          <button type="button" className="primary-button" disabled={!valid} onClick={save}>Apply Total</button>
        </div>
      </div> : <button type="button" className="cancel-button" onClick={() => start()}>Add Total</button>}
    </section>
  );
}
