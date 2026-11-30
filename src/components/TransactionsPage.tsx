import React, { useMemo, useState } from 'react';
import { ArrowLeft, Plus, Search, Trash2, X } from 'lucide-react';
import { addTransaction, deleteTransactionRecord } from '../lib/firestoreService';
import { formatCurrency, formatDisplayDate, getTodayIsoDate } from '../lib/formulaEngine';
import type { Business, Customer, TransactionRecord, TransactionType } from '../types';

interface TransactionsPageProps {
  uid: string;
  business: Business;
  customers: Customer[];
  transactions: TransactionRecord[];
  onBack: () => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

export function TransactionsPage({
  uid,
  business,
  customers,
  transactions,
  onBack,
  onToast,
}: TransactionsPageProps) {
  const [filterType, setFilterType] = useState<'all' | TransactionType>('all');
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);

  const [type, setType] = useState<TransactionType>('sale');
  const [customerId, setCustomerId] = useState('');
  const [date, setDate] = useState(getTodayIsoDate());
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((t) => {
      if (filterType !== 'all' && t.type !== filterType) return false;
      if (!q) return true;
      return (
        t.description.toLowerCase().includes(q) ||
        t.customerName.toLowerCase().includes(q) ||
        t.date.includes(q)
      );
    });
  }, [transactions, filterType, search]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(amount);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      onToast('Enter an amount greater than 0.', 'error');
      return;
    }
    if ((type === 'credit' || type === 'payment') && !customerId) {
      onToast('Select a customer for Credit or Payment entries.', 'error');
      return;
    }
    const cust = customers.find((c) => c.id === customerId);
    setSaving(true);
    try {
      await addTransaction(uid, business.id, {
        customerId: cust?.id || '',
        customerName: cust?.name || '',
        date: date || getTodayIsoDate(),
        description:
          description.trim() ||
          (type === 'sale'
            ? 'Cash Sale'
            : type === 'expense'
            ? 'Expense'
            : type === 'credit'
            ? 'Stock / Credit'
            : 'Payment Received'),
        type,
        amount: numeric,
      });
      onToast('Transaction recorded.');
      setAmount('');
      setDescription('');
      setShowAdd(false);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (tx: TransactionRecord) => {
    try {
      await deleteTransactionRecord(uid, business.id, tx.id, tx.customerId || undefined);
      onToast('Transaction removed.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Delete failed.', 'error');
    }
  };

  return (
    <div className="pb-32">
      <header className="bg-white border-b border-slate-200 px-4 py-3.5 sticky top-0 z-20">
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="w-10 h-10 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-lg font-extrabold text-slate-900 truncate">Transactions</h1>
              <p className="text-xs text-slate-500 truncate">{business.name} · Sales &amp; Payments</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="px-3.5 py-2 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Add Entry
          </button>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 pt-4 space-y-4">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by customer, description, or date..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-slate-300 text-sm"
            />
          </div>
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {(['all', 'sale', 'credit', 'payment', 'expense'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setFilterType(t)}
                className={`px-3 py-2 rounded-xl text-xs font-bold capitalize whitespace-nowrap cursor-pointer ${
                  filterType === t
                    ? 'bg-emerald-600 text-white'
                    : 'bg-white border border-slate-300 text-slate-700'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-emerald-50/80 border-b border-emerald-100 text-xs font-bold uppercase text-emerald-950">
                  <th className="py-3 px-3.5">Date</th>
                  <th className="py-3 px-3.5">Party / Type</th>
                  <th className="py-3 px-3.5">Description</th>
                  <th className="py-3 px-3.5 text-right">Amount</th>
                  <th className="py-3 px-2 w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-500">
                      No transactions recorded yet.
                    </td>
                  </tr>
                ) : (
                  filtered.map((tx) => (
                    <tr key={tx.id} className="hover:bg-slate-50/60">
                      <td className="py-3 px-3.5 whitespace-nowrap text-xs text-slate-600">
                        {formatDisplayDate(tx.date)}
                      </td>
                      <td className="py-3 px-3.5 whitespace-nowrap">
                        <span className="font-semibold text-slate-900 block">
                          {tx.customerName || 'Walk-in / Business'}
                        </span>
                        <span className="text-[11px] uppercase font-bold text-slate-500">{tx.type}</span>
                      </td>
                      <td className="py-3 px-3.5 text-slate-700">{tx.description}</td>
                      <td
                        className={`py-3 px-3.5 whitespace-nowrap text-right font-bold ${
                          tx.type === 'payment' || tx.type === 'sale'
                            ? 'text-emerald-700'
                            : tx.type === 'expense'
                            ? 'text-red-600'
                            : 'text-amber-700'
                        }`}
                      >
                        {tx.type === 'expense' ? `-${formatCurrency(tx.amount)}` : formatCurrency(tx.amount)}
                      </td>
                      <td className="py-3 px-2 text-right">
                        <button
                          type="button"
                          onClick={() => handleDelete(tx)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>

      {showAdd && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900">Record Transaction</h2>
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="p-1.5 rounded-full bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAdd} className="space-y-3.5">
              <div className="grid grid-cols-4 gap-1.5">
                {(['sale', 'credit', 'payment', 'expense'] as TransactionType[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setType(t)}
                    className={`py-2 rounded-xl border text-xs font-bold capitalize cursor-pointer ${
                      type === t
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>

              {(type === 'credit' || type === 'payment') && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Customer *</label>
                  <select
                    value={customerId}
                    onChange={(e) => setCustomerId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                    required
                  >
                    <option value="">Select customer...</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} (Page #{c.pageNumber})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Amount (₹) *</label>
                  <input
                    type="number"
                    min="0.01"
                    step="any"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="500"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-bold"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Date</label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Details or item name"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full py-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-sm cursor-pointer"
              >
                {saving ? 'Saving...' : 'Save Transaction'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
