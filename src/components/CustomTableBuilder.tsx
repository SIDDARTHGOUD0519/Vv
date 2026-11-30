import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownUp,
  ArrowLeft,
  Calculator,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  Filter,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import {
  createCustomTable,
  deleteCustomTableCascade,
  makeId,
  saveCustomTableAndRows,
  subscribeTableRows,
} from '../lib/firestoreService';
import {
  computeColumnTotal,
  evaluateRowFormula,
  formatCurrency,
  getTodayIsoDate,
} from '../lib/formulaEngine';
import type {
  Business,
  ColumnDataType,
  Customer,
  CustomTable,
  TableColumn,
} from '../types';

interface CustomTableBuilderProps {
  uid: string;
  business: Business;
  customer: Customer | null;
  tables: CustomTable[];
  selectedTable: CustomTable | null;
  onSelectTable: (table: CustomTable | null) => void;
  onBack: () => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

interface DraftRow {
  id: string;
  order: number;
  cells: Record<string, string | number>;
  isNew?: boolean;
}

const TABLE_TEMPLATES: Array<{
  label: string;
  description: string;
  columns: Array<{ name: string; type: ColumnDataType; formula?: string }>;
}> = [
  {
    label: 'Daily Sales / Item Ledger',
    description: 'Date, Item Name, Quantity, Amount',
    columns: [
      { name: 'Date', type: 'date' },
      { name: 'Item Name', type: 'text' },
      { name: 'Quantity', type: 'number' },
      { name: 'Amount', type: 'currency' },
    ],
  },
  {
    label: 'Auto-Calculated Bill (Qty × Price)',
    description: 'Date, Item Name, Quantity, Price, Total',
    columns: [
      { name: 'Date', type: 'date' },
      { name: 'Item Name', type: 'text' },
      { name: 'Quantity', type: 'number' },
      { name: 'Price', type: 'currency' },
      { name: 'Total', type: 'formula', formula: 'Quantity * Price' },
    ],
  },
  {
    label: 'Stock / Inventory Register',
    description: 'Item, Opening Stock, Added, Sold, Closing',
    columns: [
      { name: 'Item', type: 'text' },
      { name: 'Opening', type: 'number' },
      { name: 'Added', type: 'number' },
      { name: 'Sold', type: 'number' },
      { name: 'Closing', type: 'formula', formula: 'Opening + Added - Sold' },
    ],
  },
  {
    label: 'Supplier Register',
    description: 'Date, Supplier, Bill Amount, Paid, Balance',
    columns: [
      { name: 'Date', type: 'date' },
      { name: 'Supplier', type: 'text' },
      { name: 'Bill Amount', type: 'currency' },
      { name: 'Paid', type: 'currency' },
      { name: 'Balance', type: 'formula', formula: 'SUBTRACT(Bill Amount, Paid)' },
    ],
  },
];

export function CustomTableBuilder({
  uid,
  business,
  customer,
  tables,
  selectedTable,
  onSelectTable,
  onBack,
  onToast,
}: CustomTableBuilderProps) {
  // Editor state for selectedTable
  const [tableName, setTableName] = useState('');
  const [tableDesc, setTableDesc] = useState('');
  const [columns, setColumns] = useState<TableColumn[]>([]);
  const [rows, setRows] = useState<DraftRow[]>([]);
  const [deletedRowIds, setDeletedRowIds] = useState<string[]>([]);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [saving, setSaving] = useState(false);

  // Filter & Sort
  const [filterText, setFilterText] = useState('');
  const [showFilterBar, setShowFilterBar] = useState(false);
  const [sortColId, setSortColId] = useState<string>('');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newTableName, setNewTableName] = useState('');
  const [newTableDesc, setNewTableDesc] = useState('');
  const [selectedTemplateIdx, setSelectedTemplateIdx] = useState(0);

  const [showColModal, setShowColModal] = useState(false);
  const [editingCol, setEditingCol] = useState<TableColumn | null>(null);
  const [colNameInput, setColNameInput] = useState('');
  const [colTypeInput, setColTypeInput] = useState<ColumnDataType>('text');
  const [colFormulaInput, setColFormulaInput] = useState('');

  const [showFormulaModal, setShowFormulaModal] = useState(false);
  const [formulaTargetColId, setFormulaTargetColId] = useState('');
  const [formulaExpr, setFormulaExpr] = useState('');

  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [confirmDeleteTable, setConfirmDeleteTable] = useState<CustomTable | null>(null);

  const scopedTables = useMemo(() => {
    if (customer) {
      return tables.filter((t) => t.customerId === customer.id);
    }
    return tables;
  }, [tables, customer]);

  // Load selected table metadata & subscribe to rows
  useEffect(() => {
    if (!selectedTable) {
      setColumns([]);
      setRows([]);
      setDeletedRowIds([]);
      setHasUnsavedChanges(false);
      return;
    }

    setTableName(selectedTable.name);
    setTableDesc(selectedTable.description || '');
    setColumns(selectedTable.columns.map((c) => ({ ...c })));
    setDeletedRowIds([]);
    setHasUnsavedChanges(false);

    const unsub = subscribeTableRows(uid, business.id, selectedTable.id, (liveRows) => {
      setRows(
        liveRows.map((r) => ({
          id: r.id,
          order: r.order,
          cells: { ...(r.cells || {}) },
          isNew: false,
        }))
      );
      setDeletedRowIds([]);
      setHasUnsavedChanges(false);
    });
    return () => unsub();
  }, [uid, business.id, selectedTable?.id]);

  useEffect(() => {
    if (selectedTable && !hasUnsavedChanges) {
      setTableName(selectedTable.name);
      setTableDesc(selectedTable.description || '');
      setColumns(selectedTable.columns.map((c) => ({ ...c })));
    }
  }, [selectedTable]);

  const handleCreateTable = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newTableName.trim() || TABLE_TEMPLATES[selectedTemplateIdx].label;
    const tpl = TABLE_TEMPLATES[selectedTemplateIdx];
    const cols: TableColumn[] = tpl.columns.map((c) => ({
      id: makeId('col'),
      name: c.name,
      type: c.type,
      ...(c.formula ? { formula: c.formula } : {}),
    }));

    // Replace formula names consistently (formulaEngine resolves by column name automatically!)
    try {
      const created = await createCustomTable(uid, business.id, {
        customerId: customer?.id || '',
        name,
        description: newTableDesc.trim() || tpl.description,
        columns: cols,
      });
      setShowCreateModal(false);
      setNewTableName('');
      setNewTableDesc('');
      onSelectTable(created);
      onToast(`Created table "${created.name}"`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to create table.', 'error');
    }
  };

  const handleAddRow = () => {
    if (!selectedTable) return;
    const initialCells: Record<string, string | number> = {};
    columns.forEach((col) => {
      if (col.type === 'date') initialCells[col.id] = getTodayIsoDate();
      else if (col.type === 'number' || col.type === 'currency') initialCells[col.id] = 0;
      else initialCells[col.id] = '';
    });
    setRows((prev) => [
      ...prev,
      {
        id: makeId('row'),
        order: prev.length + 1,
        cells: initialCells,
        isNew: true,
      },
    ]);
    setHasUnsavedChanges(true);
  };

  const handleCellChange = (rowId: string, col: TableColumn, rawValue: string) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.id !== rowId) return r;
        const val =
          col.type === 'number' || col.type === 'currency'
            ? rawValue === ''
              ? ''
              : Number(rawValue)
            : rawValue;
        return {
          ...r,
          cells: {
            ...r.cells,
            [col.id]: val,
          },
        };
      })
    );
    setHasUnsavedChanges(true);
  };

  const handleDeleteRow = (row: DraftRow) => {
    setRows((prev) => prev.filter((r) => r.id !== row.id));
    if (!row.isNew) {
      setDeletedRowIds((prev) => [...prev, row.id]);
    }
    setHasUnsavedChanges(true);
  };

  const openAddColumnModal = () => {
    setEditingCol(null);
    setColNameInput('');
    setColTypeInput('text');
    setColFormulaInput('');
    setShowColModal(true);
  };

  const openRenameColumnModal = (col: TableColumn) => {
    setEditingCol(col);
    setColNameInput(col.name);
    setColTypeInput(col.type);
    setColFormulaInput(col.formula || '');
    setShowColModal(true);
  };

  const handleSaveColumnModal = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = colNameInput.trim();
    if (!cleanName) {
      onToast('Column name is required.', 'error');
      return;
    }
    if (editingCol) {
      setColumns((prev) =>
        prev.map((c) =>
          c.id === editingCol.id
            ? {
                ...c,
                name: cleanName,
                type: colTypeInput,
                ...(colTypeInput === 'formula' ? { formula: colFormulaInput.trim() } : { formula: undefined }),
              }
            : c
        )
      );
    } else {
      const newCol: TableColumn = {
        id: makeId('col'),
        name: cleanName,
        type: colTypeInput,
        ...(colTypeInput === 'formula' ? { formula: colFormulaInput.trim() } : {}),
      };
      setColumns((prev) => [...prev, newCol]);
    }
    setHasUnsavedChanges(true);
    setShowColModal(false);
  };

  const handleDeleteColumn = (colId: string) => {
    if (columns.length <= 1) {
      onToast('A table must have at least 1 column.', 'error');
      return;
    }
    setColumns((prev) => prev.filter((c) => c.id !== colId));
    setHasUnsavedChanges(true);
  };

  const openFormulaTool = () => {
    const firstFormulaOrNumeric =
      columns.find((c) => c.type === 'formula') ||
      columns.find((c) => c.type === 'currency' || c.type === 'number') ||
      columns[columns.length - 1];
    setFormulaTargetColId(firstFormulaOrNumeric?.id || '');
    setFormulaExpr(firstFormulaOrNumeric?.formula || '');
    setShowFormulaModal(true);
  };

  const handleApplyFormula = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formulaTargetColId) return;
    setColumns((prev) =>
      prev.map((c) =>
        c.id === formulaTargetColId
          ? {
              ...c,
              type: 'formula',
              formula: formulaExpr.trim(),
            }
          : c
      )
    );
    setHasUnsavedChanges(true);
    setShowFormulaModal(false);
    onToast('Formula applied. Click Save Table to persist.');
  };

  const handleSortByColumn = (colId: string) => {
    const nextDir = sortColId === colId && sortDir === 'asc' ? 'desc' : 'asc';
    setSortColId(colId);
    setSortDir(nextDir);

    const col = columns.find((c) => c.id === colId);
    setRows((prev) => {
      const copy = [...prev];
      copy.sort((a, b) => {
        const aVal =
          col?.type === 'formula' && col.formula
            ? evaluateRowFormula(col.formula, columns, a.cells)
            : a.cells[colId] ?? '';
        const bVal =
          col?.type === 'formula' && col.formula
            ? evaluateRowFormula(col.formula, columns, b.cells)
            : b.cells[colId] ?? '';
        if (typeof aVal === 'number' && typeof bVal === 'number') {
          return nextDir === 'asc' ? aVal - bVal : bVal - aVal;
        }
        return nextDir === 'asc'
          ? String(aVal).localeCompare(String(bVal))
          : String(bVal).localeCompare(String(aVal));
      });
      return copy;
    });
    setHasUnsavedChanges(true);
  };

  const handleSaveTable = async () => {
    if (!selectedTable) return;
    if (!tableName.trim()) {
      onToast('Table name is required.', 'error');
      return;
    }
    setSaving(true);
    try {
      await saveCustomTableAndRows(uid, business.id, selectedTable.id, {
        name: tableName.trim(),
        description: tableDesc.trim(),
        columns: columns.map((c) => {
          const clean: TableColumn = { id: c.id, name: c.name, type: c.type };
          if (c.formula) clean.formula = c.formula;
          return clean;
        }),
        rows,
        deletedRowIds,
      });
      setHasUnsavedChanges(false);
      setDeletedRowIds([]);
      onToast(`Saved "${tableName.trim()}"`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save table.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTable = async () => {
    if (!confirmDeleteTable) return;
    try {
      await deleteCustomTableCascade(uid, business.id, confirmDeleteTable.id);
      if (selectedTable?.id === confirmDeleteTable.id) {
        onSelectTable(null);
      }
      onToast(`Deleted table "${confirmDeleteTable.name}"`);
      setConfirmDeleteTable(null);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to delete table.', 'error');
    }
  };

  const visibleRows = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) =>
      columns.some((col) => {
        const val =
          col.type === 'formula' && col.formula
            ? evaluateRowFormula(col.formula, columns, row.cells)
            : row.cells[col.id];
        return String(val ?? '').toLowerCase().includes(q);
      })
    );
  }, [rows, columns, filterText]);

  const handleDownloadCsv = () => {
    if (!selectedTable) return;
    const header = columns.map((c) => `"${c.name.replace(/"/g, '""')}"`).join(',');
    const lines = visibleRows.map((row) =>
      columns
        .map((col) => {
          const val =
            col.type === 'formula' && col.formula
              ? evaluateRowFormula(col.formula, columns, row.cells)
              : row.cells[col.id] ?? '';
          return `"${String(val).replace(/"/g, '""')}"`;
        })
        .join(',')
    );
    const csv = [header, ...lines].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${(tableName || 'table').replace(/\s+/g, '_')}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="pb-32">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 px-4 py-3.5 sticky top-0 z-20">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                if (selectedTable) {
                  onSelectTable(null);
                } else {
                  onBack();
                }
              }}
              aria-label="Back"
              className="w-10 h-10 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-lg font-extrabold text-slate-900 truncate">
                {selectedTable ? tableName || selectedTable.name : 'Custom Books & Tables'}
              </h1>
              <p className="text-xs text-slate-500 truncate">
                {business.name}
                {customer ? ` · ${customer.name}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {selectedTable ? (
              <button
                type="button"
                onClick={handleSaveTable}
                disabled={saving}
                className={`px-3.5 py-2 rounded-xl font-bold text-xs inline-flex items-center gap-1.5 shadow-sm cursor-pointer ${
                  hasUnsavedChanges
                    ? 'bg-[#16A34A] hover:bg-[#15803D] text-white'
                    : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                }`}
              >
                <Save className="w-4 h-4" />
                {saving ? 'Saving...' : 'Save Table'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="px-3.5 py-2 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-xs inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Plus className="w-4 h-4" /> New Table
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 pt-4 space-y-4">
        {!selectedTable ? (
          /* Table List View */
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-700 uppercase tracking-wider">
                Saved Registers ({scopedTables.length})
              </h2>
            </div>

            {scopedTables.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
                <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                  <FileSpreadsheet className="w-7 h-7" />
                </div>
                <h3 className="text-base font-bold text-slate-900">Create Your First Custom Table</h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Build daily sales books, stock registers, customer item lists, or supplier ledgers with custom columns and automatic formulas.
                </p>
                <button
                  type="button"
                  onClick={() => setShowCreateModal(true)}
                  className="px-5 py-2.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-sm inline-flex items-center gap-2 cursor-pointer"
                >
                  <Plus className="w-4 h-4" /> Create Custom Table
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {scopedTables.map((tbl) => (
                  <div
                    key={tbl.id}
                    onClick={() => onSelectTable(tbl)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') onSelectTable(tbl);
                    }}
                    className="bg-white hover:bg-emerald-50/40 border border-slate-200 hover:border-emerald-400 rounded-2xl p-4 shadow-sm flex items-center justify-between gap-3 cursor-pointer transition"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                        <FileSpreadsheet className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-bold text-slate-900 truncate">{tbl.name}</h3>
                        <p className="text-xs text-slate-500 truncate">
                          {tbl.columns.map((c) => c.name).join(' · ')}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setConfirmDeleteTable(tbl);
                      }}
                      aria-label={`Delete ${tbl.name}`}
                      className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          /* Full Custom Table Editor (Reference Image 2, Screen 5) */
          <div className="space-y-3">
            {/* Table Title & Description Inline Edit */}
            <div className="bg-white border border-slate-200 rounded-2xl p-3.5 flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between">
              <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={tableName}
                  onChange={(e) => {
                    setTableName(e.target.value);
                    setHasUnsavedChanges(true);
                  }}
                  placeholder="Table Name"
                  className="px-3 py-1.5 rounded-lg border border-slate-200 text-sm font-bold text-slate-900 focus:outline-none focus:border-emerald-600"
                />
                <input
                  type="text"
                  value={tableDesc}
                  onChange={(e) => {
                    setTableDesc(e.target.value);
                    setHasUnsavedChanges(true);
                  }}
                  placeholder="Optional description"
                  className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-600 focus:outline-none focus:border-emerald-600"
                />
              </div>
              {hasUnsavedChanges && (
                <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 px-2.5 py-1 rounded-lg text-center">
                  Unsaved changes
                </span>
              )}
            </div>

            {/* Working Controls Toolbar */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleAddRow}
                className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Row
              </button>
              <button
                type="button"
                onClick={openAddColumnModal}
                className="px-3 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-emerald-700" /> Add Column
              </button>
              <button
                type="button"
                onClick={openFormulaTool}
                className="px-3 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Calculator className="w-3.5 h-3.5 text-emerald-700" /> Formula
              </button>
              <button
                type="button"
                onClick={() => {
                  const firstCol = columns[0];
                  if (firstCol) handleSortByColumn(firstCol.id);
                }}
                className="px-3 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowDownUp className="w-3.5 h-3.5 text-emerald-700" /> Sort
              </button>
              <button
                type="button"
                onClick={() => setShowFilterBar((v) => !v)}
                className={`px-3 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                  showFilterBar
                    ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                    : 'bg-white hover:bg-slate-50 border-slate-300 text-slate-800'
                }`}
              >
                <Filter className="w-3.5 h-3.5 text-emerald-700" /> Filter
              </button>
              <button
                type="button"
                onClick={() => setShowPreviewModal(true)}
                className="px-3 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5 text-emerald-700" /> Preview
              </button>
            </div>

            {showFilterBar && (
              <div className="bg-white border border-emerald-200 rounded-xl p-2.5 flex items-center gap-2">
                <Filter className="w-4 h-4 text-emerald-600 ml-1" />
                <input
                  type="text"
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  placeholder="Filter rows by any value..."
                  className="flex-1 text-sm focus:outline-none"
                />
                {filterText && (
                  <button
                    type="button"
                    onClick={() => setFilterText('')}
                    className="text-xs text-slate-500 hover:text-slate-800 px-2 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            )}

            {/* Editable Spreadsheet Table */}
            <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-emerald-50 border-b border-emerald-200 text-emerald-950 text-xs font-bold">
                      <th className="py-2.5 px-3 w-10 text-center">#</th>
                      {columns.map((col) => (
                        <th key={col.id} className="py-2.5 px-3 min-w-[130px]">
                          <div className="flex items-center justify-between gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleSortByColumn(col.id)}
                              className="text-left font-bold hover:text-emerald-700 truncate cursor-pointer"
                              title="Click to sort"
                            >
                              {col.name}
                              {col.type === 'formula' && (
                                <span className="ml-1 text-[10px] font-semibold text-emerald-700">
                                  (fx)
                                </span>
                              )}
                            </button>
                            <div className="inline-flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => openRenameColumnModal(col)}
                                aria-label={`Rename ${col.name}`}
                                className="p-1 rounded hover:bg-emerald-200/70 text-slate-500 hover:text-emerald-900 cursor-pointer"
                              >
                                <Edit3 className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteColumn(col.id)}
                                aria-label={`Delete column ${col.name}`}
                                className="p-1 rounded hover:bg-red-100 text-slate-400 hover:text-red-600 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        </th>
                      ))}
                      <th className="py-2.5 px-2 w-10" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visibleRows.length === 0 ? (
                      <tr>
                        <td colSpan={columns.length + 2} className="py-8 text-center text-slate-500 text-sm">
                          No rows yet. Click <strong>Add Row</strong> to start entering data.
                        </td>
                      </tr>
                    ) : (
                      visibleRows.map((row, rIdx) => (
                        <tr key={row.id} className="hover:bg-slate-50/70">
                          <td className="py-2 px-3 text-center text-xs text-slate-400 font-medium">
                            {rIdx + 1}
                          </td>
                          {columns.map((col) => {
                            if (col.type === 'formula' && col.formula) {
                              const computed = evaluateRowFormula(col.formula, columns, row.cells);
                              return (
                                <td key={col.id} className="py-2 px-3 font-bold text-emerald-800 bg-emerald-50/30">
                                  {formatCurrency(computed)}
                                </td>
                              );
                            }
                            return (
                              <td key={col.id} className="py-1.5 px-2">
                                <input
                                  type={
                                    col.type === 'number' || col.type === 'currency'
                                      ? 'number'
                                      : col.type === 'date'
                                      ? 'date'
                                      : col.type === 'phone'
                                      ? 'tel'
                                      : 'text'
                                  }
                                  step="any"
                                  value={row.cells[col.id] ?? ''}
                                  onChange={(e) => handleCellChange(row.id, col, e.target.value)}
                                  placeholder={col.name}
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-transparent hover:border-slate-300 focus:border-emerald-600 focus:bg-white bg-transparent text-sm focus:outline-none"
                                />
                              </td>
                            );
                          })}
                          <td className="py-2 px-2 text-right">
                            <button
                              type="button"
                              onClick={() => handleDeleteRow(row)}
                              aria-label="Delete Row"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  {/* Auto-Totals Footer */}
                  {visibleRows.length > 0 && (
                    <tfoot>
                      <tr className="bg-emerald-50/90 border-t-2 border-emerald-200 font-extrabold text-slate-900 text-xs sm:text-sm">
                        <td className="py-3 px-3 text-center text-emerald-800">Σ</td>
                        {columns.map((col, cIdx) => {
                          if (
                            col.type === 'number' ||
                            col.type === 'currency' ||
                            col.type === 'formula'
                          ) {
                            const total = computeColumnTotal(col, columns, visibleRows as never);
                            return (
                              <td key={col.id} className="py-3 px-3 text-emerald-900">
                                {col.type === 'number' ? total : formatCurrency(total)}
                              </td>
                            );
                          }
                          return (
                            <td key={col.id} className="py-3 px-3 text-slate-500">
                              {cIdx === 0 ? 'TOTAL' : ''}
                            </td>
                          );
                        })}
                        <td />
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Create Table Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900">Create Custom Table</h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1.5 rounded-full bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateTable} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Table Name</label>
                <input
                  type="text"
                  value={newTableName}
                  onChange={(e) => setNewTableName(e.target.value)}
                  placeholder="e.g. Daily Sales Register"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Starter Structure</label>
                <div className="space-y-2">
                  {TABLE_TEMPLATES.map((tpl, idx) => (
                    <button
                      key={tpl.label}
                      type="button"
                      onClick={() => setSelectedTemplateIdx(idx)}
                      className={`w-full p-3 rounded-xl border text-left transition cursor-pointer ${
                        selectedTemplateIdx === idx
                          ? 'border-emerald-600 bg-emerald-50/70'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <p className="text-sm font-bold text-slate-900">{tpl.label}</p>
                      <p className="text-xs text-slate-500 mt-0.5">{tpl.description}</p>
                    </button>
                  ))}
                </div>
              </div>
              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-sm cursor-pointer"
              >
                Create Table
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Add / Rename Column Modal */}
      {showColModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white max-w-sm w-full rounded-2xl p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">
                {editingCol ? 'Rename / Edit Column' : 'Add Column'}
              </h3>
              <button
                type="button"
                onClick={() => setShowColModal(false)}
                className="p-1 rounded-full bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveColumnModal} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Column Name *</label>
                <input
                  type="text"
                  value={colNameInput}
                  onChange={(e) => setColNameInput(e.target.value)}
                  placeholder="e.g. Price, Quantity, Notes"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Data Type</label>
                <select
                  value={colTypeInput}
                  onChange={(e) => setColTypeInput(e.target.value as ColumnDataType)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="text">Text</option>
                  <option value="number">Number</option>
                  <option value="currency">Currency (₹)</option>
                  <option value="date">Date</option>
                  <option value="phone">Phone</option>
                  <option value="formula">Formula</option>
                </select>
              </div>
              {colTypeInput === 'formula' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Formula Expression
                  </label>
                  <input
                    type="text"
                    value={colFormulaInput}
                    onChange={(e) => setColFormulaInput(e.target.value)}
                    placeholder="e.g. Quantity * Price"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono"
                  />
                  <p className="text-[11px] text-slate-500 mt-1">
                    Supports +, -, *, /, SUM(A, B), SUBTRACT(A, B), MULTIPLY(A, B), DIVIDE(A, B)
                  </p>
                </div>
              )}
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-[#16A34A] text-white font-bold text-sm cursor-pointer"
              >
                {editingCol ? 'Update Column' : 'Add Column'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Formula Builder Modal */}
      {showFormulaModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white max-w-md w-full rounded-2xl p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">Formula Builder</h3>
              <button
                type="button"
                onClick={() => setShowFormulaModal(false)}
                className="p-1 rounded-full bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleApplyFormula} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Target Column</label>
                <select
                  value={formulaTargetColId}
                  onChange={(e) => setFormulaTargetColId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  {columns.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Formula</label>
                <input
                  type="text"
                  value={formulaExpr}
                  onChange={(e) => setFormulaExpr(e.target.value)}
                  placeholder="e.g. Quantity * Price"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono"
                  required
                />
                <p className="text-[11px] text-slate-500 mt-1.5">
                  Available columns: {columns.map((c) => c.name).join(', ')}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {['Quantity * Price', 'SUM(Amount)', 'SUBTRACT(Total, Paid)', 'DIVIDE(Amount, Quantity)'].map(
                  (preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setFormulaExpr(preset)}
                      className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 text-xs font-mono cursor-pointer hover:bg-emerald-100"
                    >
                      {preset}
                    </button>
                  )
                )}
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-[#16A34A] text-white font-bold text-sm cursor-pointer"
              >
                Apply Formula
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Preview Modal */}
      {showPreviewModal && selectedTable && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white max-w-3xl w-full rounded-2xl p-6 shadow-2xl max-h-[85vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">{tableName}</h3>
                <p className="text-xs text-slate-500">
                  {business.name}
                  {customer ? ` · ${customer.name}` : ''} · {visibleRows.length} rows
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadCsv}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> CSV
                </button>
                <button
                  type="button"
                  onClick={() => setShowPreviewModal(false)}
                  className="p-1.5 rounded-full bg-slate-100 text-slate-500 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-emerald-50 border-b border-emerald-200 text-xs font-bold">
                    {columns.map((col) => (
                      <th key={col.id} className="py-2.5 px-3">
                        {col.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleRows.map((row) => (
                    <tr key={row.id}>
                      {columns.map((col) => {
                        const val =
                          col.type === 'formula' && col.formula
                            ? evaluateRowFormula(col.formula, columns, row.cells)
                            : row.cells[col.id] ?? '';
                        return (
                          <td key={col.id} className="py-2 px-3">
                            {col.type === 'currency' || col.type === 'formula'
                              ? formatCurrency(Number(val) || 0)
                              : String(val)}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete Table */}
      {confirmDeleteTable && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white max-w-sm w-full rounded-2xl p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-slate-900">Delete &ldquo;{confirmDeleteTable.name}&rdquo;?</h3>
            <p className="mt-2 text-sm text-slate-600">
              All columns and rows in this table will be permanently deleted.
            </p>
            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={() => setConfirmDeleteTable(null)}
                className="flex-1 py-2.5 rounded-xl border border-slate-300 text-slate-700 font-semibold text-sm cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteTable}
                className="flex-1 py-2.5 rounded-xl bg-red-600 text-white font-semibold text-sm cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
