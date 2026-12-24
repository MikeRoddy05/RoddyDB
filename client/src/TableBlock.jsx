import { FileFieldValue } from "./FileField";
import { LinkedValue } from "./LinkedRecords";
import { tableBlockRecords, parseRecordLimit } from "./tableBlockData";
import { visibleRecordFields } from "./detailVisibility";

const basic = [["eq", "Equals"], ["ne", "Does not equal"], ["empty", "Is empty"], ["notEmpty", "Is not empty"]];
const ordered = [["lt", "Less than"], ["lte", "Less than or equal"], ["gt", "Greater than"], ["gte", "Greater than or equal"]];
function conditions(field) {
  return field?.type === "Number" || field?.type === "Date" ? [...basic, ...ordered] : [...basic, ["contains", "Contains"]];
}

export function TableBlockSettings({ fields, config, onChange }) {
  const visible = config.fieldIds ?? fields.map((field) => field.id);
  const filterFields = fields.filter((field) => field.type !== "Image");
  const filters = config.tableFilters || [];
  function update(key, value) { onChange((current) => ({ ...current, [key]: value })); }
  function updateFilter(index, patch) {
    update("tableFilters", filters.map((filter, i) => i === index ? { ...filter, ...patch } : filter));
  }
  return <section className="table-block-settings">
    <fieldset className="block-field-list">
      <legend>Visible fields</legend>
      {fields.length ? fields.map((field) => <label key={field.id}>
        <input type="checkbox" checked={visible.includes(field.id)} onChange={() => update("fieldIds",
          visible.includes(field.id) ? visible.filter((id) => id !== field.id) : [...visible, field.id])} /> {field.name}
      </label>) : <p>No fields available.</p>}
    </fieldset>
    <label htmlFor="table-sort">Sort By</label>
    <select id="table-sort" value={config.sortFieldId || ""} onChange={(event) => update("sortFieldId", Number(event.target.value) || null)}>
      <option value="">Default order</option>
      {filterFields.map((field) => <option key={field.id} value={field.id}>{field.name}</option>)}
    </select>
    {config.sortFieldId && <>
      <label htmlFor="table-direction">Sort Direction</label>
      <select id="table-direction" value={config.sortDirection || "asc"} onChange={(event) => update("sortDirection", event.target.value)}>
        <option value="asc">Ascending</option><option value="desc">Descending</option>
      </select>
    </>}
    <label htmlFor="table-limit">Record Limit (optional)</label>
    <input id="table-limit" type="text" inputMode="numeric" value={config.recordLimit ?? ""}
      aria-invalid={parseRecordLimit(config.recordLimit) === undefined}
      aria-describedby="table-limit-help" placeholder="e.g. 10"
      onChange={(event) => update("recordLimit", event.target.value)} />
    <p id="table-limit-help" className="record-limit-help">
      {parseRecordLimit(config.recordLimit) === undefined
        ? "Enter a whole number of 1 or more, or leave blank."
        : "Leave blank to show all records."}
    </p>
    <div className="table-filter-heading"><h3>Filters</h3>
      <button type="button" className="cancel-button" disabled={!filterFields.length}
        onClick={() => update("tableFilters", [...filters, { fieldId: filterFields[0].id, operator: "eq", value: "" }])}>Add Filter</button>
    </div>
    {filters.length > 0 && <p>Records must match every filter.</p>}
    {filters.map((filter, index) => {
      const field = filterFields.find((item) => item.id === filter.fieldId);
      return <div className="table-filter-item" key={index}>
        <label htmlFor={"filter-field-" + index}>Field</label>
        <select id={"filter-field-" + index} value={filter.fieldId}
          onChange={(event) => updateFilter(index, { fieldId: Number(event.target.value), operator: "eq", value: "" })}>
          {filterFields.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
        <label htmlFor={"filter-op-" + index}>Condition</label>
        <select id={"filter-op-" + index} value={filter.operator}
          onChange={(event) => updateFilter(index, { operator: event.target.value })}>
          {conditions(field).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        {!["empty", "notEmpty"].includes(filter.operator) && <>
          <label htmlFor={"filter-value-" + index}>Value</label>
          <input id={"filter-value-" + index} type={field?.type === "Number" ? "number" : field?.type === "Date" ? "date" : "text"}
            step={field?.type === "Number" ? "any" : undefined} required value={filter.value ?? ""}
            onChange={(event) => updateFilter(index, { value: event.target.value })} />
        </>}
        <button type="button" className="record-action-button record-action-delete"
          onClick={() => update("tableFilters", filters.filter((_, i) => i !== index))}>Remove Filter</button>
      </div>;
    })}
  </section>;
}

export function TableBlock({ table, config = {}, onViewRecord, formatValue }) {
  const { count, records } = tableBlockRecords(table, config);
  const fields = (table.fields || []).filter((field) =>
    (!Array.isArray(config.fieldIds) || config.fieldIds.includes(field.id)) &&
    (!records.length || records.some((record) => visibleRecordFields([field], record, table).length > 0)));
  return <>
    {config.showTotal !== false && <p className="gallery-total">
      {config.totalLabel?.trim() || "Total records"}: <strong>{count}</strong>
    </p>}
    {config.showData !== false && (fields.length && records.length ? <div className="records-table-scroll">
      <table className="records-table">
        <thead><tr>{fields.map((field) => <th key={field.id}>{field.name}</th>)}<th><span className="table-detail-heading">Details</span></th></tr></thead>
        <tbody>{records.map((record) => <tr key={record.id} className="table-block-row"
          onClick={() => onViewRecord(record.id)}>
          {fields.map((field) => {
            if (!visibleRecordFields([field], record, table).length) return <td key={field.id} />;
            const value = record.values?.[field.id];
            return <td key={field.id} className={field.type === "Text" ? "multiline-value" : undefined}>{value === null || value === undefined || value === "" ? "—"
              : field.type === "File" ? <FileFieldValue value={value} /> : field.type === "Link" || field.type === "Record Link" ? <LinkedValue field={field} value={value} />
              : field.type === "Image" ? <img className="table-block-image" src={value} alt={field.name} />
              : formatValue(field, value)}</td>;
          })}
          <td><button type="button" className="record-action-button" aria-label={"View record " + record.id}
            onClick={(event) => { event.stopPropagation(); onViewRecord(record.id); }}>View</button></td>
        </tr>)}</tbody>
      </table>
    </div> : <div className="overview-block-empty">{fields.length ? "No matching records." : "No visible fields selected."}</div>)}
  </>;
}
