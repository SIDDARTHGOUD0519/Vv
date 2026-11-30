import React, { useMemo } from 'react';
import { ArrowLeft, Download, IndianRupee, TrendingDown, TrendingUp, Users } from 'lucide-react';
import { formatCurrency, getTodayIsoDate } from '../lib/formulaEngine';
import type { Business, Customer, CustomTable, TransactionRecord } from '../types';

interface ReportsPageProps {
  business: Business | null;
  businesses: Business[];
  customers: Customer[];
  transactions: TransactionRecord[];
  tables: CustomTable[];
  onBack: () => void;
  onSelectBusiness: (biz: Business) => void;
}

export function ReportsPage({
  business,
  businesses,
  customers,
  transactions,
  tables,
  onBack,
  onSelectBusiness,
}: ReportsPageProps) {
  const today = getTodayIsoDate();

  const metrics = useMemo(() => {
    const totalBaki = customers.reduce((s, c) => s + (Number(c.totalBaki) || 0), 0);
    const totalCredit = transactions
      .filter((t) => t.type === 'credit')
      .reduce((s, t) => s + t.amount, 0);
    const totalPayments = transactions
      .filter((t) => t.type === 'payment')
      .reduce((s, t) => s + t.amount, 0);
    const totalCashSales = transactions
      .filter((t) => t.type === 'sale')
      .reduce((s, t) => s + t.amount, 0);
    const totalExpenses = transactions
      .filter((t) => t.type === 'expense')
      .reduce((s, t) => s + t.amount, 0);
    const todaySales = transactions
      .filter((t) => t.date === today && (t.type === 'sale' || t.type === 'credit'))
      .reduce((s, t) => s + t.amount, 0);

    const topBakiCustomers = [...customers]
      .filter((c) => c.totalBaki > 0)
      .sort((a, b) => b.totalBaki - a.totalBaki)
      .slice(0, 8);

    return {
      totalBaki,
      totalCredit,
      totalPayments,
      totalCashSales,
      totalExpenses,
      todaySales,
      topBakiCustomers,
    };
  }, [customers, transactions, today]);

  const exportCsv = () => {
    const rows = [
      ['Date', 'Customer', 'Type', 'Description', 'Amount'],
      ...transactions.map((t) => [
        t.date,
        t.customerName || 'Business',
        t.type,
        t.description,
        String(t.amount),
      ]),
    ];
    const csv = rows.map((r) => r.map((v) => `"${v.replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(business?.name || 'vaanikhata').replace(/\s+/g, '_')}_report.csv`;
    a.click();
    URL.revokeObjectURL(url);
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
              <h1 className="text-lg font-extrabold text-slate-900 truncate">Reports &amp; Analytics</h1>
              <p className="text-xs text-slate-500 truncate">
                {business ? business.name : 'Select a business to inspect analytics'}
              </p>
            </div>
          </div>

          {business && (
            <button
              type="button"
              onClick={exportCsv}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4" /> Export CSV
            </button>
          )}
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 pt-4 space-y-5">
        {!business ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
            <h2 className="font-bold text-slate-900">Choose a Business for Reports</h2>
            <p className="text-xs text-slate-500">
              Each business maintains independent analytics and summaries.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {businesses.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => onSelectBusiness(b)}
                  className="p-3.5 rounded-xl border border-slate-200 hover:border-emerald-500 hover:bg-emerald-50/50 text-left cursor-pointer"
                >
                  <p className="font-bold text-slate-900">{b.name}</p>
                  <p className="text-xs text-slate-500">{b.category}</p>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="bg-white border border-slate-200 rounded-2xl p-4">
                <p className="text-xs text-slate-500 font-semibold flex items-center gap-1">
                  <Users className="w-3.5 h-3.5 text-emerald-600" /> Customers
                </p>
                <p className="mt-1 text-2xl font-extrabold text-slate-900">{customers.length}</p>
              </div>
              <div className="bg-white border border-slate-200 rounded-2xl p-4">
                <p className="text-xs text-slate-500 font-semibold flex items-center gap-1">
                  <IndianRupee className="w-3.5 h-3.5 text-amber-600" /> Total Baki
                </p>
                <p className="mt-1 text-2xl font-extrabold text-amber-700">
                  {formatCurrency(metrics.totalBaki)}
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-2xl p-4">
                <p className="text-xs text-slate-500 font-semibold flex items-center gap-1">
                  <TrendingUp className="w-3.5 h-3.5 text-emerald-600" /> Today Sales
                </p>
                <p className="mt-1 text-2xl font-extrabold text-emerald-700">
                  {formatCurrency(metrics.todaySales)}
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-2xl p-4">
                <p className="text-xs text-slate-500 font-semibold">Credit Given</p>
                <p className="mt-1 text-xl font-extrabold text-slate-900">
                  {formatCurrency(metrics.totalCredit)}
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-2xl p-4">
                <p className="text-xs text-slate-500 font-semibold">Payments Received</p>
                <p className="mt-1 text-xl font-extrabold text-emerald-700">
                  {formatCurrency(metrics.totalPayments)}
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-2xl p-4">
                <p className="text-xs text-slate-500 font-semibold flex items-center gap-1">
                  <TrendingDown className="w-3.5 h-3.5 text-red-500" /> Expenses
                </p>
                <p className="mt-1 text-xl font-extrabold text-red-600">
                  {formatCurrency(metrics.totalExpenses)}
                </p>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-bold text-slate-900">Top Outstanding Baki Accounts</h2>
                <span className="text-xs text-slate-500">{tables.length} Custom Tables</span>
              </div>
              {metrics.topBakiCustomers.length === 0 ? (
                <p className="text-sm text-slate-500 py-4 text-center">
                  No outstanding customer balances.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {metrics.topBakiCustomers.map((c) => {
                    const pct =
                      metrics.totalBaki > 0
                        ? Math.min(100, Math.round((c.totalBaki / metrics.totalBaki) * 100))
                        : 0;
                    return (
                      <div key={c.id} className="space-y-1">
                        <div className="flex items-center justify-between text-sm">
                          <span className="font-semibold text-slate-800">
                            {c.name} <span className="text-xs text-slate-400">(Page #{c.pageNumber})</span>
                          </span>
                          <span className="font-bold text-amber-700">{formatCurrency(c.totalBaki)}</span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div className="h-full bg-emerald-600 rounded-full" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
