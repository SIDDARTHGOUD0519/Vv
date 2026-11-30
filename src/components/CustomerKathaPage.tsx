import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Edit3,
  FileSpreadsheet,
  MapPin,
  Mic,
  Phone,
  Plus,
  Send,
  Trash2,
  User,
  X,
} from 'lucide-react';
import {
  addTransaction,
  deleteCustomerCascade,
  deleteTransactionRecord,
  updateCustomerDetails,
} from '../lib/firestoreService';
import { formatCurrency, formatDisplayDate, getTodayIsoDate } from '../lib/formulaEngine';
import type {
  Business,
  Customer,
  CustomTable,
  TransactionRecord,
  TransactionType,
} from '../types';

interface CustomerKathaPageProps {
  uid: string;
  business: Business;
  customer: Customer;
  transactions: TransactionRecord[];
  customerTables: CustomTable[];
  onBack: () => void;
  onOpenTableBuilder: (table?: CustomTable) => void;
  onExecuteVoiceCommand: (text: string) => Promise<void>;
  onStartVoiceRecording: () => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

type KathaTab = 'transactions' | 'tables' | 'details';

export function CustomerKathaPage({
  uid,
  business,
  customer,
  transactions,
  customerTables,
  onBack,
  onOpenTableBuilder,
  onExecuteVoiceCommand,
  onStartVoiceRecording,
  onToast,
}: CustomerKathaPageProps) {
  const [activeTab, setActiveTab] = useState<KathaTab>('transactions');

  // Add Entry Modal
  const [showEntryModal, setShowEntryModal] = useState(false);
  const [entryMode, setEntryMode] = useState<'manual' | 'voice_text'>('manual');
  const [txType, setTxType] = useState<'credit' | 'payment'>('credit');
  const [txDate, setTxDate] = useState(getTodayIsoDate());
  const [txDesc, setTxDesc] = useState('');
  const [txAmount, setTxAmount] = useState('');
  const [savingTx, setSavingTx] = useState(false);
  const [voiceTextCmd, setVoiceTextCmd] = useState('');
  const [runningVoiceCmd, setRunningVoiceCmd] = useState(false);

  // Edit customer state (Details tab & Edit modal)
  const [editName, setEditName] = useState(customer.name);
  const [editMobile, setEditMobile] = useState(customer.mobile || '');
  const [editAddress, setEditAddress] = useState(customer.address || '');
  const [editPageNo, setEditPageNo] = useState(customer.pageNumber);
  const [savingDetails, setSavingDetails] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const customerTransactions = useMemo(() => {
    const filtered = transactions.filter((t) => t.customerId === customer.id);
    // Chronological ascending order for running balance calculation
    const sorted = [...filtered].sort((a, b) => {
      const dateCmp = a.date.localeCompare(b.date);
      if (dateCmp !== 0) return dateCmp;
      const aSec = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
      const bSec = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
      return aSec - bSec;
    });

    let running = 0;
    return sorted.map((t) => {
      if (t.type === 'credit') running += t.amount;
      else if (t.type === 'payment') running -= t.amount;
      return {
        ...t,
        runningBalance: Number(running.toFixed(2)),
      };
    });
  }, [transactions, customer.id]);

  const computedTotalBaki = useMemo(() => {
    if (customerTransactions.length === 0) return 0;
    return customerTransactions[customerTransactions.length - 1].runningBalance;
  }, [customerTransactions]);

  const handleAddManualEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(txAmount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      onToast('Enter a valid amount greater than 0.', 'error');
      return;
    }
    const desc = txDesc.trim() || (txType === 'credit' ? 'Stock' : 'Payment');
    setSavingTx(true);
    try {
      await addTransaction(uid, business.id, {
        customerId: customer.id,
        customerName: customer.name,
        date: txDate || getTodayIsoDate(),
        description: desc,
        type: txType as TransactionType,
        amount: numericAmount,
      });
      onToast(`${txType === 'credit' ? 'Added credit' : 'Recorded payment'} of ${formatCurrency(numericAmount)}`);
      setTxDesc('');
      setTxAmount('');
      setShowEntryModal(false);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to add entry.', 'error');
    } finally {
      setSavingTx(false);
    }
  };

  const handleRunTextCommand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voiceTextCmd.trim()) return;
    setRunningVoiceCmd(true);
    try {
      await onExecuteVoiceCommand(voiceTextCmd.trim());
      setVoiceTextCmd('');
      setShowEntryModal(false);
    } finally {
      setRunningVoiceCmd(false);
    }
  };

  const handleDeleteTx = async (tx: TransactionRecord) => {
    try {
      await deleteTransactionRecord(uid, business.id, tx.id, customer.id);
      onToast('Transaction deleted.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Delete failed.', 'error');
    }
  };

  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editName.trim()) {
      onToast('Customer Name is required.', 'error');
      return;
    }
    setSavingDetails(true);
    try {
      await updateCustomerDetails(uid, business.id, customer.id, {
        name: editName.trim(),
        mobile: editMobile.trim(),
        address: editAddress.trim(),
        pageNumber: Number(editPageNo) || customer.pageNumber,
        customFields: customer.customFields || {},
      });
      onToast('Customer details updated.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Update failed.', 'error');
    } finally {
      setSavingDetails(false);
    }
  };

  const handleDeleteCustomer = async () => {
    try {
      await deleteCustomerCascade(uid, business.id, customer.id);
      onToast(`Deleted "${customer.name}"`);
      onBack();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to delete customer.', 'error');
    }
  };

  return (
    <div className="pb-32">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 px-4 py-3.5 sticky top-0 z-20">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to Customer Index"
              className="w-10 h-10 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-lg font-extrabold text-slate-900 truncate">{customer.name}</h1>
              <p className="text-xs text-slate-500 truncate">{business.name} · Katha</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab('details')}
            aria-label="Edit Customer"
            className="w-10 h-10 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-700 flex items-center justify-center transition cursor-pointer shrink-0"
          >
            <Edit3 className="w-5 h-5" />
          </button>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 pt-4 space-y-4">
        {/* Customer Information Card */}
        <section className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
            <User className="w-7 h-7" />
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <h2 className="text-base font-bold text-slate-900 truncate">{customer.name}</h2>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1">
                <Phone className="w-3.5 h-3.5 text-emerald-700" />
                {customer.mobile || 'No mobile'}
              </span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-emerald-700" />
                {customer.address || 'No address'}
              </span>
            </div>
          </div>
        </section>

        {/* Green Account Summary Cards */}
        <section className="grid grid-cols-2 gap-3">
          <div className="bg-gradient-to-br from-[#15803D] to-[#16A34A] text-white rounded-2xl p-4 shadow-sm">
            <p className="text-xs text-emerald-100 font-medium">Account Page Number</p>
            <p className="mt-1 text-2xl font-extrabold">Page #{customer.pageNumber}</p>
          </div>
          <div className="bg-gradient-to-br from-[#166534] to-[#15803D] text-white rounded-2xl p-4 shadow-sm">
            <p className="text-xs text-emerald-100 font-medium">Total Baki</p>
            <p className="mt-1 text-2xl font-extrabold">{formatCurrency(computedTotalBaki)}</p>
          </div>
        </section>

        {/* Three Tabs */}
        <div className="bg-slate-200/70 p-1 rounded-xl grid grid-cols-3 gap-1">
          {(['transactions', 'tables', 'details'] as KathaTab[]).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`py-2 rounded-lg text-xs sm:text-sm font-bold capitalize transition cursor-pointer ${
                activeTab === tab
                  ? 'bg-white text-emerald-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        {/* Tab 1: Transactions */}
        {activeTab === 'transactions' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-800">Katha Entries</h3>
              <button
                type="button"
                onClick={() => {
                  setEntryMode('manual');
                  setShowEntryModal(true);
                }}
                className="px-3.5 py-2 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add Entry (Voice/Text)
              </button>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-emerald-50/80 border-b border-emerald-100 text-emerald-950 text-xs font-bold uppercase">
                      <th className="py-3 px-3.5">Date</th>
                      <th className="py-3 px-3.5">Description</th>
                      <th className="py-3 px-3.5 text-right">Amount</th>
                      <th className="py-3 px-3.5 text-right">Balance</th>
                      <th className="py-3 px-2 w-10" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {customerTransactions.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 px-4 text-center text-slate-500 text-sm">
                          No entries yet. Tap <strong>Add Entry (Voice/Text)</strong> or say &ldquo;Add 500 rupees stock to {customer.name}&rdquo;.
                        </td>
                      </tr>
                    ) : (
                      customerTransactions.map((tx) => {
                        const isPayment = tx.type === 'payment';
                        return (
                          <tr key={tx.id} className="hover:bg-slate-50/70">
                            <td className="py-3 px-3.5 whitespace-nowrap text-xs text-slate-600">
                              {formatDisplayDate(tx.date)}
                            </td>
                            <td className="py-3 px-3.5 font-medium text-slate-800">
                              {tx.description}
                            </td>
                            <td
                              className={`py-3 px-3.5 whitespace-nowrap text-right font-bold ${
                                isPayment ? 'text-emerald-700' : 'text-amber-700'
                              }`}
                            >
                              {isPayment ? `-${formatCurrency(tx.amount)}` : formatCurrency(tx.amount)}
                            </td>
                            <td className="py-3 px-3.5 whitespace-nowrap text-right font-semibold text-slate-700">
                              {formatCurrency(tx.runningBalance)}
                            </td>
                            <td className="py-3 px-2 text-right">
                              <button
                                type="button"
                                onClick={() => handleDeleteTx(tx)}
                                aria-label="Delete entry"
                                className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                  <tfoot>
                    <tr className="bg-emerald-50 border-t-2 border-emerald-200 font-extrabold text-slate-900">
                      <td className="py-3 px-3.5" />
                      <td className="py-3 px-3.5">Balance</td>
                      <td className="py-3 px-3.5 text-right text-emerald-800" colSpan={2}>
                        {formatCurrency(computedTotalBaki)}
                      </td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Tables */}
        {activeTab === 'tables' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-800">
                Custom Tables for {customer.name}
              </h3>
              <button
                type="button"
                onClick={() => onOpenTableBuilder(undefined)}
                className="px-3.5 py-2 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> New Table
              </button>
            </div>

            {customerTables.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center text-sm text-slate-500">
                No custom tables for {customer.name} yet. Create a custom register for items, deliveries, or credit notes.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {customerTables.map((tbl) => (
                  <button
                    key={tbl.id}
                    type="button"
                    onClick={() => onOpenTableBuilder(tbl)}
                    className="bg-white hover:bg-emerald-50/50 border border-slate-200 hover:border-emerald-400 rounded-2xl p-4 text-left flex items-center gap-3 cursor-pointer"
                  >
                    <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                      <FileSpreadsheet className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 truncate">{tbl.name}</p>
                      <p className="text-xs text-slate-500 truncate">
                        {tbl.columns.length} columns
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Details */}
        {activeTab === 'details' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
            <form onSubmit={handleSaveDetails} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Customer Name</label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Mobile Number</label>
                  <input
                    type="tel"
                    value={editMobile}
                    onChange={(e) => setEditMobile(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Account Page No.</label>
                  <input
                    type="number"
                    min={1}
                    value={editPageNo}
                    onChange={(e) => setEditPageNo(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Address</label>
                <input
                  type="text"
                  value={editAddress}
                  onChange={(e) => setEditAddress(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={savingDetails}
                className="w-full py-2.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-sm cursor-pointer"
              >
                {savingDetails ? 'Saving...' : 'Save Customer Details'}
              </button>
            </form>

            <div className="pt-4 border-t border-slate-200">
              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="w-full py-2.5 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 font-semibold text-sm cursor-pointer"
                >
                  Delete Customer Account
                </button>
              ) : (
                <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 space-y-3">
                  <p className="text-xs text-red-800 font-medium">
                    Confirm permanently deleting {customer.name} and all their entries?
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="flex-1 py-2 rounded-lg bg-white border border-slate-300 text-xs font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleDeleteCustomer}
                      className="flex-1 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      Confirm Delete
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Add Entry (Voice/Text) Modal */}
      {showEntryModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900">Add Entry — {customer.name}</h2>
              <button
                type="button"
                onClick={() => setShowEntryModal(false)}
                className="p-1.5 rounded-full bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl mb-4">
              <button
                type="button"
                onClick={() => setEntryMode('manual')}
                className={`py-2 rounded-lg text-xs font-bold cursor-pointer ${
                  entryMode === 'manual' ? 'bg-white text-emerald-800 shadow-xs' : 'text-slate-600'
                }`}
              >
                Manual Entry
              </button>
              <button
                type="button"
                onClick={() => setEntryMode('voice_text')}
                className={`py-2 rounded-lg text-xs font-bold cursor-pointer ${
                  entryMode === 'voice_text' ? 'bg-white text-emerald-800 shadow-xs' : 'text-slate-600'
                }`}
              >
                Voice / Natural Text
              </button>
            </div>

            {entryMode === 'manual' ? (
              <form onSubmit={handleAddManualEntry} className="space-y-3.5">
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setTxType('credit')}
                    className={`py-2.5 rounded-xl border text-xs font-bold cursor-pointer ${
                      txType === 'credit'
                        ? 'border-amber-500 bg-amber-50 text-amber-900'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    Credit / Stock (+Baki)
                  </button>
                  <button
                    type="button"
                    onClick={() => setTxType('payment')}
                    className={`py-2.5 rounded-xl border text-xs font-bold cursor-pointer ${
                      txType === 'payment'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    Payment Received (-Baki)
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Amount (₹) *</label>
                    <input
                      type="number"
                      min="0.01"
                      step="any"
                      value={txAmount}
                      onChange={(e) => setTxAmount(e.target.value)}
                      placeholder="500"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-bold"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Date</label>
                    <input
                      type="date"
                      value={txDate}
                      onChange={(e) => setTxDate(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
                  <input
                    type="text"
                    value={txDesc}
                    onChange={(e) => setTxDesc(e.target.value)}
                    placeholder={txType === 'credit' ? 'e.g. Stock, Rice bags' : 'e.g. Cash Payment, UPI'}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingTx}
                  className="w-full py-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-sm cursor-pointer"
                >
                  {savingTx ? 'Saving...' : 'Save Entry'}
                </button>
              </form>
            ) : (
              <div className="space-y-4">
                <button
                  type="button"
                  onClick={() => {
                    setShowEntryModal(false);
                    onStartVoiceRecording();
                  }}
                  className="w-full py-4 rounded-2xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 font-bold text-sm flex flex-col items-center gap-2 cursor-pointer"
                >
                  <div className="w-12 h-12 rounded-full bg-[#16A34A] text-white flex items-center justify-center shadow">
                    <Mic className="w-6 h-6" />
                  </div>
                  <span>Speak Command (Telugu / English / Hindi)</span>
                </button>

                <form onSubmit={handleRunTextCommand} className="space-y-2.5">
                  <label className="block text-xs font-semibold text-slate-600">
                    Or type a natural command:
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={voiceTextCmd}
                      onChange={(e) => setVoiceTextCmd(e.target.value)}
                      placeholder={`e.g. Add 500 rupees stock to ${customer.name}`}
                      className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                    />
                    <button
                      type="submit"
                      disabled={runningVoiceCmd}
                      className="px-4 py-2.5 rounded-xl bg-[#16A34A] text-white font-bold text-sm inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
