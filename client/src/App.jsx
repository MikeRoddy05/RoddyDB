import { downloadDatabaseArchive } from "./databaseExport";
import { readDatabaseImport, readDatabaseFolderImport, readDirectoryFiles, readTableFolderImport } from "./databaseImport";
import { TableViewControls } from "./TableViewControls";
import { applyTableView, defaultTableView, normalizeTableView } from "./tableViews";
import { FileFieldPicker, FileFieldValue } from "./FileField";
import { DismissibleOverlay } from "./DismissibleOverlay";
import { LinkedValue, RecordLinkPicker } from "./LinkedRecords";
import { RecordLinksContext } from "./recordLinksContext";
import { useAuth } from "./useAuth";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { apiFetch } from "./api";
import TotalSettings from "./TotalSettings";
import AccountPage from "./AccountPage";
import { TableBlock, TableBlockSettings } from "./TableBlock";
import { tableBlockRecords, parseRecordLimit } from "./tableBlockData";
import { visibleRecordFields } from "./detailVisibility";
import { calculateTotal } from "./totals";
import AuthPage from "./AuthPage";
import {
  Database,
  Table2,
  Plus,

  Sun,
  Moon,
  UserCircle,
  X,
  ArrowRight,
  ChevronRight,
  Settings,
  Pencil,
  Check,
  ImagePlus
} from "lucide-react";
import "./App.css";

function Sidebar({
  databases,
  currentDatabase,
  currentTableId,
  isEditing,
  onOpenDatabase,
  onOpenTable,
  onBackToOverview,
  onCreateDatabase,
  onCreateTable
}) {
  return (
    <aside className="sidebar">
      <div className="logo">
        <Database size={24} />
        <h2>RoddyDB</h2>
      </div>

      <div className="sidebar-section">
        <p className="section-label">WORKSPACE</p>

        <button
          className={`sidebar-item ${!currentDatabase ? "active" : ""}`}
          onClick={() => {
            onBackToOverview();
          }}
        >
          <Database size={17} />
          My Databases
        </button>

      </div>

      {currentDatabase && (
        <div className="sidebar-section database-navigation">
          <p className="section-label">CURRENT DATABASE</p>

          <button
            className="sidebar-item active"
            onClick={() => onOpenDatabase(currentDatabase.id)}
          >
            <Database size={17} />
            {currentDatabase.name}
          </button>

          {isEditing && <>
          <div className="sidebar-tables">
            {currentDatabase.tables.map((table) => (
              <button
                className={`sidebar-table ${currentTableId === table.id ? "active" : ""}`}
                key={table.id}
                onClick={() => onOpenTable(table.id)}
              >
                <Table2 size={15} />
                {table.name}
              </button>
            ))}
          </div>

          <button className="sidebar-add-table" onClick={onCreateTable}>
            <Plus size={15} />
            New Table
          </button>
          </>}
        </div>
      )}

      {!currentDatabase && (
        <>
          <div className="sidebar-database-list">
            <p className="section-label">DATABASES</p>

            {databases.map((database) => (
              <button
                className="sidebar-table"
                key={database.id}
                onClick={() => onOpenDatabase(database.id)}
              >
                <Database size={15} />
                {database.name}
              </button>
            ))}
          </div>

          <button className="create-database" onClick={onCreateDatabase}>
            <Plus size={17} />
            New Database
          </button>
        </>
      )}
    </aside>
  );
}

function Header({ currentDatabase, currentTable, isAccountPage, onAccount, onBackToOverview, onBackToDatabase, theme, onToggleTheme, isAuthenticated = false, accountName }) {
  const accountInitial = accountName?.trim()?.charAt(0).toUpperCase() || "U";
  return (
    <header className="header">
      <div className="breadcrumb">
        <button onClick={onBackToOverview}>Workspace</button>

        {currentDatabase && (
          <>
            <ChevronRight size={14} />
            <button onClick={onBackToDatabase}>{currentDatabase.name}</button>
          </>
        )}

        {currentTable && (
          <>
            <ChevronRight size={14} />
            <span>{currentTable.name}</span>
          </>
        )}

        {!currentDatabase && <span>{isAccountPage ? "Account" : "Overview"}</span>}
      </div>

      <div className="header-actions">


        <button className="icon-button" type="button" title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"} onClick={onToggleTheme}>
          {theme === "dark" ? <Sun size={19} /> : <Moon size={19} />}
        </button>

        <button className="icon-button" type="button"
          title={isAuthenticated ? (accountName ? "Signed in as " + accountName : "Signed in") : "Sign in"}
          aria-label={isAuthenticated ? (accountName ? "Account, signed in as " + accountName : "Signed-in account") : "Sign in"}
          onClick={onAccount}>
          {isAuthenticated ? <span className="account-avatar" aria-hidden="true"><span className="account-avatar-initial">{accountInitial}</span></span> : <UserCircle size={21} />}
        </button>
      </div>
    </header>
  );
}

function Dashboard({
  databases, followingDatabases, ownerName,
  onCreateDatabase,
  onOpenDatabase,
  onOpenFollowingDatabase,
  onOpenSettings,
  isAuthenticated
}) {
  if (databases.length === 0 && followingDatabases.length === 0) {
    return (
      <main className="main-content">
        <div className="welcome">
          <h1>Welcome to RoddyDB</h1>
          <p>
            A place to build, organize, and explore your data.
            Create your first database to get started.
          </p>

          <button className="primary-button" onClick={onCreateDatabase}>
            <Plus size={18} />
            Create Database
          </button>
          {isAuthenticated && <button type="button" className="table-settings-trigger" aria-label="Overview settings" title="Overview settings" onClick={onOpenSettings}>
            <Settings size={18} />
          </button>}
        </div>
      </main>
    );
  }

  return (
    <main className="main-content">
      <div className="overview">
        <div className="overview-heading">
          <div>
            <div className="table-title">
              <h1>Overview</h1>
              {isAuthenticated && <button type="button" className="table-settings-trigger" aria-label="Overview settings" title="Overview settings" onClick={onOpenSettings}>
                <Settings size={18} />
              </button>}
            </div>
            <p>Your databases and workspace activity.</p>
          </div>

          <button className="primary-button" onClick={onCreateDatabase}>
            <Plus size={18} />
            Create Database
          </button>
        </div>

        {databases.length > 0 && <div className="database-section">
          <h2>Workspace Databases</h2>

          <div className="database-list">
            {databases.map((database) => (
              <button
                className="database-row"
                key={database.id}
                onClick={() => onOpenDatabase(database.id)}
              >
                <Database size={22} className="database-icon" />

                <div className="database-info">
                  <h3>{database.name}</h3>
                  <p>{database.description || "No description"}</p>
                  <p>Owner: {ownerName || "Unassigned"}</p>
                </div>

                <span className="table-count">
                  {database.tables.length} tables
                </span>

                <ArrowRight size={18} className="open-database" />
              </button>
            ))}
          </div>
        </div>}

        {followingDatabases.length > 0 && <div className="database-section">
          <h2>Following</h2>
          <div className="database-list">
            {followingDatabases.map((database) => (
              <button
                className="database-row"
                key={database.publicId}
                onClick={() => onOpenFollowingDatabase(database.publicId)}
              >
                <Database size={22} className="database-icon" />
                <div className="database-info">
                  <h3>{database.name}</h3>
                  <p>{database.description || "No description"}</p>
                  <p>Public database</p>
                </div>
                <ArrowRight size={18} className="open-database" />
              </button>
            ))}
          </div>
        </div>}
      </div>
    </main>
  );
}

const blockWidths = [
  { value: 4, label: "One third" }, { value: 6, label: "Half" },
  { value: 8, label: "Two thirds" }, { value: 12, label: "Full width" }
];

function getBlockWidth(value) {
  return blockWidths.some((width) => width.value === Number(value)) ? Number(value) : 12;
}

function BlockSettingsModal({ tables, block, onClose, onSave }) {
  const [type, setType] = useState(block?.type || "gallery");
  const [tableId, setTableId] = useState(block?.tableId ?? tables[0]?.id ?? "");
  const [title, setTitle] = useState(block?.title || "");
  const [config, setConfig] = useState(() => ({
    showData: true, showTotal: true, layoutWidth: 12, ...(block?.config || {})
  }));
  const [busy, setBusy] = useState(false);
  const [totalDraft, setTotalDraft] = useState(null);
  const table = tables.find((item) => item.id === Number(tableId));
  const fields = table?.fields || [];
  const numericFields = fields.filter((field) => field.type === "Number");
  const groupFields = fields.filter((field) => field.type !== "Image");
  const visibleIds = config.fieldIds ?? fields.map((field) => field.id);
  const recordLimit = parseRecordLimit(config.recordLimit);
  const invalidLimit = type === "table" && recordLimit === undefined;

  function setOption(key, value) {
    setConfig((current) => ({ ...current, [key]: value }));
  }

  function toggleField(id) {
    setOption("fieldIds", visibleIds.includes(id) ? visibleIds.filter((value) => value !== id) : [...visibleIds, id]);
  }

  async function submit(event) {
    event.preventDefault();
    if (!tableId || busy || totalDraft || invalidLimit) return;
    const options = {
      ...config,
      fieldIds: type === "gallery" || type === "table" ? (config.fieldIds ?? null) : null,
      recordLimit: type === "table" ? recordLimit : null,
      tableFilters: type === "table" ? (config.tableFilters || []) : [],
      sortFieldId: type === "table" ? (config.sortFieldId || null) : null,
      metric: type === "summary" ? (config.metric || "count") : "count",
      numberFieldId: type === "summary" && config.metric === "sum"
        ? Number(config.numberFieldId || numericFields[0]?.id) : null,
      groupFieldId: type === "summary" ? Number(config.groupFieldId || groupFields[0]?.id) || null : null
    };
    setBusy(true);
    try {
      if (await onSave({ type, tableId: Number(tableId), title: title.trim(), config: options }, block?.id)) onClose();
    } finally {
      setBusy(false);
    }
  }

  return (
    <DismissibleOverlay className="modal-overlay" onDismiss={busy ? undefined : onClose}>
      <div className="modal block-settings-modal" role="dialog" aria-modal="true" aria-labelledby="block-settings-title"
        onClick={(event) => event.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 id="block-settings-title">{block ? "Block Settings" : "Add Block"}</h2>
            <p>Choose what appears on the overview.</p>
          </div>
        </div>
        <form onSubmit={submit}>
          <label htmlFor="block-type">Block Type</label>
          <select id="block-type" value={type} disabled={!!block}
            onChange={(event) => setType(event.target.value)}>
            <option value="gallery">Gallery</option>
            <option value="summary">Summary</option>
            <option value="table">Table</option>
          </select>
          <label htmlFor="block-table">Source Table</label>
          <select id="block-table" value={tableId} disabled={!!block} required
            onChange={(event) => { setTableId(Number(event.target.value)); setConfig({ showData: true, showTotal: true, layoutWidth: getBlockWidth(config.layoutWidth) }); setTotalDraft(null); }}>
            {tables.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
          <label htmlFor="block-title">Block Title (optional)</label>
          <input id="block-title" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Use the table name" />
          <label htmlFor="block-width">Block Width</label>
          <select id="block-width" value={getBlockWidth(config.layoutWidth)}
            onChange={(event) => setOption("layoutWidth", Number(event.target.value))}>
            {blockWidths.map((width) => <option key={width.value} value={width.value}>{width.label}</option>)}
          </select>
          {type === "summary" && <>
            <label htmlFor="summary-metric">Calculation</label>
            <select id="summary-metric" value={config.metric || "count"} onChange={(event) => setOption("metric", event.target.value)}>
              <option value="count">Count records</option>
              <option value="sum" disabled={!numericFields.length}>Sum a number field</option>
            </select>
            {config.metric === "sum" && <>
              <label htmlFor="summary-number">Number Field</label>
              <select id="summary-number" value={config.numberFieldId || numericFields[0]?.id || ""} required
                onChange={(event) => setOption("numberFieldId", Number(event.target.value))}>
                {numericFields.map((field) => <option key={field.id} value={field.id}>{field.name}</option>)}
              </select>
            </>}
            <label htmlFor="summary-group">Group Data By</label>
            <select id="summary-group" value={config.groupFieldId || groupFields[0]?.id || ""}
              disabled={!groupFields.length} onChange={(event) => setOption("groupFieldId", Number(event.target.value))}>
              {!groupFields.length && <option value="">No fields available</option>}
              {groupFields.map((field) => <option key={field.id} value={field.id}>{field.name}</option>)}
            </select>
          </>}
          <div className="block-checkboxes">
            <label><input type="checkbox" checked={config.showData !== false}
              onChange={(event) => setOption("showData", event.target.checked)} /> Show data</label>
            <label><input type="checkbox" checked={config.showTotal !== false}
              onChange={(event) => setOption("showTotal", event.target.checked)} /> Show default total</label>
          </div>
          {config.showTotal !== false && <>
            <label htmlFor="default-total-label">Default Total Label</label>
            <input id="default-total-label" value={config.totalLabel ?? (type === "summary" && config.metric === "sum"
                ? "Total " + (numericFields.find((field) => field.id === config.numberFieldId)?.name || "value") : "Total records")}
              onChange={(event) => setOption("totalLabel", event.target.value)} />
          </>}
          {type === "table" && <TableBlockSettings key={"table-settings-" + tableId} fields={fields} config={config} onChange={setConfig} />}
          <TotalSettings key={"total-settings-" + tableId} fields={fields} totals={config.customTotals || []}
            onChange={(totals) => setOption("customTotals", totals)} draft={totalDraft} setDraft={setTotalDraft} />
          {type === "gallery" && <>
            <label className="settings-checkbox"><input type="checkbox" checked={config.cardDisplay != null}
              onChange={(event) => setOption("cardDisplay", event.target.checked ? { ...(table?.cardDisplay || {}) } : null)} />
              Customize card appearance for this gallery</label>
            {config.cardDisplay != null && <CardDisplaySettings fields={fields} value={config.cardDisplay}
              onChange={(value) => setOption("cardDisplay", value)} />}
          </>}
          {type === "gallery" && config.showData !== false && fields.length > 0 && (
            <fieldset className="block-field-list">
              <legend>Card fields</legend>
              <p>Choose the additional fields shown on each card. Card appearance controls the title and cover.</p>
              {fields.map((field) => <label key={field.id}>
                <input type="checkbox" checked={visibleIds.includes(field.id)} onChange={() => toggleField(field.id)} /> {field.name}
              </label>)}
            </fieldset>
          )}
          <div className="modal-actions">
            <button type="button" className="cancel-button" onClick={onClose} disabled={busy}>Cancel</button>
            <button type="submit" className="primary-button" disabled={busy || !tableId || !!totalDraft || invalidLimit}>Save Block</button>
          </div>
        </form>
      </div>
    </DismissibleOverlay>
  );
}

function AdditionalTotals({ table, config }) {
  const totals = config?.customTotals || [];
  if (!totals.length) return null;
  return <div className="additional-totals">
    {totals.map((total, index) => {
      const records = config?.tableFilters?.length
        ? tableBlockRecords(table, config).filteredRecords : (table.records || []);
      const value = calculateTotal(total, records, table.fields || []);
      return <div className="summary-total" key={index}>
        <span>{total.label}</span>
        <strong>{value === null ? "—" : new Intl.NumberFormat(undefined, { maximumFractionDigits: 20 }).format(value)}</strong>
      </div>;
    })}
  </div>;
}

function SummaryBlock({ table, config = {} }) {
  const records = table.records || [];
  const fields = table.fields || [];
  const groupField = fields.find((field) => field.id === config.groupFieldId)
    || fields.find((field) => field.type !== "Image");
  const numberField = fields.find((field) => field.id === config.numberFieldId && field.type === "Number");
  const isSum = config.metric === "sum" && !!numberField;
  const amount = (record) => {
    if (!isSum) return 1;
    const value = Number(record.values?.[numberField.id]);
    return Number.isFinite(value) ? value : 0;
  };
  const total = records.reduce((sum, record) => sum + amount(record), 0);
  const groups = new Map();
  if (groupField) {
    for (const record of records) {
      const value = record.values?.[groupField.id];
      const label = value === null || value === undefined || String(value).trim() === ""
        ? "Not set" : formatCardValue(groupField, value);
      groups.set(label, (groups.get(label) || 0) + amount(record));
    }
  }
  const format = (value) => new Intl.NumberFormat(undefined, { maximumFractionDigits: 20 }).format(value);
  return (
    <div className="summary-block">
      {config.showTotal !== false && <div className="summary-total">
        <span>{config.totalLabel?.trim() || (isSum ? "Total " + numberField.name : "Total records")}</span>
        <strong>{format(total)}</strong>
      </div>}
      {config.showData !== false && groupField && <div className="summary-breakdown">
        <h4>By {groupField.name}</h4>
        {groups.size ? [...groups].map(([label, value]) => <div className="summary-row" key={label}>
          <span>{label}</span><strong>{format(value)}</strong>
        </div>) : <p>No records yet.</p>}
      </div>}
    </div>
  );
}

function OverviewBlocks({ database, isEditing, onOpenTable, onViewRecord, onSaveBlock, onMoveBlock, onRemoveBlock }) {
  const [adding, setAdding] = useState(false);
  const [editingBlock, setEditingBlock] = useState(null);
  const [removing, setRemoving] = useState(null);
  const [busy, setBusy] = useState(false);
  const blocks = database.blocks || [];
  const tables = database.tables || [];

  async function move(index, direction) {
    if (busy) return;
    const ids = blocks.map((block) => block.id);
    const target = index + direction;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    setBusy(true);
    try {
      await onMoveBlock(ids);
    } finally {
      setBusy(false);
    }
  }

  async function resize(block, width) {
    if (busy) return;
    setBusy(true);
    try {
      await onSaveBlock({ ...block, config: { ...(block.config || {}), layoutWidth: width } }, block.id);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      if (await onRemoveBlock(removing)) setRemoving(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="overview-blocks">
      <div className="view-heading">
        <h2>Overview</h2>
        {isEditing && <button type="button" className="cancel-button" disabled={!tables.length}
          title={!tables.length ? "Create a table first" : "Add a block"}
          onClick={() => setAdding(true)}>
          <Plus size={16} /> Add Block
        </button>}
      </div>
      {isEditing && !blocks.length && (
        <div className="overview-block-empty">
          {tables.length ? "Add a gallery, summary, or table to display data here." : "Create a table to add your first block."}
        </div>
      )}
      <div className="overview-block-grid">
      {blocks.map((block, index) => {
        const table = tables.find((item) => item.id === block.tableId);
        if (!table) return null;
        return (
          <section className="overview-gallery" key={block.id}
            style={{ gridColumn: "span " + getBlockWidth(block.config?.layoutWidth) }}>
            <div className="overview-gallery-heading">
              <div>
                <h3>{block.title || table.name}</h3>
                {isEditing && <button type="button" className="text-button" onClick={() => onOpenTable(table.id)}>
                  Open {table.name} <ChevronRight size={14} />
                </button>}
              </div>
              {isEditing && <div className="overview-block-actions">
                <select className="block-width-select" aria-label={"Width of " + (block.title || table.name)}
                  value={getBlockWidth(block.config?.layoutWidth)} disabled={busy}
                  onChange={(event) => resize(block, Number(event.target.value))}>
                  {blockWidths.map((width) => <option key={width.value} value={width.value}>{width.label}</option>)}
                </select>
                <button type="button" className="record-action-button" onClick={() => setEditingBlock(block)}
                  aria-label="Block settings" title="Block settings"><Settings size={14} /></button>
                <button type="button" className="record-action-button" disabled={busy || index === 0}
                  onClick={() => move(index, -1)} aria-label="Move block up">↑</button>
                <button type="button" className="record-action-button" disabled={busy || index === blocks.length - 1}
                  onClick={() => move(index, 1)} aria-label="Move block down">↓</button>
                <button type="button" className="record-action-button record-action-delete" disabled={busy}
                  onClick={() => setRemoving(block.id)}>Remove</button>
              </div>}
            </div>
            {block.type === "table" ? <TableBlock table={table} config={block.config}
              formatValue={formatCardValue} onViewRecord={(recordId) => onViewRecord(table.id, recordId)} />
              : block.type === "summary" ? <SummaryBlock table={table} config={block.config} /> : <>
              {block.config?.showTotal !== false && <p className="gallery-total">
                {block.config?.totalLabel?.trim() || "Total records"}: <strong>{(table.records || []).length}</strong>
              </p>}
              {(table.records || []).length ? (
                <RecordCards fields={table.fields || []} records={table.records || []}
                  titleFieldId={table.cardTitleFieldId} cardDisplay={block.config?.cardDisplay ?? table.cardDisplay ?? {}} readOnly showData={block.config?.showData !== false}
                  visibleFieldIds={block.config?.fieldIds} overviewTable={table}
                  onViewRecord={(record) => onViewRecord(table.id, record.id)} />
              ) : <div className="overview-block-empty">No records in this table yet.</div>}
            </>}
            <AdditionalTotals table={table} config={block.config} />
          </section>
        );
      })}
      </div>
      {adding && (
        <BlockSettingsModal tables={tables} onClose={() => setAdding(false)} onSave={onSaveBlock} />
      )}
      {editingBlock && <BlockSettingsModal tables={tables} block={editingBlock}
        onClose={() => setEditingBlock(null)} onSave={onSaveBlock} />}
      {removing !== null && (
        <DismissibleOverlay className="modal-overlay" onDismiss={busy ? undefined : () => setRemoving(null)}>
          <div className="modal" role="alertdialog" aria-modal="true" aria-labelledby="remove-block-title"
            onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h2 id="remove-block-title">Remove block?</h2>
                <p>This removes the block from the overview. The table and its records stay.</p>
              </div>
            </div>
            <div className="modal-actions">
              <button type="button" className="cancel-button" disabled={busy}
                onClick={() => setRemoving(null)} autoFocus>Cancel</button>
              <button type="button" className="delete-confirm-button" disabled={busy}
                onClick={remove}>Remove Block</button>
            </div>
          </div>
        </DismissibleOverlay>
      )}
    </section>
  );
}

function DatabasePage({ database, ownerName, onCreateTable, onOpenTable, onDatabaseSettings, onSaveBlock, onMoveBlock, onRemoveBlock, isEditing, onToggleMode, onViewRecord, readOnly = false, showOwner = true, onPin, isPinned = false, pinBusy = false }) {
  return (
    <main className="main-content">
      <div className={isEditing ? "overview overview-editing" : "overview"}>
        <div className="overview-heading">
          <div>
            <div className="table-title">
                <h1>{database.name}</h1>
                {isEditing && <button
                  type="button"
                  className="table-settings-trigger"
                  aria-label="Database Settings"
                  title="Database Settings"
                  onClick={onDatabaseSettings}
                >
                  <Settings size={18} />
                </button>}
              </div>
            <p>{database.description || "Manage the tables in this database."}</p>
            {showOwner && <p>Owner: {ownerName || "Unassigned"}</p>}
          </div>

          {readOnly && onPin ? <div className="database-mode-actions">
            <button type="button" className="cancel-button" disabled={pinBusy} onClick={onPin}>
              {pinBusy ? "Saving…" : isPinned ? "Unpin database" : "Pin database"}
            </button>
          </div> : !readOnly && <div className="database-mode-actions">
          <button type="button" className="cancel-button" onClick={onToggleMode}>
            {isEditing ? "View Mode" : "Edit Mode"}
          </button>
          {isEditing && <button className="primary-button" onClick={onCreateTable}>
            <Plus size={18} />
            Create Table
          </button>}
          </div>}
        </div>

        {isEditing && <div className="database-section">
          <h2>Tables</h2>

          {database.tables.length === 0 ? (
            <div className="empty-tables">
              <Table2 size={30} />
              <h3>No tables yet</h3>
              <p>
                Create a table to start organizing information in this database.
              </p>
              <button className="text-button" onClick={onCreateTable}>
                <Plus size={16} />
                Create your first table
              </button>
            </div>
          ) : (
            <div className="database-list">
              {database.tables.map((table) => (
                <button
                  className="database-row"
                  key={table.id}
                  onClick={() => onOpenTable(table.id)}
                >
                  <Table2 size={21} className="database-icon" />

                  <div className="database-info">
                    <h3>{table.name}</h3>
                    <p>Table</p>
                  </div>

                  <span className="table-count">
                      {(table.records || []).length} {(table.records || []).length === 1 ? "record" : "records"}
                    </span>
                  <ChevronRight size={18} className="open-database" />
                </button>
              ))}
            </div>
          )}
        </div>}

        <OverviewBlocks database={database} isEditing={isEditing} onOpenTable={onOpenTable} onViewRecord={onViewRecord}
            onSaveBlock={onSaveBlock} onMoveBlock={onMoveBlock} onRemoveBlock={onRemoveBlock} />

      </div>
    </main>
  );
}

function formatCardValue(field, value) {
  if (field.type === "Number" && value !== "" && Number.isFinite(Number(value))) {
    return new Intl.NumberFormat(undefined, { maximumFractionDigits: 20 }).format(Number(value));
  }
  if (field.type === "Date" && /^\d{4}-\d{2}-\d{2}$/.test(String(value))) {
    const date = new Date(value + "T00:00:00");
    if (!Number.isNaN(date.getTime())) {
      return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date);
    }
  }
  return String(value);
}

function statusTone(value) {
  const text = String(value).trim().toLowerCase();
  if (["healthy", "active", "complete", "completed", "approved", "ready"].includes(text)) return "positive";
  if (["pending", "needs review", "warning", "in progress", "needs attention"].includes(text)) return "warning";
  if (["inactive", "failed", "overdue", "critical", "unhealthy"].includes(text)) return "negative";
  return "neutral";
}

function CardDisplaySettings({ fields, value = {}, onChange }) {
  const images = fields.filter((field) => field.type === "Image");
  const update = (key, next) => onChange({ ...value, [key]: next });
  return <fieldset className="block-field-list card-display-settings">
    <legend>Card appearance</legend>
    <label><input type="checkbox" checked={value.showTitle !== false}
      onChange={(event) => update("showTitle", event.target.checked)} /> Show card title</label>
    <label>Cover image
      <select value={value.imageFieldId ?? "auto"} onChange={(event) => update("imageFieldId",
        event.target.value === "auto" ? null : event.target.value === "none" ? "none" : Number(event.target.value))}>
        <option value="auto">Automatic (first image field)</option>
        <option value="none">No cover image</option>
        {images.map((field) => <option key={field.id} value={field.id}>{field.name}</option>)}
      </select>
    </label>
    {value.imageFieldId !== "none" && <>
      <label>Photo fit
        <select value={value.imageFit || "cover"} onChange={(event) => update("imageFit", event.target.value)}>
          <option value="cover">Fill frame (may crop)</option>
          <option value="contain">Show entire photo</option>
        </select>
      </label>
      <label>Photo height
        <select value={value.imageHeight || 200} onChange={(event) => update("imageHeight", Number(event.target.value))}>
          <option value={140}>Small</option><option value={200}>Medium</option><option value={300}>Large</option>
        </select>
      </label>
    </>}
  </fieldset>;
}

function RecordCards({ fields, records, titleFieldId, cardDisplay = {}, selectedId, onSelectRecord, onOpenRecord, readOnly = false, onViewRecord, showData = true, visibleFieldIds, overviewTable }) {
  const titleField = fields.find((field) => field.id === titleFieldId && field.type === "Text")
    || fields.find((field) => field.type === "Text");

  return (
    <div className="record-cards">
      {records.map((record) => {
        const values = record.values || {};
        const visibleFields = overviewTable ? visibleRecordFields(fields, record, overviewTable) : fields;
        const imageField = cardDisplay.imageFieldId === "none" ? null : visibleFields.find((field) =>
          field.type === "Image" && (cardDisplay.imageFieldId == null || field.id === cardDisplay.imageFieldId));
        const title = cardDisplay.showTitle !== false && titleField && visibleFields.includes(titleField)
          ? values[titleField.id] : null;
        const imageUrl = imageField && values[imageField.id];
        const extraFields = visibleFields.filter((field) => {
          const value = values[field.id];
          return showData && (!Array.isArray(visibleFieldIds) || visibleFieldIds.includes(field.id))
            && field.id !== titleField?.id && field.id !== imageField?.id &&
            value !== null && value !== undefined && String(value).trim() !== "";
        });
        const image = imageUrl && <img className="record-card-image" src={imageUrl} alt={imageField.name}
          style={{ height: [140, 200, 300].includes(cardDisplay.imageHeight) ? cardDisplay.imageHeight : 200,
            objectFit: cardDisplay.imageFit === "contain" ? "contain" : "cover" }} />;
        return (
          <article className={selectedId === record.id ? "record-card record-card-selected" : "record-card"} key={record.id}>
            {!readOnly && (
            <button
              type="button"
              className="record-card-select"
              aria-label={"Select " + (title || "record")}
              aria-pressed={selectedId === record.id}
              onClick={() => onSelectRecord(record)}
              onDoubleClick={() => onOpenRecord(record)}
            >
              <span className="record-card-selection-mark" aria-hidden="true"><Check size={14} /></span>
            </button>
            )}
            {image && (onViewRecord && !title ? <button type="button" className="record-card-image-button"
              aria-label={"View record: " + imageField.name} onClick={() => onViewRecord(record)}>{image}</button> : image)}
            {(title || extraFields.length > 0 || (!image && onViewRecord)) && <div className="record-card-content">
              {title && <h3>{onViewRecord ? (
                <button type="button" className="record-detail-link" onClick={() => onViewRecord(record)}
                  aria-label={"View " + title}>{title}</button>
              ) : title}</h3>}
              {!title && !image && onViewRecord && <button type="button" className="record-detail-link" onClick={() => onViewRecord(record)}>View record</button>}
              {extraFields.map((field) => {
                const value = values[field.id];
                const isLink = typeof value === "string" && /^https?:\/\//i.test(value);
                const isStatus = field.type === "Text" && /status|health/i.test(field.name);
                return (
                  <div className="record-card-field" key={field.id}>
                    <span className="record-card-label">{field.name}</span>
                    {field.type === "File" ? <FileFieldValue value={value} /> : field.type === "Link" || field.type === "Record Link" ? <LinkedValue field={field} value={value} /> : field.type === "Image" ? (
                      <img className="record-card-extra-image" src={value} alt={field.name} />
                    ) : isLink ? (
                      <a href={value} target="_blank" rel="noopener noreferrer">{value}</a>
                    ) : isStatus ? (
                      <span className={"record-status record-status-" + statusTone(value)}>{value}</span>
                    ) : (
                      <span className={field.type === "Text" ? "multiline-value" : undefined}>{formatCardValue(field, value)}</span>
                    )}
                  </div>
                );
              })}
            </div>}
          </article>
        );
      })}
    </div>
  );
}

function DetailFieldsModal({ table, record, onClose, onSave }) {
  const fields = table.fields || [];
  const [scope, setScope] = useState("record");
  const [selected, setSelected] = useState(() => {
    const ids = record.detailFieldIds ?? table.detailFieldIds ?? fields.map((field) => field.id);
    return ids.filter((id) => fields.some((field) => field.id === id));
  });
  const [busy, setBusy] = useState(false);
  async function save(event) {
    event.preventDefault();
    setBusy(true);
    try {
      if (await onSave(selected, scope)) onClose();
    } finally {
      setBusy(false);
    }
  }
  return <DismissibleOverlay className="modal-overlay" onDismiss={busy ? undefined : onClose}>
    <div className="modal block-settings-modal" role="dialog" aria-modal="true" aria-labelledby="detail-fields-title"
      onClick={(event) => event.stopPropagation()}>
      <div className="modal-header"><div>
        <h2 id="detail-fields-title">Record Overview Settings</h2>
        <p>Choose which record overviews this change applies to.</p>
      </div></div>
      <form onSubmit={save}>
        <label htmlFor="visibility-scope">Apply visibility to</label>
        <select id="visibility-scope" value={scope} onChange={(event) => setScope(event.target.value)}>
          <option value="record">This record only</option>
          <option value="all">All records in this table</option>
        </select>
        {scope === "all" && <p>This replaces individual visibility choices for every record in this table.</p>}
        <fieldset className="block-field-list">
          <legend>Visible fields</legend>
          {fields.map((field) => <label key={field.id}>
            <input type="checkbox" checked={selected.includes(field.id)} onChange={() => setSelected((current) =>
              current.includes(field.id) ? current.filter((id) => id !== field.id) : [...current, field.id])} />
            {field.name}
          </label>)}
          {!fields.length && <p>No fields available.</p>}
        </fieldset>
        <div className="modal-actions">
          <button type="button" className="cancel-button" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" className="primary-button" disabled={busy}>Save Visibility</button>
        </div>
      </form>
    </div>
  </DismissibleOverlay>;
}

function RecordDetailPage({ table, record, isEditing, onBack, onEdit, onSettings }) {
  const fields = table.fields || [];
  const values = record.values || {};
  const fieldIds = record.detailFieldIds ?? table.detailFieldIds;
  const visible = Array.isArray(fieldIds) ? fields.filter((field) => fieldIds.includes(field.id)) : fields;
  const titleField = fields.find((field) => field.id === table.cardTitleFieldId && field.type === "Text")
    || fields.find((field) => field.type === "Text");
  const title = (titleField && visible.includes(titleField) && values[titleField.id]) || "Record details";
  const imageField = visible.find((field) => field.type === "Image" && values[field.id]);
  const details = visible.filter((field) => {
    const value = values[field.id];
    return field.id !== titleField?.id && field.id !== imageField?.id &&
      value !== null && value !== undefined && String(value).trim() !== "";
  });

  return (
    <main className="main-content">
      <div className="overview record-detail">
        <button type="button" className="cancel-button detail-back" onClick={onBack}>
          Back to Overview
        </button>
        {imageField && <img className="detail-hero" src={values[imageField.id]} alt={String(title)} />}
        <div className="detail-heading">
          <div><p className="detail-source">{table.name}</p><h1>{title}</h1></div>
          {isEditing && <div className="database-mode-actions">
            <button type="button" className="cancel-button" onClick={onSettings}><Settings size={16} /> Overview Settings</button>
            <button type="button" className="primary-button" onClick={onEdit}><Pencil size={16} /> Edit Record</button>
          </div>}
        </div>
        <section className="detail-fields">
          <h2>Details</h2>
          {details.length ? <dl>
            {details.map((field) => {
              const value = values[field.id];
              const isLink = typeof value === "string" && /^https?:\/\//i.test(value);
              const isStatus = field.type === "Text" && /status|health/i.test(field.name);
              return <div className="detail-field" key={field.id}>
                <dt>{field.name}</dt>
                <dd className={field.type === "Text" ? "multiline-value" : undefined}>{field.type === "File" ? <FileFieldValue value={value} /> : field.type === "Link" || field.type === "Record Link" ? <LinkedValue field={field} value={value} /> : field.type === "Image" ? <img src={value} alt={field.name} />
                  : isLink ? <a href={value} target="_blank" rel="noopener noreferrer">{value}</a>
                  : isStatus ? <span className={"record-status record-status-" + statusTone(value)}>{value}</span>
                  : formatCardValue(field, value)}</dd>
              </div>;
            })}
          </dl> : <p className="detail-source">No additional details yet.</p>}
        </section>
      </div>
    </main>
  );
}

function ExpandableTableText({ value, expanded, onToggle }) {
  const text = value || "—";
  const preview = useRef(null);
  const [canExpand, setCanExpand] = useState(false);

  useLayoutEffect(() => {
    const element = preview.current;
    if (!element) return undefined;
    const measure = () => {
      const wasExpanded = element.classList.contains("table-text-preview-expanded");
      if (wasExpanded) element.classList.remove("table-text-preview-expanded");
      const overflowing = element.scrollHeight > element.clientHeight + 1;
      if (wasExpanded) element.classList.add("table-text-preview-expanded");
      setCanExpand((current) => current === overflowing ? current : overflowing);
    };
    measure();
  }, [text]);

  return <div className="table-text-cell">
    <span ref={preview} className={expanded ? "table-text-preview table-text-preview-expanded" : "table-text-preview"}
      title={text}>{text}</span>
    {canExpand && <button type="button" className="table-text-toggle" aria-expanded={expanded} onClick={onToggle}>
      {expanded ? "Show less" : "Show more"}
    </button>}
  </div>;
}

function TablePage({
  database,
  table,
  onAddField,
  onAddRecord,
  onEditRecord,
  onDeleteRecord,
  onTableSettings,
  onSaveViews
}) {
  const fields = table.fields || [];
  const allRecords = table.records || [];
  const [rawConfig, setRawConfig] = useState(defaultTableView);
  const [selectedViewId, setSelectedViewId] = useState("");
  const config = normalizeTableView(rawConfig, fields);
  const setConfig = next => setRawConfig(current =>
    typeof next === "function" ? next(normalizeTableView(current, fields)) : next);
  const view = config.layout;
  const setView = layout => setConfig(current => ({ ...current, layout }));
  const visibleFields = config.fieldIds === null ? fields : fields.filter(f => config.fieldIds.includes(f.id));
  const records = applyTableView(table, config, database);
  const savedViews = table.savedViews || [];

  function selectView(id) {
    const saved = savedViews.find(item => item.id === id);
    setSelectedViewId(saved?.id || "");
    setRawConfig(saved ? normalizeTableView(saved.config, fields) : defaultTableView());
  }
  async function saveView(item, asNew) {
    const next = asNew ? [...savedViews, item] : savedViews.map(v => v.id === item.id ? item : v);
    const saved = await onSaveViews(table.id, next);
    if (saved) setSelectedViewId(item.id);
    return saved;
  }
  async function deleteView(id) {
    if (await onSaveViews(table.id, savedViews.filter(v => v.id !== id))) selectView("");
  }
  const [selection, setSelection] = useState(null);
  const [expandedTextCell, setExpandedTextCell] = useState(null);
  const selectedRecord = selection?.tableId === table.id
    ? records.find((record) => record.id === selection.recordId)
    : null;

  function selectRecord(record) {
    setSelection((current) =>
      current?.tableId === table.id && current.recordId === record.id
        ? null
        : { tableId: table.id, recordId: record.id }
    );
  }

  return (
    <main className="main-content">
      <div className="overview">
        <div className="overview-heading">
          <div>
            <div className="table-title">
              <h1>{table.name}</h1>
              <button
                type="button"
                className="table-settings-trigger"
                onClick={onTableSettings}
                aria-label="Table Settings"
                title="Table Settings"
              >
                <Settings size={18} />
              </button>
            </div>
            <p>Table in {database.name}</p>
          </div>

          <div className="header-actions">
            <button className="cancel-button" onClick={onAddField}>
              <Plus size={16} /> Add Field
            </button>

            <button
              className="primary-button"
              onClick={onAddRecord}
              disabled={fields.length === 0}
            >
              <Plus size={16} /> Add Record
            </button>
          </div>
        </div>

        <div className="database-section">
          <div className="view-heading">
            <h2>Records <small className="table-view-count">{records.length} of {allRecords.length}</small></h2>

            <div className="view-controls">
              {view === "cards" && (
                <button
                  type="button"
                  className="table-settings-trigger"
                  aria-label="Edit selected record"
                  title="Edit selected record"
                  disabled={!selectedRecord}
                  onClick={() => onEditRecord(selectedRecord)}
                >
                  <Pencil size={17} />
                </button>
              )}
              <div className="view-switch">
              <button
                className={view === "cards" ? "view-active" : ""}
                onClick={() => setView("cards")}
              >
                Cards
              </button>

              <button
                className={view === "table" ? "view-active" : ""}
                onClick={() => setView("table")}
              >
                Table
              </button>
              </div>
            </div>
          </div>

          <TableViewControls fields={fields} config={config} setConfig={setConfig} views={savedViews}
            selectedId={selectedViewId} onSelect={selectView} onSave={saveView} onDelete={deleteView} />

          {fields.length > 0 && view === "table" && (
            <div className="records-table-scroll">
              <table className="records-table">
                <colgroup>
                  {visibleFields.map((field) => <col key={field.id} className={
                    field.type === "Text" ? "records-column-text" : field.type === "Image" ? "records-column-image"
                      : field.type === "Link" || field.type === "Record Link" ? "records-column-link"
                        : field.type === "File" ? "records-column-file" : "records-column-default"
                  } />)}
                  <col className="records-column-actions" />
                </colgroup>
                <thead>
                  <tr>
                    {visibleFields.map((field) => (
                      <th key={field.id}>
                        {field.name}
                        <small>{field.type}</small>
                      </th>
                    ))}
                    <th className="record-actions-column" aria-label="Record actions" />
                  </tr>
                </thead>

                <tbody>
                  {records.map((record) => (
                    <tr key={record.id}>
                      {visibleFields.map((field) => (
                        <td key={field.id}>
                          {field.type === "File" ? <FileFieldValue value={record.values?.[field.id]} /> : field.type === "Link" || field.type === "Record Link" ? <LinkedValue field={field} value={record.values?.[field.id]} /> : field.type === "Image" && record.values?.[field.id] ? (
                              <img
                                className="table-image-thumbnail"
                                src={record.values[field.id]}
                                alt={field.name}
                                loading="lazy"
                              />
                            ) : field.type === "Text" ? (
                              <ExpandableTableText value={record.values?.[field.id]}
                                expanded={expandedTextCell === `${record.id}:${field.id}`}
                                onToggle={() => setExpandedTextCell((current) =>
                                  current === `${record.id}:${field.id}` ? null : `${record.id}:${field.id}`)} />
                            ) : (
                              record.values?.[field.id] || "—"
                            )}
                        </td>
                      ))}
                    <td className="record-actions-column">
                      <div className="record-actions">
                        <button
                          type="button"
                          className="record-action-button"
                          onClick={() => onEditRecord(record)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="record-action-button record-action-delete"
                          onClick={() => onDeleteRecord(record)}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {view === "cards" && records.length > 0 && (
            <RecordCards
                titleFieldId={table.cardTitleFieldId} cardDisplay={table.cardDisplay ?? {}}
              fields={visibleFields}
              records={records}
              selectedId={selectedRecord?.id}
              onSelectRecord={selectRecord}
              onOpenRecord={(record) => {
                setSelection({ tableId: table.id, recordId: record.id });
                onEditRecord(record);
              }}
            />
          )}

          {records.length === 0 && allRecords.length > 0 && (
            <div className="empty-tables"><h3>No matching records</h3><p>Try changing the search or filters.</p></div>
          )}
          {allRecords.length === 0 && (
            <div className="empty-tables">
              <Table2 size={30} />
              <h3>No records yet</h3>
              <p>
                {fields.length === 0
                  ? "Add a field to get started."
                  : "Click Add Record to enter your first record."}
              </p>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

function ImportModal({ kind, onClose, onImport }) {
  const [file, setFile] = useState(null);
  const [folderImport, setFolderImport] = useState(null);
  const [selectedTables, setSelectedTables] = useState([]);
  const [databaseSource, setDatabaseSource] = useState("zip");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const isDatabase = kind === "database";
  const folderMode = !isDatabase || databaseSource === "folder";
  const folderInput = useRef(null);
  const hasDirectoryPicker = typeof window.showDirectoryPicker === "function";
  useEffect(() => {
    if (folderMode) {
      folderInput.current?.setAttribute("webkitdirectory", "");
      folderInput.current?.setAttribute("directory", "");
    } else {
      folderInput.current?.removeAttribute("webkitdirectory");
      folderInput.current?.removeAttribute("directory");
    }
  }, [folderMode]);
  async function processFolderFiles(files) {
    setFolderImport(null); setSelectedTables([]); setError("");
    setBusy(true); setStatus("Reading selected folder…");
    try {
      const imported = isDatabase ? await readDatabaseFolderImport(files) : await readTableFolderImport(files);
      setFolderImport(imported);
      setSelectedTables(isDatabase ? [] : imported.tables.map((table) => table.path));
    } catch (failure) {
      if (failure.name !== "AbortError") setError(failure.message || "Could not read the selected folder.");
    } finally {
      setBusy(false); setStatus("");
    }
  }
  async function selectFolder() {
    if (typeof window.showDirectoryPicker === "function") {
      try {
        const directory = await window.showDirectoryPicker({ mode: "read" });
        await processFolderFiles(await readDirectoryFiles(directory));
      } catch (failure) {
        if (failure.name !== "AbortError") setError(failure.message || "Could not read the selected folder.");
      }
    } else {
      folderInput.current?.click();
    }
  }
  function selectFolderFiles(event) {
    const files = [...(event.target.files || [])];
    event.target.value = "";
    if (files.length) processFolderFiles(files);
  }
  async function submit(event) {
    event.preventDefault();
    if (busy || (isDatabase ? (databaseSource === "zip" ? !file : !folderImport) : !folderImport || !selectedTables.length)) return;
    setBusy(true); setError(""); setStatus("Reading import…");
    try {
      const payload = isDatabase
        ? databaseSource === "zip" ? { format: "zip", file } : { format: "folder", archive: folderImport }
        : { files: folderImport.files, tables: folderImport.tables.filter((table) => selectedTables.includes(table.path)) };
      await onImport(payload, setStatus); onClose();
    }
    catch (failure) { setError(failure.message || "The import failed. Please check the file and try again."); }
    finally { setBusy(false); setStatus(""); }
  }
  const canSubmit = isDatabase
    ? (databaseSource === "zip" ? !!file : !!folderImport)
    : !!folderImport && selectedTables.length > 0;
  return <DismissibleOverlay className="modal-overlay" onDismiss={busy ? undefined : onClose}>
    <div className="modal" role="dialog" aria-modal="true" onClick={(event) => event.stopPropagation()}>
      <div className="modal-header"><div><h2>Import {isDatabase ? "Database" : "Table"}</h2>
        <p>{isDatabase ? "Choose a backup ZIP or an extracted database folder. Imports require the expected Tables structure." : "Choose the exported Tables folder to preview its tables and bundled photos and files."}</p></div>
        <button className="icon-button" type="button" onClick={onClose} disabled={busy}><X size={18} /></button></div>
      <form onSubmit={submit}>
        {isDatabase && <div className="import-source-switch" role="group" aria-label="Database import source">
          <button type="button" className={databaseSource === "zip" ? "view-active" : ""} disabled={busy}
            onClick={() => { setDatabaseSource("zip"); setFile(null); setFolderImport(null); setError(""); }}>ZIP archive</button>
          <button type="button" className={databaseSource === "folder" ? "view-active" : ""} disabled={busy}
            onClick={() => { setDatabaseSource("folder"); setFile(null); setFolderImport(null); setError(""); }}>Folder</button>
        </div>}
        {isDatabase && databaseSource === "zip" ? <>
          <label htmlFor="import-file">Database backup (.zip)</label>
          <input id="import-file" type="file" accept=".zip,application/zip" disabled={busy}
            onChange={(event) => setFile(event.target.files?.[0] || null)} required />
        </> : <>
          <label>{isDatabase ? "Database folder" : "Tables folder"}</label>
          {hasDirectoryPicker && <button type="button" className="cancel-button" onClick={selectFolder} disabled={busy}>
            {folderImport ? "Choose a different folder" : "Choose folder…"}
          </button>}
          {!hasDirectoryPicker && <button type="button" className="cancel-button" onClick={selectFolder} disabled={busy}>
            {folderImport ? "Choose a different folder" : "Choose folder…"}
          </button>}
          <input ref={folderInput} className="import-folder-input" type="file" multiple
            onChange={selectFolderFiles} aria-label="Select folder contents" />
        </>}
        {isDatabase && databaseSource === "folder" && folderImport && <p role="status">Validated {folderImport.tables.length} table(s) in “{folderImport.name}”.</p>}
        {!isDatabase && folderImport && <fieldset disabled={busy} className="import-table-selection">
          <legend>Select tables to import</legend>
          {folderImport.tables.map((table) => <label key={table.path} className="settings-checkbox">
            <input type="checkbox" checked={selectedTables.includes(table.path)}
              onChange={() => setSelectedTables((current) => current.includes(table.path)
                ? current.filter((path) => path !== table.path) : [...current, table.path])} />
            <span><strong>{table.name}</strong><small>{table.fields.length} fields · {table.rows.length} records</small></span>
          </label>)}
        </fieldset>}
        {status && <p role="status">{status}</p>}{error && <p role="alert" className="image-picker-error">{error}</p>}
        <div className="modal-actions"><button type="button" className="cancel-button" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" className="primary-button" disabled={busy || !canSubmit}>{busy ? "Importing…" : "Import"}</button></div>
      </form>
    </div>
  </DismissibleOverlay>;
}

function CreateDatabaseModal({ onClose, onCreate }) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  function handleSubmit(event) {
    event.preventDefault();

    if (!name.trim()) return;

    onCreate({
      id: Date.now(),
      name: name.trim(),
      description: description.trim(),
      tables: []
    });
  }

  return (
    <DismissibleOverlay className="modal-overlay" onDismiss={onClose}>
      <div className="modal" onClick={(event) => event.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2>Create Database</h2>
            <p>Give your new database a name and description.</p>
          </div>

          <button className="icon-button" onClick={onClose} type="button">
            <X size={19} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <label htmlFor="database-name">Database Name</label>
          <input
            id="database-name"
            type="text"
            placeholder="e.g. Personal Projects"
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoFocus
            required
          />

          <label htmlFor="database-description">
            Description <span>(Optional)</span>
          </label>
          <textarea
            id="database-description"
            placeholder="What will this database contain?"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            rows={3}
          />

          <div className="modal-actions">
            <button className="cancel-button" type="button" onClick={onClose}>
              Cancel
            </button>
            <button className="primary-button" type="submit">
              Create Database
            </button>
          </div>
        </form>
      </div>
    </DismissibleOverlay>
  );
}

function CreateTableModal({ onClose, onCreate }) {
  const [name, setName] = useState("");

  function handleSubmit(event) {
    event.preventDefault();
    if (!name.trim()) return;

    onCreate({
      id: Date.now(),
      name: name.trim(),
      fields: []
    });
  }

  return (
    <DismissibleOverlay className="modal-overlay" onDismiss={onClose}>
      <div className="modal" onClick={(event) => event.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2>Create Table</h2>
            <p>Choose a name for your new table.</p>
          </div>
          <button className="icon-button" onClick={onClose}>
            <X size={19} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <label htmlFor="table-name">Table Name</label>
          <input
            id="table-name"
            placeholder="e.g. Customers"
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoFocus
            required
          />

          <div className="modal-actions">
            <button type="button" className="cancel-button" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="primary-button">
              Create Table
            </button>
          </div>
        </form>
      </div>
    </DismissibleOverlay>
  );
}

function CreateFieldModal({ onClose, onCreate }) {
  const [name, setName] = useState("");
  const [type, setType] = useState("Text");

  function handleSubmit(event) {
    event.preventDefault();
    if (!name.trim()) return;

    onCreate({
      id: Date.now(),
      name: name.trim(),
      type
    });
  }

  return (
    <DismissibleOverlay className="modal-overlay" onDismiss={onClose}>
      <div className="modal" onClick={(event) => event.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2>Add Field</h2>
            <p>Define a new column for this table.</p>
          </div>
          <button className="icon-button" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <label htmlFor="field-name">Field Name</label>
          <input
            id="field-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="e.g. Description"
            autoFocus
            required
          />

          <label htmlFor="field-type">Field Type</label>
          <select
            id="field-type"
            value={type}
            onChange={(event) => setType(event.target.value)}
          >
            <option value="Text">Text</option>
            <option value="Number">Number</option>
            <option value="Date">Date</option>
            <option value="Image">Image</option>
            <option value="File">File</option>
            <option value="Link">Link</option>
            <option value="Record Link">Record Link</option>
          </select>

          <div className="modal-actions">
            <button type="button" className="cancel-button" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="primary-button">
              <Plus size={16} /> Add Field
            </button>
          </div>
        </form>
      </div>
    </DismissibleOverlay>
  );
}

function ImageFilePicker({ field, value, selectedFile, onSelect, onRemove }) {
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState("");
  useEffect(() => {
    if (!selectedFile) { setPreview(""); return; }
    const url = URL.createObjectURL(selectedFile);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedFile]);

  function choose(file) {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif", "image/bmp"].includes(file.type)) {
      setError("Choose a JPG, PNG, WebP, GIF, AVIF, or BMP image."); return;
    }
    if (!file.size || file.size > 20 * 1024 * 1024) {
      setError("Choose a non-empty image up to 20 MB."); return;
    }
    setError("");
    onSelect(file);
  }
  return <div className="image-picker">
    <label className="image-picker-label" htmlFor={"image-file-" + field.id}>{field.name}</label>
    <div className={dragging ? "image-dropzone image-dropzone-active" : "image-dropzone"}
      onDragOver={event => { event.preventDefault(); setDragging(true); }}
      onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false); }}
      onDrop={event => { event.preventDefault(); setDragging(false); choose(event.dataTransfer.files[0]); }}>
      <label className="image-browse" htmlFor={"image-file-" + field.id}>
        <input id={"image-file-" + field.id} className="image-file-input" type="file" accept="image/*"
          onChange={event => { choose(event.target.files[0]); event.target.value = ""; }} />
        <ImagePlus size={22} /><span>Browse files</span><small>or drag and drop an image here</small>
      </label>
    </div>
    {error && <p className="image-picker-error" role="alert">{error}</p>}
    {(selectedFile || value) && <div className="image-picker-preview">
      {(selectedFile ? preview : value) && <img src={selectedFile ? preview : value} alt={field.name + " preview"} />}
      <span>{selectedFile?.name || "Current image"}</span>
      <button type="button" className="record-action-button record-action-delete" onClick={onRemove}>Remove</button>
    </div>}
  </div>;
}

async function uploadSelectedFile(auth, tableId, field, file) {
  const image = field.type === "Image";
  const response = await apiFetch(auth, image ? "/api/uploads" : "/api/databases/tables/" + tableId + "/files", {
    method: "POST",
    headers: image ? { "Content-Type": file.type } : {
      "Content-Type": "application/octet-stream", "X-File-Name": encodeURIComponent(file.name)
    },
    body: file
  });
  if (!response.ok) throw new Error("Upload failed");
  const saved = await response.json();
  return image ? { value: saved.url, cleanup: "/api/uploads", body: { url: saved.url } } : {
    value: "roddy-stored-file:" + JSON.stringify(saved),
    cleanup: "/api/databases/tables/" + tableId + "/files/" + saved.id
  };
}

async function discardNewUpload(auth, upload) {
  try {
    await apiFetch(auth, upload.cleanup, { method: "DELETE", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(upload.body || {}) });
  } catch { /* The server may be unavailable. */ }
}

function GrowingTextField({ field, value, onChange }) {
  const input = useRef(null);
  useLayoutEffect(() => {
    const resize = () => {
      const element = input.current;
      if (!element) return;
      element.style.height = "auto";
      element.style.height = (element.scrollHeight + 2) + "px";
    };
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [value]);
  return <textarea ref={input} id={"record-" + field.id} className="record-text-input" rows={3}
    placeholder={"Enter " + field.name} value={value} onChange={event => onChange(event.target.value)} />;
}

function CreateRecordModal({ auth, tableId, fields, record, onClose, onCreate }) {
  const [selectedFiles, setSelectedFiles] = useState({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [values, setValues] = useState(record?.values || {});
  function selectFile(id, file) {
    setSelectedFiles(current => ({ ...current, [id]: file }));
    setSaveError("");
  }
  function removeFile(id) {
    setSelectedFiles(current => { const next = { ...current }; delete next[id]; return next; });
    setFieldValue(id, "");
  }
  function setFieldValue(id, value) {
    setValues(current => ({ ...current, [id]: value }));
  }
  async function handleSubmit(event) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setSaveError("");
    const uploads = [];
    const finalValues = { ...values };
    try {
      for (const field of fields) {
        const file = selectedFiles[field.id];
        if (!file) continue;
        const upload = await uploadSelectedFile(auth, tableId, field, file);
        uploads.push(upload);
        finalValues[field.id] = upload.value;
      }
      const saved = await onCreate({ id: record?.id ?? Date.now(), values: finalValues });
      if (!saved) throw new Error("Record not saved");
    } catch {
      await Promise.all(uploads.map(upload => discardNewUpload(auth, upload)));
      setSaveError("The record could not be saved. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <DismissibleOverlay
      className="modal-overlay"


      onDismiss={saving ? undefined : onClose}
    >
      <div className="modal record-editor-modal" onClick={(event) => event.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2>{record ? "Edit Record" : "Add Record"}</h2>
            <p>Enter data for this record.</p>
          </div>

          <button
            type="button"
            className="icon-button"
            onClick={onClose} disabled={saving}
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <fieldset disabled={saving} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
            {fields.map((field) => field.type === "File" ? (
              <FileFieldPicker key={field.id} auth={auth} tableId={tableId} field={field} value={values[field.id] || ""}
                selectedFile={selectedFiles[field.id]} onSelect={file => selectFile(field.id, file)}
                onRemove={() => removeFile(field.id)} />
            ) : field.type === "Record Link" ? (
              <RecordLinkPicker key={field.id} field={field} value={values[field.id] || ""}
                onChange={(value) => setFieldValue(field.id, value)} />
            ) : field.type === "Image" ? (
              <ImageFilePicker
                key={field.id}
                field={field}
                value={values[field.id] || ""}
                selectedFile={selectedFiles[field.id]}
                onSelect={file => selectFile(field.id, file)}
                onRemove={() => removeFile(field.id)}
              />
            ) : (
              <div key={field.id}>
                <label htmlFor={"record-" + field.id}>{field.name}</label>
                {field.type === "Text" ? <GrowingTextField field={field} value={values[field.id] ?? ""}
                  onChange={value => setFieldValue(field.id, value)} /> : <input
                  id={"record-" + field.id}
                  type={field.type === "Number" ? "number" : field.type === "Date" ? "date" : field.type === "Link" ? "url" : "text"}
                  pattern={field.type === "Link" ? "https?://.+" : undefined}
                  placeholder={field.type === "Link" ? "https://example.com" : "Enter " + field.name}
                  value={values[field.id] ?? ""}
                  onChange={(event) => setFieldValue(field.id, event.target.value)}
                />}
              </div>
            ))}
          </fieldset>

          {saveError && <p role="alert">{saveError}</p>}
          <div className="modal-actions">
            <button type="button" className="cancel-button" onClick={onClose} disabled={saving}>Cancel</button>
            <button type="submit" className="primary-button" disabled={saving}>
              <Plus size={16} />
              {saving ? "Saving..." : record ? "Edit Record" : "Add Record"}
            </button>
          </div>
        </form>
      </div>
    </DismissibleOverlay>
  );
}

function DeleteRecordModal({ onClose, onConfirm }) {
  return (
    <DismissibleOverlay className="modal-overlay" onDismiss={onClose}>
      <div
        className="modal"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="delete-record-title"
        aria-describedby="delete-record-description"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === "Escape") onClose();
        }}
      >
        <div className="modal-header">
          <div>
            <h2 id="delete-record-title">Delete record?</h2>
            <p id="delete-record-description">This will permanently remove this record.</p>
          </div>
        </div>
        <div className="modal-actions">
          <button type="button" className="cancel-button" onClick={onClose} autoFocus>
            Cancel
          </button>
          <button type="button" className="delete-confirm-button" onClick={onConfirm}>
            Delete Record
          </button>
        </div>
      </div>
    </DismissibleOverlay>
  );
}

function OverviewSettingsModal({ onClose, onImportDatabase }) {
  return <DismissibleOverlay className="modal-overlay" onDismiss={onClose}>
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="overview-settings-title"
      onClick={(event) => event.stopPropagation()}>
      <div className="modal-header"><div><h2 id="overview-settings-title">Overview Settings</h2>
        <p>Manage databases in your workspace.</p></div>
        <button type="button" className="icon-button" aria-label="Close settings" onClick={onClose}><X size={18} /></button>
      </div>
      <section className="settings-export">
        <h3>Import Database</h3>
        <p>Import a RoddyDB backup ZIP with its tables, records, and attachments.</p>
        <button type="button" className="cancel-button" onClick={onImportDatabase}>Import Database</button>
      </section>
      <div className="modal-actions"><button type="button" className="cancel-button" onClick={onClose}>Close</button></div>
    </div>
  </DismissibleOverlay>;
}

function DatabaseSettingsModal({ database, onClose, onSave, onDelete, onImportTable }) {
  const [name, setName] = useState(database.name);
  const [description, setDescription] = useState(database.description || "");
  const [confirming, setConfirming] = useState(false);
  const [typedName, setTypedName] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [exportStatus, setExportStatus] = useState("");
  const [exportError, setExportError] = useState("");
  const [isPublic, setIsPublic] = useState(database.publicEnabled ?? false);
  const [publicId, setPublicId] = useState(database.publicId ?? "");
  const publicUrl = publicId
    ? `${window.location.origin}/public/databases/${publicId}`
    : "";

  async function exportDatabase() {
    setBusy(true);
    setExportError("");
    setExportStatus("Preparing backup…");
    try {
      await downloadDatabaseArchive(database, setExportStatus);
      setExportStatus("Backup downloaded.");
    } catch (error) {
      setExportStatus("");
      setExportError(error.message || "The backup could not be downloaded.");
    } finally {
      setBusy(false);
    }
  }
  const tableCount = (database.tables || []).length;
  const recordCount = (database.tables || []).reduce(
    (count, table) => count + (table.records || []).length, 0
  );
  const hasTables = tableCount > 0;
  const canDelete = !hasTables || (typedName === database.name && acknowledged);

  async function save(event) {
    event.preventDefault();
    if (!name.trim() || busy) return;
    setBusy(true);
    try {
      const publicChanged = isPublic !== (database.publicEnabled ?? false);
      const saved = await onSave(name.trim(), description.trim(), isPublic);
      if (!saved) return;
      if (publicChanged && isPublic) {
        setPublicId(saved.publicId || "");
        return;
      }
      onClose();
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!canDelete || busy) return;
    setBusy(true);
    try {
      await onDelete({ confirm: true, confirmName: typedName, acknowledgeDataLoss: acknowledged });
    } finally {
      setBusy(false);
    }
  }

  return (
    <DismissibleOverlay className="modal-overlay" onDismiss={busy ? undefined : onClose}>
      <div
        className="modal table-settings-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="database-settings-title"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === "Escape" && !busy) confirming ? setConfirming(false) : onClose();
        }}
      >
        {confirming ? (
          <>
            <div className="modal-header">
              <div>
                <h2 id="database-settings-title">Delete database?</h2>
                <p>
                  {hasTables
                    ? "This permanently deletes the database, its " + tableCount +
                      " tables, their fields, and " + recordCount + " records."
                    : "This permanently deletes the database."}
                </p>
              </div>
            </div>
            {hasTables && (
              <>
                <label htmlFor="confirm-database-name">Type the database name to continue</label>
                <input
                  id="confirm-database-name"
                  value={typedName}
                  onChange={(event) => setTypedName(event.target.value)}
                  placeholder={database.name}
                  autoFocus
                />
                <label className="database-delete-ack">
                  <input
                    type="checkbox"
                    checked={acknowledged}
                    onChange={(event) => setAcknowledged(event.target.checked)}
                  />
                  I understand that all tables and records will be deleted.
                </label>
              </>
            )}
            <div className="modal-actions">
              <button
                type="button"
                className="cancel-button"
                disabled={busy}
                onClick={() => {
                  setConfirming(false);
                  setTypedName("");
                  setAcknowledged(false);
                }}
                autoFocus={!hasTables}
              >
                Cancel
              </button>
              <button
                type="button"
                className="delete-confirm-button"
                disabled={!canDelete || busy}
                onClick={remove}
              >
                Delete Database
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="modal-header">
              <div>
                <h2 id="database-settings-title">Database Settings</h2>
                <p>Update the name or description, or delete this database.</p>
              </div>
              <button type="button" className="icon-button" aria-label="Close settings" onClick={onClose} disabled={busy}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={save}>
              <label htmlFor="database-settings-name">Database Name</label>
              <input
                id="database-settings-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
              />
              <label htmlFor="database-settings-description">Description</label>
              <textarea id="database-settings-description" className="database-description-input"
                value={description} onChange={(event) => setDescription(event.target.value)}
                placeholder="Describe this database" rows={4} />
              <section className="settings-public-overview">
                <h3 className="settings-section-title">Public overview</h3>
                <label className="settings-checkbox">
                  <input
                    type="checkbox"
                    checked={isPublic}
                    disabled={busy}
                    onChange={(event) => setIsPublic(event.target.checked)}
                  />
                  Allow anyone with the link to view this database overview
                </label>
                {isPublic && publicId && <>
                  <label htmlFor="public-database-url">Public overview link</label>
                  <input id="public-database-url" readOnly value={publicUrl} />
                  <p className="settings-empty">Anyone with this link can view the overview but cannot edit it.</p>
                </>}
              </section>
              <section className="settings-export">
                <h3>Import Table</h3>
                <p>Import records and text columns from a CSV file into this database.</p>
                <button type="button" className="cancel-button" disabled={busy} onClick={onImportTable}>Import Table</button>
              </section>
              <section className="settings-export">
                <h3>Export Database</h3>
                <p>Download a ZIP containing this database, its records, views, and attached files.</p>
                <button type="button" className="cancel-button" disabled={busy} onClick={exportDatabase}>
                  Download backup
                </button>
                {exportStatus && <p role="status">{exportStatus}</p>}
                {exportError && <p role="alert" className="image-picker-error">{exportError}</p>}
              </section>
              <div className="settings-danger">
                <button
                  type="button"
                  className="record-action-button record-action-delete"
                  disabled={busy}
                  onClick={() => setConfirming(true)}
                >
                  Delete Database
                </button>
              </div>
              <div className="modal-actions">
                <button type="button" className="cancel-button" disabled={busy} onClick={onClose}>Cancel</button>
                <button type="submit" className="primary-button" disabled={busy}>Save Changes</button>
              </div>
            </form>
          </>
        )}
      </div>
    </DismissibleOverlay>
  );
}

function TableSettingsModal({
  table,
  onClose,
  onSave,
  onDeleteField,
  onDeleteTable,
  onRegeneratePublicEndpoint,
  onSaveWebhook,
  onDeleteWebhook,
  onTestWebhook
}) {
  const [name, setName] = useState(table.name);
  const [fieldNames, setFieldNames] = useState(
    () => Object.fromEntries((table.fields || []).map((field) => [field.id, field.name]))
  );
  const [fieldTypes, setFieldTypes] = useState(() => Object.fromEntries((table.fields || []).map((field) => [field.id, field.type])));
  const [confirmation, setConfirmation] = useState(null);
  const [cardDisplay, setCardDisplay] = useState(table.cardDisplay || {});
  const [titleFieldId, setTitleFieldId] = useState(table.cardTitleFieldId == null ? "" : String(table.cardTitleFieldId));
  const [publicEndpointEnabled, setPublicEndpointEnabled] = useState(table.publicEndpointEnabled ?? false);
  const [publicEndpointId, setPublicEndpointId] = useState(table.publicEndpointId ?? "");
  const endpointIsPersisted = table.publicEndpointEnabled ?? false;
  const [publicApiKey, setPublicApiKey] = useState("");
  const [publicEndpointBusy, setPublicEndpointBusy] = useState(false);
  const [webhookUrl, setWebhookUrl] = useState(table.publicWebhookUrl || "");
  const [webhookReceivers, setWebhookReceivers] = useState(table.publicWebhookReceivers || []);
  const [webhookSecret, setWebhookSecret] = useState("");
  const [webhookBusy, setWebhookBusy] = useState(false);
  const [webhookStatus, setWebhookStatus] = useState("");
  const publicEndpointUrl = publicEndpointId
    ? `${window.location.origin}/api/public/tables/${publicEndpointId}`
    : "";

  function createDraftEndpoint() {
    const endpointBytes = crypto.getRandomValues(new Uint8Array(18));
    const keyBytes = crypto.getRandomValues(new Uint8Array(32));
    const base64url = (bytes) =>
      btoa(String.fromCharCode(...bytes))
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/, "");

    setPublicEndpointId(base64url(endpointBytes));
    setPublicApiKey(base64url(keyBytes));
  }

  function togglePublicEndpoint(enabled) {
    setPublicEndpointEnabled(enabled);
    if (enabled && !publicEndpointId) {
      createDraftEndpoint();
    }
  }

  async function regeneratePublicEndpointKey() {
    setPublicEndpointBusy(true);
    try {
      const result = await onRegeneratePublicEndpoint();
      if (result?.publicApiKey) setPublicApiKey(result.publicApiKey);
    } finally {
      setPublicEndpointBusy(false);
    }
  }

  async function saveWebhook(event) {
    event.preventDefault();
    setWebhookBusy(true);
    setWebhookStatus("");
    try {
      const result = await onSaveWebhook(webhookUrl);
      if (!result) return;
      setWebhookReceivers((current) => [...current, result.publicWebhookReceiver]);
      setWebhookUrl("");
      setWebhookSecret(result.publicWebhookSecret || "");
      setWebhookStatus("Webhook receiver added.");
    } finally {
      setWebhookBusy(false);
    }
  }

  async function deleteWebhook(receiverId) {
    setWebhookBusy(true);
    setWebhookStatus("");
    try {
      const result = await onDeleteWebhook(receiverId);
      if (!result) return;
      setWebhookReceivers((current) => current.filter((receiver) => receiver.id !== receiverId));
      setWebhookSecret("");
      setWebhookStatus("Webhook receiver removed.");
    } finally {
      setWebhookBusy(false);
    }
  }

  async function testWebhook(receiverId) {
    setWebhookBusy(true);
    setWebhookStatus("");
    try {
      const delivered = await onTestWebhook(receiverId);
      setWebhookStatus(delivered ? "Test webhook delivered." : "Webhook test failed.");
    } finally {
      setWebhookBusy(false);
    }
  }

  async function handleSave(event) {
    event.preventDefault();
    if (!name.trim() || (table.fields || []).some((field) => !fieldNames[field.id]?.trim())) return;
    const endpointChanged = publicEndpointEnabled !== (table.publicEndpointEnabled ?? false);
    const result = await onSave(
      name.trim(),
      fieldNames,
      fieldTypes,
      titleFieldId ? Number(titleFieldId) : null,
      endpointChanged ? {
        enabled: publicEndpointEnabled,
        endpointId: publicEndpointId,
        apiKey: publicApiKey
      } : null,
      cardDisplay
    );
    if (!result) return;
    onClose();
  }

  async function confirmDelete() {
    if (confirmation.kind === "table") {
      onDeleteTable();
    } else {
      const deleted = await onDeleteField(confirmation.id);
      if (deleted) {
        if (String(confirmation.id) === titleFieldId) setTitleFieldId("");
        setConfirmation(null);
      }
    }
  }

  return (
    <DismissibleOverlay className="modal-overlay" onDismiss={onClose}>
      <div
        className="modal table-settings-modal table-settings-layout"
        role="dialog"
        aria-modal="true"
        aria-labelledby="table-settings-title"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === "Escape") confirmation ? setConfirmation(null) : onClose();
        }}
      >
        {confirmation ? (
          <>
            <div className="modal-header">
              <div>
                <h2 id="table-settings-title">
                  {confirmation.kind === "table" ? "Delete table?" : "Delete field?"}
                </h2>
                <p>
                  {confirmation.kind === "table"
                    ? 'This permanently deletes "' + table.name + '" and all its fields and records.'
                    : (table.fields || []).length === 1
                          ? "This deletes the last field and all records in this table."
                          : 'This permanently deletes "' + confirmation.name + '" and its values from every record.'}
                </p>
              </div>
            </div>
            <div className="modal-actions">
              <button type="button" className="cancel-button" onClick={() => setConfirmation(null)} autoFocus>
                Cancel
              </button>
              <button type="button" className="delete-confirm-button" onClick={confirmDelete}>
                {confirmation.kind === "table" ? "Delete Table" : "Delete Field"}
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="modal-header">
              <div>
                <h2 id="table-settings-title">Table Settings</h2>
                <p>Rename the table and its fields, or remove them.</p>
              </div>
              <button type="button" className="icon-button" aria-label="Close settings" onClick={onClose}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSave}>
              <label htmlFor="settings-table-name">Table Name</label>
              <input
                id="settings-table-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
              />
                            <label htmlFor="card-title-field">Card Title Field</label>
              <select
                id="card-title-field"
                value={titleFieldId}
                onChange={(event) => setTitleFieldId(event.target.value)}
              >
                <option value="">Automatic (first text field)</option>
                {(table.fields || []).filter((field) => field.type === "Text").map((field) => (
                  <option key={field.id} value={field.id}>{field.name}</option>
                ))}
              </select>
              <CardDisplaySettings fields={table.fields || []} value={cardDisplay} onChange={setCardDisplay} />
              <h3 className="settings-section-title">Read-only API endpoint</h3>
              <label className="settings-checkbox">
                <input
                  type="checkbox"
                  checked={publicEndpointEnabled}
                  disabled={publicEndpointBusy}
                  onChange={(event) => togglePublicEndpoint(event.target.checked)}
                />
                Enable read-only endpoint
              </label>
              <p className="settings-empty">
                External applications can retrieve this table's data, but cannot change it.
              </p>
              {publicEndpointEnabled && publicEndpointId && <>
                <label htmlFor="public-endpoint-url">Endpoint URL</label>
                <input id="public-endpoint-url" readOnly value={publicEndpointUrl} />
                {publicApiKey && <>
                  <label htmlFor="public-api-key">API Key</label>
                  <input id="public-api-key" readOnly value={publicApiKey} />
                  <p className="settings-empty">Copy this key now. It cannot be shown again.</p>
                  <p className="settings-empty">
                    Send it in the request header: Authorization: Bearer &lt;API Key&gt;
                  </p>
                </>}
                <button
                  type="button"
                  className="cancel-button"
                  disabled={publicEndpointBusy}
                  onClick={regeneratePublicEndpointKey}
                >
                  Regenerate API Key
                </button>
                {endpointIsPersisted && publicEndpointEnabled && <>
                  <h3 className="settings-section-title">Webhook notification</h3>
                  <div className="account-profile-form">
                  <label htmlFor="webhook-url">Webhook URL</label>
                  <input
                    id="webhook-url"
                    type="url"
                    value={webhookUrl}
                    onChange={(event) => setWebhookUrl(event.target.value)}
                    placeholder="https://your-app.example.com/roddy-webhook"
                  />
                  <button type="button" className="cancel-button" disabled={webhookBusy || !webhookUrl.trim()} onClick={saveWebhook}>
                    Save Webhook
                  </button>
                  </div>
                  {webhookReceivers.length > 0 && <>
                  <p className="settings-empty">Webhook receivers</p>
                  {webhookReceivers.map((receiver) => <div key={receiver.id} className="settings-field">
                    <div>
                      <strong>{receiver.url}</strong>
                    </div>
                    <div className="modal-actions">
                      <button type="button" className="cancel-button" disabled={webhookBusy} onClick={() => testWebhook(receiver.id)}>
                        Send Test
                      </button>
                      <button type="button" className="record-action-button record-action-delete" disabled={webhookBusy} onClick={() => deleteWebhook(receiver.id)}>
                        Remove
                      </button>
                    </div>
                  </div>)}
                  </>}
                  {webhookSecret && <>
                  <label htmlFor="webhook-secret">Webhook Secret</label>
                  <input id="webhook-secret" readOnly value={webhookSecret} />
                  <p className="settings-empty">Copy this secret now. It cannot be shown again.</p>
                  </>}
                  {webhookStatus && <p role="status" className="settings-empty">{webhookStatus}</p>}
                </>}
              </>}
              <h3 className="settings-section-title">Fields</h3>
              {(table.fields || []).length === 0 && <p className="settings-empty">No fields yet.</p>}
              <div className="settings-fields">
                {(table.fields || []).map((field) => (
                  <div className="settings-field" key={field.id}>
                    <div>
                      <label htmlFor={"settings-field-" + field.id}>Field name</label>
                      <input
                        id={"settings-field-" + field.id}
                        value={fieldNames[field.id] ?? ""}
                        onChange={(event) => setFieldNames((current) => ({
                          ...current,
                          [field.id]: event.target.value
                        }))}
                        required
                      />
                    </div>
                    <div><label htmlFor={"settings-type-" + field.id}>Field type</label>
                      <select id={"settings-type-" + field.id} value={fieldTypes[field.id] || field.type}
                        disabled={field.type === "File" || field.type === "Image"}
                        title={field.type === "File" || field.type === "Image" ? "File and Image field types cannot be changed." : undefined}
                        onChange={(event) => setFieldTypes((current) => ({ ...current, [field.id]: event.target.value }))}>
                        {["Text", "Number", "Date", "Link", "Record Link", ...(field.type === "Image" ? ["Image"] : []), ...(field.type === "File" ? ["File"] : [])].map((type) => <option key={type}>{type}</option>)}
                      </select>
                    </div>
                    <button
                      type="button"
                      className="record-action-button record-action-delete"
                      onClick={() => setConfirmation({ kind: "field", id: field.id, name: field.name })}
                    >
                      Delete
                    </button>
                  </div>
                ))}
              </div>
              <div className="settings-danger">
                <button
                  type="button"
                  className="record-action-button record-action-delete"
                  onClick={() => setConfirmation({ kind: "table" })}
                >
                  Delete Table
                </button>
              </div>
              <div className="modal-actions">
                <button type="button" className="cancel-button" onClick={onClose}>Cancel</button>
                <button type="submit" className="primary-button">Save Changes</button>
              </div>
            </form>
          </>
        )}
      </div>
    </DismissibleOverlay>
  );
}

function App() {
  const publicDatabaseId = window.location.pathname.match(/^\/public\/databases\/([^/]+)$/)?.[1] || null;
  const initialAuthPage = window.location.pathname === "/sign-in"
    ? "signin"
    : window.location.pathname === "/sign-up" ? "signup" : null;
  const [theme, setTheme] = useState(() => {
    try { return localStorage.getItem("roddydb-theme") === "light" ? "light" : "dark"; }
    catch { return "dark"; }
  });
  const [databases, setDatabases] = useState([]);
  const [isAccountPage, setIsAccountPage] = useState(
    initialAuthPage !== null || window.location.pathname === "/account"
  );
  const [authPage, setAuthPage] = useState(initialAuthPage);
  const [currentDatabaseId, setCurrentDatabaseId] = useState(null);
  const [currentTableId, setCurrentTableId] = useState(null);
  const [isEditing, setIsEditing] = useState(false);
  const [detailSelection, setDetailSelection] = useState(null);
  const [isDetailSettingsOpen, setIsDetailSettingsOpen] = useState(false);
  const [isDatabaseModalOpen, setIsDatabaseModalOpen] = useState(false);
  const [isOverviewSettingsOpen, setIsOverviewSettingsOpen] = useState(false);
  const [importKind, setImportKind] = useState(null);
  const [isTableModalOpen, setIsTableModalOpen] = useState(false);
  const [isFieldModalOpen, setIsFieldModalOpen] = useState(false);
  const [isRecordModalOpen, setIsRecordModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState(null);
  const [isTableSettingsOpen, setIsTableSettingsOpen] = useState(false);
  const [isDatabaseSettingsOpen, setIsDatabaseSettingsOpen] = useState(false);
  const [deletingRecord, setDeletingRecord] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [publicDatabase, setPublicDatabase] = useState(null);
  const [publicDatabaseError, setPublicDatabaseError] = useState("");
  const [publicDetailSelection, setPublicDetailSelection] = useState(null);
  const [followingDatabases, setFollowingDatabases] = useState([]);
  const [pinBusy, setPinBusy] = useState(false);



  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem("roddydb-theme", theme); } catch { /* Theme still works for this session. */ }
  }, [theme]);

  const auth = useAuth();
  const cognitoProfile = auth.user?.profile;
  const cognitoOwnerName =
    cognitoProfile?.name ||
    cognitoProfile?.preferred_username ||
    cognitoProfile?.email ||
    cognitoProfile?.sub;

  async function signOutRedirect() {
    const response = await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "include"
    });
    if (!response.ok) throw new Error("Could not sign out");
    const body = await response.json();
    window.location.assign(body.logoutUrl);
  }

  useEffect(() => {
    if (!publicDatabaseId) return;
    const controller = new AbortController();

    fetch(`/api/public/databases/${encodeURIComponent(publicDatabaseId)}`, {
      signal: controller.signal
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("Public database not found");
        return response.json();
      })
      .then(setPublicDatabase)
      .catch((error) => {
        if (error.name !== "AbortError") {
          setPublicDatabaseError(error.message || "Could not load public database");
        }
      });

    return () => controller.abort();
  }, [publicDatabaseId]);

  useEffect(() => {
    if (auth.isLoading || !auth.isAuthenticated) return;

    const controller = new AbortController();

    async function loadDatabases() {
      try {
        const response = await apiFetch(auth, "/api/databases", {
          signal: controller.signal
        });

        if (!response.ok) {
          throw new Error("Could not load databases");
        }

        const data = await response.json();
        setDatabases(data);
      } catch (error) {
        if (error.name !== "AbortError") {
          setLoadError("Could not connect to the RoddyDB backend.");
        }
      }
    }

    loadDatabases();

    return () => controller.abort();
  }, [auth]);

  useEffect(() => {
    if (auth.isLoading || !auth.isAuthenticated) return;

    const controller = new AbortController();

    async function loadFollowing() {
      try {
        const response = await apiFetch(auth, "/api/following", {
          signal: controller.signal
        });
        if (!response.ok) throw new Error("Could not load followed databases");
        setFollowingDatabases(await response.json());
      } catch (error) {
        if (error.name !== "AbortError") {
          setLoadError("Could not load followed databases.");
        }
      }
    }

    loadFollowing();
    return () => controller.abort();
  }, [auth]);

  useEffect(() => {
    function handlePopState() {
      const mode = window.location.pathname === "/sign-in"
        ? "signin"
        : window.location.pathname === "/sign-up" ? "signup" : null;
      setAuthPage(mode);
      setIsAccountPage(mode !== null || window.location.pathname === "/account");
    }
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  function openAccount() {
    setCurrentDatabaseId(null);
    setCurrentTableId(null);
    setDetailSelection(null);
    setIsEditing(false);
    window.history.pushState({}, "", "/account");
    setAuthPage(null);
    setIsAccountPage(true);
  }

  function openAuth(mode) {
    window.history.pushState({}, "", mode === "signup" ? "/sign-up" : "/sign-in");
    setAuthPage(mode);
    setIsAccountPage(true);
  }

  function goToWorkspace() {
    if (publicDatabaseId) {
      window.location.assign("/");
      return;
    }
    window.history.pushState({}, "", "/");
    setAuthPage(null);
    setCurrentDatabaseId(null);
    setCurrentTableId(null);
    setDetailSelection(null);
    setIsEditing(false);
    setIsAccountPage(false);
  }

  async function togglePinPublicDatabase() {
    if (!publicDatabaseId || pinBusy) return;
    const isPinned = followingDatabases.some(
      (database) => database.publicId === publicDatabaseId
    );
    setPinBusy(true);
    try {
      const response = await apiFetch(
        auth,
        `/api/following/${encodeURIComponent(publicDatabaseId)}`,
        { method: isPinned ? "DELETE" : "POST" }
      );
      if (!response.ok) throw new Error("Could not update followed database");
      if (isPinned) {
        setFollowingDatabases((current) =>
          current.filter((database) => database.publicId !== publicDatabaseId)
        );
      } else {
        const database = await response.json();
        setFollowingDatabases((current) => [
          database,
          ...current.filter((item) => item.publicId !== database.publicId)
        ]);
      }
    } catch {
      alert("Could not update the followed database. Please try again.");
    } finally {
      setPinBusy(false);
    }
  }

  const ownedCurrentDatabase = databases.find(
    (database) => database.id === currentDatabaseId
  );
  const currentDatabase = publicDatabaseId ? publicDatabase : ownedCurrentDatabase;

  const currentTable = currentDatabase?.tables.find(
    (table) => table.id === currentTableId
  );

  const detailTable = detailSelection?.databaseId === currentDatabaseId
    ? currentDatabase?.tables.find((table) => table.id === detailSelection.tableId) : null;
  const detailRecord = detailTable?.records?.find((record) => record.id === detailSelection?.recordId);
  const publicDetailTable = publicDatabase?.tables.find(
    (table) => table.id === publicDetailSelection?.tableId
  );
  const publicDetailRecord = publicDetailTable?.records?.find(
    (record) => record.id === publicDetailSelection?.recordId
  );

  function openDatabase(databaseId) {
    setIsAccountPage(false);
    setDetailSelection(null);
    if (databaseId !== currentDatabaseId) setIsEditing(false);
    setCurrentDatabaseId(databaseId);
    setCurrentTableId(null);
  }

  function openTable(tableId) {
    if (isEditing) {
      setDetailSelection(null);
      setCurrentTableId(tableId);
    }
  }

  function changeDatabaseBlocks(change) {
    const databaseId = currentDatabaseId;
    setDatabases((current) => current.map((database) =>
      database.id === databaseId ? { ...database, blocks: change(database.blocks || []) } : database
    ));
  }

  async function saveOverviewBlock(block, blockId) {
    try {
      const response = await apiFetch(auth, "/api/databases/" + currentDatabaseId + "/overview-blocks" + (blockId ? "/" + blockId : ""), {
        method: blockId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(block)
      });
      if (!response.ok) throw new Error();
      const saved = await response.json();
      changeDatabaseBlocks((blocks) => blockId
        ? blocks.map((item) => item.id === blockId ? saved : item)
        : [...blocks, saved]);
      return true;
    } catch {
      alert("Could not save the block.");
      return false;
    }
  }

  async function moveOverviewBlocks(ids) {
    try {
      const response = await apiFetch(auth, "/api/databases/" + currentDatabaseId + "/overview-blocks/order", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids })
      });
      if (!response.ok) throw new Error();
      changeDatabaseBlocks((blocks) => ids.map((id) => blocks.find((block) => block.id === id)).filter(Boolean));
    } catch {
      alert("Could not reorder blocks. Refresh the page and try again.");
    }
  }

  async function removeOverviewBlock(blockId) {
    try {
      const response = await apiFetch(auth, "/api/databases/" + currentDatabaseId + "/overview-blocks/" + blockId,
        { method: "DELETE" });
      if (!response.ok) throw new Error();
      changeDatabaseBlocks((blocks) => blocks.filter((block) => block.id !== blockId));
      return true;
    } catch {
      alert("Could not remove the block.");
      return false;
    }
  }

  async function saveDatabaseSettings(name, description, isPublic) {
    const databaseId = currentDatabaseId;
    try {
      const response = await apiFetch(auth, "/api/databases/" + databaseId, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, description, isPublic })
      });
      if (!response.ok) throw new Error("Could not update database");
      const saved = await response.json();
      setDatabases((current) => current.map((database) =>
        database.id === databaseId
          ? {
              ...database,
              name: saved.name,
              description: saved.description,
              publicEnabled: saved.publicEnabled,
              publicId: saved.publicId
            }
          : database
      ));
      return saved;
    } catch {
      alert("Could not update the database. Please try again.");
      return null;
    }
  }

  async function deleteDatabase(confirmation) {
    const databaseId = currentDatabaseId;
    try {
      const response = await apiFetch(auth, "/api/databases/" + databaseId, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(confirmation)
      });
      if (response.status === 409) {
        alert("The database contains tables. Refresh the page and confirm its name and data loss.");
        return;
      }
      if (!response.ok) throw new Error("Could not delete database");
      setDatabases((current) => current.filter((database) => database.id !== databaseId));
      setIsDatabaseSettingsOpen(false);
      setCurrentTableId(null);
      setCurrentDatabaseId(null);
    } catch {
      alert("Could not delete the database. Please try again.");
    }
  }

  async function createDatabase(database) {
    try {
      const response = await apiFetch(auth, "/api/databases", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          name: database.name,
          description: database.description
        })
      });

      if (!response.ok) {
        throw new Error("Could not save database");
      }

      const savedDatabase = await response.json();

      setDatabases((current) => [...current, savedDatabase]);
      setIsDatabaseModalOpen(false);
    } catch {
      alert("Could not save the database. Please try again.");
    }
  }

  async function importCsvIntoDatabase(tableId, parsed, archiveFiles, updateStatus = () => {}, skipMissingAttachments = false) {
    const attachmentReference = (value) => {
      if (typeof value !== "string") return null;
      const path = value.replace(/^\uFEFF/, "").trim().replace(/\\/g, "/").replace(/^\.\//, "");
      const match = path.match(/^Tables\/(Photos|Files)\/(.+)$/i);
      return match ? { path, kind: match[1].toLowerCase() } : null;
    };
    const findAsset = (reference) => {
      if (!archiveFiles || !reference) return null;
      const normalized = reference.path.toLowerCase();
      const key = [...archiveFiles.keys()].find((path) => path.replace(/\\/g, "/").replace(/^\.\//, "").toLowerCase() === normalized);
      return key ? archiveFiles.get(key) : null;
    };
    const fields = [];
    for (const [index, fieldName] of parsed.fields.entries()) {
      const examples = parsed.rows.map((row) => row[index]).filter(Boolean);
      const asset = examples.map(attachmentReference).find(Boolean);
      const type = asset ? (asset.kind === "photos" ? "Image" : "File") : "Text";
      const response = await apiFetch(auth, `/api/databases/tables/${tableId}/fields`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: fieldName || `Field ${index + 1}`, type })
      });
      if (!response.ok) throw new Error(`Could not create field “${fieldName}”.`);
      fields.push(await response.json());
    }
    const records = [];
    for (const [rowIndex, row] of parsed.rows.entries()) {
      const values = {};
      for (const [index, field] of fields.entries()) {
        let value = row[index] || "";
        const reference = attachmentReference(value);
        if ((field.type === "Image" || field.type === "File") && !reference) {
          values[field.id] = "";
          continue;
        }
        if (reference) {
          if (reference.kind === "photos" ? field.type !== "Image" : field.type !== "File") {
            values[field.id] = "";
            continue;
          }
          if (!archiveFiles) throw new Error(`“${value}” is an attachment path. Import a ZIP that includes the referenced file.`);
          const bytes = findAsset(reference);
          if (!bytes) {
            if (!skipMissingAttachments) throw new Error(`Attachment “${value}” is missing from the ZIP.`);
            updateStatus(`Skipping missing ${reference.kind === "photos" ? "image" : "file"} for row ${rowIndex + 1}…`);
            values[field.id] = "";
            continue;
          }
          const filename = reference.path.split("/").pop().replace(/^\d+-\d+-/, "") || "upload";
          updateStatus(`Uploading attachments for row ${rowIndex + 1} of ${parsed.rows.length}…`);
          const image = field.type === "Image";
          const imageType = /\.jpe?g$/i.test(filename) ? "image/jpeg" : /\.webp$/i.test(filename) ? "image/webp"
            : /\.gif$/i.test(filename) ? "image/gif" : /\.avif$/i.test(filename) ? "image/avif"
              : /\.bmp$/i.test(filename) ? "image/bmp" : "image/png";
          const blob = new Blob([bytes], { type: image ? imageType : "application/octet-stream" });
          const uploadResponse = await apiFetch(auth, image ? "/api/uploads" : `/api/databases/tables/${tableId}/files`, {
            method: "POST", headers: image ? { "Content-Type": imageType } : {
              "Content-Type": "application/octet-stream", "X-File-Name": encodeURIComponent(filename)
            }, body: blob
          });
          if (!uploadResponse.ok) throw new Error(`Could not upload attachment “${filename}”.`);
          const saved = await uploadResponse.json();
          value = image ? saved.url : "roddy-stored-file:" + JSON.stringify(saved);
        }
        values[field.id] = value;
      }
      updateStatus(`Importing row ${rowIndex + 1} of ${parsed.rows.length}…`);
      const response = await apiFetch(auth, `/api/databases/tables/${tableId}/records`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ values })
      });
      if (!response.ok) throw new Error(`Could not import row ${rowIndex + 1}.`);
      records.push(await response.json());
    }
    return { fields, records };
  }

  async function importDatabaseArchive(source, updateStatus) {
    const archive = source.format === "folder" ? source.archive : await readDatabaseImport(source.file);
    const attachmentPaths = new Set([...archive.files.keys()].map((path) => path.replace(/\\/g, "/").replace(/^\.\//, "").toLowerCase()));
    for (const table of archive.tables) {
      for (const row of table.rows) {
        for (const value of row) {
          if (typeof value !== "string") continue;
          const reference = value.replace(/^\uFEFF/, "").trim().replace(/\\/g, "/").replace(/^\.\//, "");
          if (!/^Tables\/(Photos|Files)\//i.test(reference)) continue;
          if (!attachmentPaths.has(reference.toLowerCase())) {
            throw new Error(`The backup references “${reference}”, but that attachment is missing from the ZIP. No database was created.`);
          }
        }
      }
    }
    const stem = archive.name || "Imported database";
    updateStatus("Creating database…");
    const response = await apiFetch(auth, "/api/databases", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: stem, description: "" }) });
    if (!response.ok) throw new Error("Could not create the imported database.");
    const database = await response.json();
    setDatabases((current) => [...current, { ...database, tables: [] }]);
    setCurrentDatabaseId(database.id); setCurrentTableId(null); setIsEditing(true);
    for (const parsed of archive.tables) {
      updateStatus(`Creating table “${parsed.name}”…`);
      const tableResponse = await apiFetch(auth, `/api/databases/${database.id}/tables`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: parsed.name }) });
      if (!tableResponse.ok) throw new Error(`Could not create table “${parsed.name}”.`);
      const table = await tableResponse.json();
      setDatabases((current) => current.map((item) => item.id === database.id
        ? { ...item, tables: [...item.tables, table] } : item));
      const imported = await importCsvIntoDatabase(table.id, parsed, archive.files, updateStatus);
      const completeTable = { ...table, ...imported };
      setDatabases((current) => current.map((item) => item.id === database.id
        ? { ...item, tables: item.tables.map((existing) => existing.id === table.id ? completeTable : existing) } : item));
    }
    setCurrentDatabaseId(database.id); setCurrentTableId(null); setIsEditing(true);
    setIsAccountPage(false); setImportKind(null);
  }

  async function importTableFolder(importedFolder, updateStatus) {
    if (!currentDatabaseId) throw new Error("Open a database before importing a table.");
    const { files, tables } = importedFolder;
    for (const parsed of tables) {
      updateStatus(`Creating table “${parsed.name}”…`);
      const response = await apiFetch(auth, `/api/databases/${currentDatabaseId}/tables`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: parsed.name }) });
      if (!response.ok) throw new Error(`Could not create table “${parsed.name}”.`);
      const table = await response.json();
      setDatabases((current) => current.map((database) => database.id === currentDatabaseId
        ? { ...database, tables: [...database.tables, table] } : database));
      const imported = await importCsvIntoDatabase(table.id, parsed, files, updateStatus, true);
      setDatabases((current) => current.map((database) => database.id === currentDatabaseId
        ? { ...database, tables: database.tables.map((existing) => existing.id === table.id ? { ...table, ...imported } : existing) } : database));
    }
    setImportKind(null);
  }

  async function createTable(table) {
    try {
      const response = await apiFetch(
        auth,
        `/api/databases/${currentDatabaseId}/tables`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            name: table.name
          })
        }
      );

      if (!response.ok) {
        throw new Error("Could not create table");
      }

      const savedTable = await response.json();

      setDatabases((current) =>
        current.map((database) =>
          database.id === currentDatabaseId
            ? {
                ...database,
                tables: [...database.tables, savedTable]
              }
            : database
        )
      );

      setIsTableModalOpen(false);
    } catch {
      alert("Could not save the table. Please try again.");
    }
  }

  async function saveTableViews(tableId, views) {
    try {
      const response = await apiFetch(auth, "/api/databases/tables/" + tableId + "/saved-views", {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ views })
      });
      if (!response.ok) throw new Error("Could not save views");
      const savedViews = await response.json();
      setDatabases(current => current.map(database => ({ ...database,
        tables: database.tables.map(table => table.id === tableId ? { ...table, savedViews } : table)
      })));
      return true;
    } catch {
      alert("Could not save the table views. Please try again.");
      return false;
    }
  }

  async function createField(field) {
    try {
      const response = await apiFetch(
        auth,
        `/api/databases/tables/${currentTableId}/fields`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            name: field.name,
            type: field.type
          })
        }
      );

      if (!response.ok) {
        throw new Error("Could not create field");
      }

      const savedField = await response.json();

      setDatabases((current) =>
        current.map((database) =>
          database.id === currentDatabaseId
            ? {
                ...database,
                tables: database.tables.map((table) =>
                  table.id === currentTableId
                    ? {
                        ...table,
                        fields: [...(table.fields || []), savedField]
                      }
                    : table
                )
              }
            : database
        )
      );

      setIsFieldModalOpen(false);
    } catch {
      alert("Could not save the field. Please try again.");
    }
  }

  async function createRecord(record) {
    try {
      const response = await apiFetch(
        auth,
        `/api/databases/tables/${currentTableId}/records`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            values: record.values
          })
        }
      );

      if (!response.ok) {
        throw new Error("Could not save record");
      }

      const savedRecord = await response.json();

      setDatabases((current) =>
        current.map((database) =>
          database.id === currentDatabaseId
            ? {
                ...database,
                tables: database.tables.map((table) =>
                  table.id === currentTableId
                    ? {
                        ...table,
                        records: [...(table.records || []), savedRecord]
                      }
                    : table
                )
              }
            : database
        )
      );

      setIsRecordModalOpen(false);
      return true;
    } catch {
      return false;
    }
  }

  async function deleteRecord(record) {
    try {
      const response = await apiFetch(
        auth,
        `/api/databases/tables/${currentTableId}/records/${record.id}`,
        { method: "DELETE" }
      );

      if (!response.ok) throw new Error();

      changeCurrentTable((table) => ({
        ...table,
        records: (table.records || []).filter(
          (existing) => existing.id !== record.id
        )
      }));

      setDeletingRecord(null);
    } catch {
      alert("Could not delete the record. Please try again.");
    }
  }

  function changeCurrentTable(change, tableId = currentTableId) {
    setDatabases((current) => current.map((database) =>
      database.id === currentDatabaseId
        ? {
            ...database,
            tables: database.tables.map((table) => table.id === tableId ? change(table) : table)
          }
        : database
    ));
  }

  async function saveDetailFields(fieldIds, scope) {
    if (!detailTable || !detailRecord) return false;
    const tableId = detailTable.id;
    const recordId = detailRecord.id;
    const databaseId = currentDatabaseId;
    const path = scope === "all" ? "/detail-fields" : "/records/" + recordId + "/detail-fields";
    try {
      const response = await apiFetch(auth, "/api/databases/tables/" + tableId + path, {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fieldIds })
      });
      if (!response.ok) throw new Error();
      const saved = await response.json();
      setDatabases((current) => current.map((database) => database.id === databaseId ? {
        ...database, tables: database.tables.map((table) => {
          if (table.id !== tableId) return table;
          return scope === "all"
            ? { ...table, detailFieldIds: saved.fieldIds, records: (table.records || []).map((record) => ({ ...record, detailFieldIds: null })) }
            : { ...table, records: (table.records || []).map((record) => record.id === recordId
              ? { ...record, detailFieldIds: saved.fieldIds } : record) };
        })
      } : database));
      return true;
    } catch {
      alert("Could not save overview visibility.");
      return false;
    }
  }

  async function saveTableSettings(name, fieldNames, fieldTypes, cardTitleFieldId, endpointConfig, cardDisplay) {
    const tableId = currentTableId;
    const fields = Object.fromEntries(
      (currentTable?.fields || []).map((field) => [field.id, fieldNames[field.id].trim()])
    );
    try {
      const response = await apiFetch(auth, "/api/databases/tables/" + tableId + "/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, fields, fieldTypes, cardTitleFieldId, cardDisplay })
      });
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result.error || "Could not save settings");
      }
      const saved = await response.json();
      changeCurrentTable((table) => ({
        ...table,
        name: saved.name,
        cardTitleFieldId: saved.card_title_field_id,
        cardDisplay: saved.card_display || {},
        fields: (table.fields || []).map((field) => ({
          ...field,
          name: fields[field.id],
          type: fieldTypes[field.id] || field.type
        }))
      }));
      if (endpointConfig === null) return {};

      const endpointResult = endpointConfig.enabled
        ? await enablePublicEndpoint(endpointConfig.endpointId, endpointConfig.apiKey)
        : await disablePublicEndpoint();
      if (!endpointResult) return null;

      return {
        publicEndpointId: endpointResult.publicEndpointId,
        publicApiKey: endpointResult.publicApiKey
      };
    } catch (error) {
      alert(error.message || "Could not save table settings. Please try again.");
      return null;
    }
  }

  async function enablePublicEndpoint(endpointId, apiKey) {
    try {
      const response = await apiFetch(
        auth,
        "/api/databases/tables/" + currentTableId + "/public-api",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpointId, apiKey })
        }
      );
      if (!response.ok) throw new Error("Could not enable public endpoint");
      const result = await response.json();
      changeCurrentTable((table) => ({
        ...table,
        publicEndpointEnabled: true,
        publicEndpointId: result.publicEndpointId
      }));
      return result;
    } catch {
      alert("Could not enable the public endpoint.");
      return null;
    }
  }

  async function disablePublicEndpoint() {
    try {
      const response = await apiFetch(
        auth,
        "/api/databases/tables/" + currentTableId + "/public-api",
        { method: "DELETE" }
      );
      if (!response.ok) throw new Error("Could not disable public endpoint");
      changeCurrentTable((table) => ({
        ...table,
        publicEndpointEnabled: false,
        publicEndpointId: null,
        publicWebhookReceivers: []
      }));
      return { publicEndpointId: "" };
    } catch {
      alert("Could not disable the public endpoint.");
      return null;
    }
  }

  async function regeneratePublicEndpoint() {
    try {
      const response = await apiFetch(
        auth,
        "/api/databases/tables/" + currentTableId + "/public-api/regenerate",
        { method: "POST" }
      );
      if (!response.ok) throw new Error("Could not regenerate API key");
      return response.json();
    } catch {
      alert("Could not regenerate the API key.");
      return null;
    }
  }

  async function saveWebhook(url) {
    try {
      const response = await apiFetch(
        auth,
        "/api/databases/tables/" + currentTableId + "/public-api/webhooks",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url })
        }
      );
      if (!response.ok) throw new Error("Could not save webhook");
      const result = await response.json();
      changeCurrentTable((table) => ({
        ...table,
        publicWebhookReceivers: [
          ...(table.publicWebhookReceivers || []),
          result.publicWebhookReceiver
        ]
      }));
      return result;
    } catch {
      alert("Could not save the webhook.");
      return null;
    }
  }

  async function deleteWebhook(receiverId) {
    try {
      const response = await apiFetch(
        auth,
        "/api/databases/tables/" + currentTableId + "/public-api/webhooks/" + receiverId,
        { method: "DELETE" }
      );
      if (!response.ok) throw new Error("Could not remove webhook");
      changeCurrentTable((table) => ({
        ...table,
        publicWebhookReceivers: (table.publicWebhookReceivers || [])
          .filter((receiver) => receiver.id !== receiverId)
      }));
      return true;
    } catch {
      alert("Could not remove the webhook.");
      return false;
    }
  }

  async function testWebhook(receiverId) {
    try {
      const response = await apiFetch(
        auth,
        "/api/databases/tables/" + currentTableId + "/public-api/webhooks/" + receiverId + "/test",
        { method: "POST" }
      );
      return response.ok;
    } catch {
      return false;
    }
  }

  async function deleteField(fieldId) {
    try {
      const response = await apiFetch(
        auth,
        "/api/databases/tables/" + currentTableId + "/fields/" + fieldId,
        { method: "DELETE" }
      );
      if (!response.ok) throw new Error("Could not delete field");
      const { recordsCleared } = await response.json();

      changeCurrentTable((table) => ({
        ...table,
        cardTitleFieldId: table.cardTitleFieldId === fieldId ? null : table.cardTitleFieldId,
        fields: (table.fields || []).filter((field) => field.id !== fieldId),
        records: recordsCleared ? [] : (table.records || []).map((record) => {
          const values = { ...record.values };
          delete values[fieldId];
          return { ...record, values };
        })
      }));
      return true;
    } catch {
      alert("Could not delete the field. Please try again.");
      return false;
    }
  }

  async function deleteTable() {
    const tableId = currentTableId;
    const databaseId = currentDatabaseId;
    try {
      const response = await apiFetch(auth, "/api/databases/tables/" + tableId, { method: "DELETE" });
      if (!response.ok) throw new Error("Could not delete table");
      setDatabases((current) => current.map((database) =>
        database.id === databaseId
          ? { ...database, tables: database.tables.filter((table) => table.id !== tableId) }
          : database
      ));
      setIsTableSettingsOpen(false);
      setCurrentTableId(null);
    } catch {
      alert("Could not delete the table. Please try again.");
    }
  }

  async function updateRecord(record) {
    const tableId = currentTableId ?? detailTable?.id;
    if (!tableId) return;
    try {
      const response = await apiFetch(
        auth,
        `/api/databases/tables/${tableId}/records/${record.id}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({ values: record.values })
        }
      );

      if (!response.ok) throw new Error();

      const savedRecord = await response.json();
      if (savedRecord.imageCleanupPending) {
        alert("Record saved, but the old image could not be removed from storage. Check the server log.");
      }

      changeCurrentTable((table) => ({
        ...table,
        records: (table.records || []).map((existing) =>
          existing.id === savedRecord.id ? { ...existing, ...savedRecord } : existing
        )
      }), tableId);

      setEditingRecord(null);
      return true;
    } catch {
      return false;
    }
  }

  return (
    <RecordLinksContext.Provider value={{ database: currentDatabase, onView: (tableId, recordId) => {
      if (publicDatabaseId) {
        setPublicDetailSelection({ tableId, recordId });
      } else {
        setCurrentTableId(null);
        setDetailSelection({ databaseId: currentDatabaseId, tableId, recordId });
      }
    } }}>
    <div className="app">
      <Sidebar
        databases={databases}
        currentDatabase={currentDatabase}
        onOpenDatabase={openDatabase}
        onOpenTable={openTable}
        onBackToOverview={goToWorkspace}
        onCreateDatabase={() => setIsDatabaseModalOpen(true)}
        onCreateTable={() => setIsTableModalOpen(true)}
        currentTableId={currentTableId}
        isEditing={isEditing}
      />

      <div className="main-area">
        {loadError && <p role="alert">{loadError}</p>}
        <Header
          isAccountPage={isAccountPage} onAccount={openAccount}
          currentDatabase={currentDatabase}
          currentTable={currentTable}
          theme={theme}
          isAuthenticated={auth.isAuthenticated}
          accountName={cognitoOwnerName}
          onToggleTheme={() => setTheme(current => current === "dark" ? "light" : "dark")}
          onBackToOverview={goToWorkspace}
          onBackToDatabase={() => {
            setCurrentTableId(null);
            setDetailSelection(null);
            setPublicDetailSelection(null);
            setIsAccountPage(false);
          }}
        />

        {publicDatabaseId && !isAccountPage ? (
          publicDatabaseError ? <main className="main-content"><div className="welcome"><h1>Public database unavailable</h1><p>{publicDatabaseError}</p></div></main>
            : publicDatabase && publicDetailRecord && publicDetailTable ? (
              <RecordDetailPage
                table={publicDetailTable}
                record={publicDetailRecord}
                isEditing={false}
                onBack={() => setPublicDetailSelection(null)}
                onEdit={() => {}}
                onSettings={() => {}}
              />
            ) : publicDatabase ? <RecordLinksContext.Provider value={{
              database: publicDatabase,
              onView: (tableId, recordId) =>
                setPublicDetailSelection({ tableId, recordId })
            }}>
              <DatabasePage
                database={publicDatabase}
                readOnly
                showOwner={false}
                isEditing={false}
                onCreateTable={() => {}}
                onOpenTable={() => {}}
                onDatabaseSettings={() => {}}
                onSaveBlock={() => {}}
                onMoveBlock={() => {}}
                onRemoveBlock={() => {}}
                onToggleMode={() => {}}
                onViewRecord={(tableId, recordId) =>
                  setPublicDetailSelection({ tableId, recordId })
                }
                onPin={auth.isAuthenticated ? togglePinPublicDatabase : null}
                isPinned={followingDatabases.some(
                  (database) => database.publicId === publicDatabaseId
                )}
                pinBusy={pinBusy}
              />
            </RecordLinksContext.Provider>
              : <main className="main-content"><div className="welcome"><h1>Loading public database…</h1></div></main>
        ) : authPage ? <AuthPage mode={authPage} onBack={openAccount} /> : isAccountPage ? <AccountPage auth={auth} onSignOut={signOutRedirect} databases={databases}
          onOpenDatabase={openDatabase} onAuth={openAuth} /> : currentTable && currentDatabase ? (
          <TablePage
            key={currentTable.id}
            onSaveViews={saveTableViews}
            database={currentDatabase}
            table={currentTable}
            onAddField={() => setIsFieldModalOpen(true)}
            onAddRecord={() => setIsRecordModalOpen(true)}
            onEditRecord={setEditingRecord}
            onDeleteRecord={setDeletingRecord}
            onTableSettings={() => setIsTableSettingsOpen(true)}
          />
        ) : detailRecord && detailTable ? (
          <RecordDetailPage table={detailTable} record={detailRecord} isEditing={isEditing}
            onBack={() => setDetailSelection(null)} onEdit={() => setEditingRecord(detailRecord)}
            onSettings={() => setIsDetailSettingsOpen(true)} />
        ) : currentDatabase ? (
          <DatabasePage
            isEditing={isEditing}
            onViewRecord={(tableId, recordId) => setDetailSelection({ databaseId: currentDatabaseId, tableId, recordId })}
            onToggleMode={() => { setIsEditing(!isEditing); setCurrentTableId(null); }}
              onSaveBlock={saveOverviewBlock}
              onMoveBlock={moveOverviewBlocks}
              onRemoveBlock={removeOverviewBlock}
              onDatabaseSettings={() => setIsDatabaseSettingsOpen(true)}
            database={currentDatabase}
            ownerName={cognitoOwnerName}
            onCreateTable={() => setIsTableModalOpen(true)}
            onOpenTable={openTable}
          />
        ) : (
          <Dashboard
            databases={databases}
            followingDatabases={followingDatabases}
            ownerName={cognitoOwnerName}
            onCreateDatabase={() => setIsDatabaseModalOpen(true)}
            onOpenSettings={() => setIsOverviewSettingsOpen(true)}
            isAuthenticated={auth.isAuthenticated}
            onOpenDatabase={openDatabase}
            onOpenFollowingDatabase={(publicId) =>
              window.location.assign("/public/databases/" + encodeURIComponent(publicId))
            }
          />
        )}
      </div>

      {isDatabaseSettingsOpen && currentDatabase && (
        <DatabaseSettingsModal
          database={currentDatabase}
          onClose={() => setIsDatabaseSettingsOpen(false)}
          onSave={saveDatabaseSettings}
          onDelete={deleteDatabase}
          onImportTable={() => { setIsDatabaseSettingsOpen(false); setImportKind("table"); }}
        />
      )}

      {isOverviewSettingsOpen && <OverviewSettingsModal onClose={() => setIsOverviewSettingsOpen(false)}
        onImportDatabase={() => { setIsOverviewSettingsOpen(false); setImportKind("database"); }} />}

      {isTableSettingsOpen && currentTable && (
        <TableSettingsModal
          table={currentTable}
          onClose={() => setIsTableSettingsOpen(false)}
          onSave={saveTableSettings}
          onDeleteField={deleteField}
          onDeleteTable={deleteTable}
          onRegeneratePublicEndpoint={regeneratePublicEndpoint}
          onSaveWebhook={saveWebhook}
          onDeleteWebhook={deleteWebhook}
          onTestWebhook={testWebhook}
        />
      )}

      {isRecordModalOpen && currentTable && (
        <CreateRecordModal
          auth={auth}
          tableId={currentTable.id}
          fields={currentTable.fields || []}
          onClose={() => setIsRecordModalOpen(false)}
          onCreate={createRecord}
        />
      )}

      {isDatabaseModalOpen && (
        <CreateDatabaseModal
          onClose={() => setIsDatabaseModalOpen(false)}
          onCreate={createDatabase}
        />
      )}

      {importKind && <ImportModal kind={importKind} onClose={() => setImportKind(null)}
        onImport={importKind === "database" ? importDatabaseArchive : importTableFolder} />}

      {isTableModalOpen && (
        <CreateTableModal
          onClose={() => setIsTableModalOpen(false)}
          onCreate={createTable}
        />
      )}
      {isFieldModalOpen && (
        <CreateFieldModal
          onClose={() => setIsFieldModalOpen(false)}
          onCreate={createField}
        />
      )}

      {deletingRecord && currentTable && (
        <DeleteRecordModal
          onClose={() => setDeletingRecord(null)}
          onConfirm={() => deleteRecord(deletingRecord)}
        />
      )}
      {isDetailSettingsOpen && isEditing && detailTable && <DetailFieldsModal
        table={detailTable} record={detailRecord} onClose={() => setIsDetailSettingsOpen(false)} onSave={saveDetailFields} />}

      {editingRecord && (currentTable || detailTable) && (
        <CreateRecordModal
          auth={auth}
          tableId={(currentTable || detailTable).id}
          fields={(currentTable || detailTable).fields || []}
          record={editingRecord}
          onClose={() => setEditingRecord(null)}
          onCreate={updateRecord}
        />
      )}
    </div>
    </RecordLinksContext.Provider>
  );
}

export default App;
