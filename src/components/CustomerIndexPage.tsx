import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Columns3,
  Edit3,
  Plus,
  Search,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import {
  createCustomer,
  deleteCustomerCascade,
  makeId,
  updateBusinessCustomerColumns,
  updateCustomerDetails,
} from '../lib/firestoreService';
import { formatCurrency } from '../lib/formulaEngine';
import {
  DEFAULT_CUSTOMER_COLUMNS,
  type Business,
  type ColumnDataType,
  type Customer,
  type CustomerColumnConfig,
} from '../types';

interface CustomerIndexPageProps {
  uid: string;
  business: Business;
  customers: Customer[];
  onBack: () => void;
  onOpenCustomer: (customer: Customer) => void;
  onOpenManageTables: () => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

const COLUMN_TYPES: ColumnDataType[] = ['text', 'number', 'date', 'currency', 'phone'];

export function CustomerIndexPage({
  uid,
  business,
  customers,
  onBack,
  onOpenCustomer,
  onOpenManageTables,
  onToast,
}: CustomerIndexPageProps) {
  const [search, setSearch] = useState('');

  // Add/Edit Customer modal
  const [showCustomerModal, setShowCustomerModal] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [custName, setCustName] = useState('');
  const [custMobile, setCustMobile] = useState('');
  const [custAddress, setCustAddress] = useState('');
  const [custPageNo, setCustPageNo] = useState<number>(business.nextPageNumber || 1);
  const [custCustomFields, setCustCustomFields] = useState<Record<string, string | number>>({});
  const [savingCustomer, setSavingCustomer] = useState(false);

  // Delete confirmation
  const [confirmDeleteCust, setConfirmDeleteCust] = useState<Customer | null>(null);
  const [deletingCust, setDeletingCust] = useState(false);

  // Customize Columns modal
  const [showColumnsModal, setShowColumnsModal] = useState(false);
  const [draftColumns, setDraftColumns] = useState<CustomerColumnConfig[]>([]);
  const [newColName, setNewColName] = useState('');
  const [newColType, setNewColType] = useState<ColumnDataType>('text');
  const [savingColumns, setSavingColumns] = useState(false);

  const columns: CustomerColumnConfig[] = useMemo(() => {
    return business.customerColumns && business.customerColumns.length > 0
      ? business.customerColumns
      : DEFAULT_CUSTOMER_COLUMNS;
  }, [business.customerColumns]);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter((c) => {
      if (c.name.toLowerCase().includes(q)) return true;
      if (c.mobile.toLowerCase().includes(q)) return true;
      if (String(c.pageNumber).includes(q)) return true;
      return Object.values(c.customFields || {}).some((val) =>
        String(val).toLowerCase().includes(q)
      );
    });
  }, [customers, search]);

  const openAddCustomer = () => {
    setEditingCustomer(null);
    setCustName('');
    setCustMobile('');
    setCustAddress('');
    const maxExistingPage = customers.reduce((max, c) => Math.max(max, c.pageNumber), 0);
    setCustPageNo(Math.max(business.nextPageNumber || 1, maxExistingPage + 1));
    setCustCustomFields({});
    setShowCustomerModal(true);
  };

  const openEditCustomer = (cust: Customer, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingCustomer(cust);
    setCustName(cust.name);
    setCustMobile(cust.mobile || '');
    setCustAddress(cust.address || '');
    setCustPageNo(cust.pageNumber);
    setCustCustomFields({ ...(cust.customFields || {}) });
    setShowCustomerModal(true);
  };

  const handleSaveCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = custName.trim();
    const cleanMobile = custMobile.trim();
    if (!cleanName) {
      onToast('Customer Name is required.', 'error');
      return;
    }

    // Prevent duplicate creation
    const duplicate = customers.find(
      (c) =>
        c.id !== editingCustomer?.id &&
        c.name.trim().toLowerCase() === cleanName.toLowerCase() &&
        (cleanMobile === '' || c.mobile.trim() === cleanMobile)
    );
    if (duplicate) {
      onToast(
        `Customer "${duplicate.name}" already exists on Page #${duplicate.pageNumber}.`,
        'error'
      );
      return;
    }

    const pageConflict = customers.find(
      (c) => c.id !== editingCustomer?.id && c.pageNumber === Number(custPageNo)
    );
    if (pageConflict) {
      onToast(`Page No. ${custPageNo} is already assigned to ${pageConflict.name}.`, 'error');
      return;
    }

    setSavingCustomer(true);
    try {
      if (editingCustomer) {
        await updateCustomerDetails(uid, business.id, editingCustomer.id, {
          name: cleanName,
          mobile: cleanMobile,
          address: custAddress.trim(),
          pageNumber: Number(custPageNo) || editingCustomer.pageNumber,
          customFields: custCustomFields,
        });
        onToast(`Updated customer "${cleanName}"`);
      } else {
        const created = await createCustomer(uid, business.id, {
          name: cleanName,
          mobile: cleanMobile,
          address: custAddress.trim(),
          pageNumber: Number(custPageNo),
          customFields: custCustomFields,
        });
        onToast(`Added "${created.name}" on Page #${created.pageNumber}`);
      }
      setShowCustomerModal(false);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save customer.', 'error');
    } finally {
      setSavingCustomer(false);
    }
  };

  const handleDeleteCustomer = async () => {
    if (!confirmDeleteCust) return;
    setDeletingCust(true);
    try {
      await deleteCustomerCascade(uid, business.id, confirmDeleteCust.id);
      onToast(`Deleted customer "${confirmDeleteCust.name}"`);
      setConfirmDeleteCust(null);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setDeletingCust(false);
    }
  };

  const openColumnsModal = () => {
    setDraftColumns(columns.map((c) => ({ ...c })));
    setNewColName('');
    setNewColType('text');
    setShowColumnsModal(true);
  };

  const handleAddDraftColumn = () => {
    const label = newColName.trim();
    if (!label) return;
    setDraftColumns((prev) => [
      ...prev,
      { id: makeId('col'), label, type: newColType, locked: false },
    ]);
    setNewColName('');
  };

  const moveDraftCol = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= draftColumns.length) return;
    setDraftColumns((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const handleSaveColumns = async () => {
    if (draftColumns.length === 0) {
      onToast('At least one column is required.', 'error');
      return;
    }
    setSavingColumns(true);
    try {
      await updateBusinessCustomerColumns(uid, business.id, draftColumns);
      onToast('Customer columns saved.');
      setShowColumnsModal(false);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update columns.', 'error');
    } finally {
      setSavingColumns(false);
    }
  };

  const customCols = columns.filter((c) => !['name', 'mobile', 'pageNumber'].includes(c.id));

  const renderCellValue = (cust: Customer, col: CustomerColumnConfig) => {
    if (col.id === 'name') {
      return <span className="font-bold text-slate-900">{cust.name}</span>;
    }
    if (col.id === 'mobile') {
      return <span className="text-slate-600">{cust.mobile || '—'}</span>;
    }
    if (col.id === 'pageNumber') {
      return (
        <span className="inline-flex items-center justify-center px-2.5 py-0.5 rounded-lg bg-emerald-100 text-emerald-800 font-bold text-xs">
          {cust.pageNumber}
        </span>
      );
    }
    const raw = cust.customFields?.[col.id];
    if (raw === undefined || raw === '') return <span className="text-slate-400">—</span>;
    if (col.type === 'currency') return formatCurrency(Number(raw) || 0);
    return String(raw);
  };

  return (
    <div className="pb-32">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 px-4 py-3.5 sticky top-0 z-20">
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to Business Dashboard"
              className="w-10 h-10 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-lg font-extrabold text-slate-900 truncate">Customer Index</h1>
              <p className="text-xs text-slate-500 truncate">{business.name}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={openAddCustomer}
            aria-label="Add Customer"
            className="w-10 h-10 rounded-full bg-[#16A34A] hover:bg-[#15803D] text-white flex items-center justify-center shadow-md transition cursor-pointer shrink-0"
          >
            <Plus className="w-5 h-5" />
          </button>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 pt-4 space-y-4">
        {/* Search & Action Buttons */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Customer by name, mobile, or page no..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-slate-300 text-sm focus:outline-none focus:border-emerald-600"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openColumnsModal}
              className="flex-1 sm:flex-initial px-3.5 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Columns3 className="w-4 h-4 text-emerald-700" />
              Customize Columns
            </button>
            <button
              type="button"
              onClick={onOpenManageTables}
              className="flex-1 sm:flex-initial px-3.5 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Table2 className="w-4 h-4 text-emerald-700" />
              Manage Tables
            </button>
          </div>
        </div>

        {/* Customer Index Table */}
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-emerald-50/80 border-b border-emerald-100 text-emerald-950 text-xs font-bold uppercase tracking-wider">
                  <th className="py-3 px-3.5 w-10">#</th>
                  {columns.map((col) => (
                    <th key={col.id} className="py-3 px-3.5 whitespace-nowrap">
                      {col.label}
                    </th>
                  ))}
                  <th className="py-3 px-3.5 whitespace-nowrap text-right">Baki</th>
                  <th className="py-3 px-3 text-right w-20">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCustomers.length === 0 ? (
                  <tr>
                    <td colSpan={columns.length + 3} className="py-10 px-4 text-center text-slate-500">
                      {customers.length === 0 ? (
                        <div className="space-y-2">
                          <p className="font-medium text-slate-700">No customers in {business.name} yet.</p>
                          <button
                            type="button"
                            onClick={openAddCustomer}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                          >
                            <Plus className="w-4 h-4" /> Add First Customer
                          </button>
                        </div>
                      ) : (
                        'No customers matched your search.'
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredCustomers.map((cust, index) => (
                    <tr
                      key={cust.id}
                      onClick={() => onOpenCustomer(cust)}
                      className="hover:bg-emerald-50/50 transition cursor-pointer"
                    >
                      <td className="py-3.5 px-3.5 text-slate-400 font-medium">{index + 1}</td>
                      {columns.map((col) => (
                        <td key={col.id} className="py-3.5 px-3.5 whitespace-nowrap">
                          {renderCellValue(cust, col)}
                        </td>
                      ))}
                      <td className="py-3.5 px-3.5 text-right whitespace-nowrap font-bold">
                        <span className={cust.totalBaki > 0 ? 'text-amber-700' : 'text-emerald-700'}>
                          {formatCurrency(cust.totalBaki || 0)}
                        </span>
                      </td>
                      <td className="py-3.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={(e) => openEditCustomer(cust, e)}
                            aria-label={`Edit ${cust.name}`}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setConfirmDeleteCust(cust);
                            }}
                            aria-label={`Delete ${cust.name}`}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>

      {/* Add / Edit Customer Modal */}
      {showCustomerModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900">
                {editingCustomer ? 'Edit Customer' : 'Add Customer'}
              </h2>
              <button
                type="button"
                onClick={() => setShowCustomerModal(false)}
                className="p-1.5 rounded-full bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCustomer} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Customer Name *</label>
                <input
                  type="text"
                  value={custName}
                  onChange={(e) => setCustName(e.target.value)}
                  placeholder="e.g. Siddu"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-emerald-600"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Mobile Number</label>
                  <input
                    type="tel"
                    value={custMobile}
                    onChange={(e) => setCustMobile(e.target.value)}
                    placeholder="9876543210"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Account Page No.</label>
                  <input
                    type="number"
                    min={1}
                    value={custPageNo}
                    onChange={(e) => setCustPageNo(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-emerald-50/40 font-semibold focus:outline-none focus:border-emerald-600"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Address (Optional)</label>
                <input
                  type="text"
                  value={custAddress}
                  onChange={(e) => setCustAddress(e.target.value)}
                  placeholder="Village, street, or area"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-emerald-600"
                />
              </div>

              {customCols.map((col) => (
                <div key={col.id}>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">{col.label}</label>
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
                    value={custCustomFields[col.id] ?? ''}
                    onChange={(e) =>
                      setCustCustomFields((prev) => ({
                        ...prev,
                        [col.id]:
                          col.type === 'number' || col.type === 'currency'
                            ? Number(e.target.value)
                            : e.target.value,
                      }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-emerald-600"
                  />
                </div>
              ))}

              <button
                type="submit"
                disabled={savingCustomer}
                className="w-full py-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-60 text-white font-bold text-sm shadow-md cursor-pointer"
              >
                {savingCustomer ? 'Saving...' : 'Save Customer'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Customize Columns Modal */}
      {showColumnsModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900">Customize Index Columns</h2>
              <button
                type="button"
                onClick={() => setShowColumnsModal(false)}
                className="p-1.5 rounded-full bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2.5 mb-5">
              {draftColumns.map((col, idx) => (
                <div
                  key={col.id}
                  className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50/70"
                >
                  <input
                    type="text"
                    value={col.label}
                    onChange={(e) =>
                      setDraftColumns((prev) =>
                        prev.map((c, i) => (i === idx ? { ...c, label: e.target.value } : c))
                      )
                    }
                    className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-sm font-medium"
                  />
                  <select
                    value={col.type}
                    disabled={col.locked}
                    onChange={(e) =>
                      setDraftColumns((prev) =>
                        prev.map((c, i) =>
                          i === idx ? { ...c, type: e.target.value as ColumnDataType } : c
                        )
                      )
                    }
                    className="px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                  >
                    {COLUMN_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => moveDraftCol(idx, -1)}
                    disabled={idx === 0}
                    className="p-1.5 rounded-lg hover:bg-slate-200 disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveDraftCol(idx, 1)}
                    disabled={idx === draftColumns.length - 1}
                    className="p-1.5 rounded-lg hover:bg-slate-200 disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                  {!col.locked && (
                    <button
                      type="button"
                      onClick={() =>
                        setDraftColumns((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 mb-5 space-y-2.5">
              <p className="text-xs font-bold text-emerald-900">Add New Column</p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newColName}
                  onChange={(e) => setNewColName(e.target.value)}
                  placeholder="Column name (e.g. Village, GSTIN)"
                  className="flex-1 px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                />
                <select
                  value={newColType}
                  onChange={(e) => setNewColType(e.target.value as ColumnDataType)}
                  className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                >
                  {COLUMN_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleAddDraftColumn}
                  className="px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                >
                  Add
                </button>
              </div>
            </div>

            <button
              type="button"
              disabled={savingColumns}
              onClick={handleSaveColumns}
              className="w-full py-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-sm cursor-pointer"
            >
              {savingColumns ? 'Saving...' : 'Save Column Configuration'}
            </button>
          </div>
        </div>
      )}

      {/* Delete Customer Confirmation */}
      {confirmDeleteCust && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white max-w-sm w-full rounded-2xl p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-slate-900">Delete &ldquo;{confirmDeleteCust.name}&rdquo;?</h3>
            <p className="mt-2 text-sm text-slate-600">
              All transactions and customer tables for Page #{confirmDeleteCust.pageNumber} will be removed.
            </p>
            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={() => setConfirmDeleteCust(null)}
                className="flex-1 py-2.5 rounded-xl border border-slate-300 text-slate-700 font-semibold text-sm cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingCust}
                onClick={handleDeleteCustomer}
                className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold text-sm cursor-pointer"
              >
                {deletingCust ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
