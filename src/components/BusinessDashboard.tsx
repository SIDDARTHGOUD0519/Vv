import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Bell,
  BookOpen,
  IndianRupee,
  Receipt,
  Settings,
  Table2,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { formatCurrency, getTodayIsoDate } from '../lib/formulaEngine';
import type { AppScreen, Business, Customer, TransactionRecord } from '../types';
import { BusinessIcon } from './BrandLogo';

interface BusinessDashboardProps {
  business: Business;
  customers: Customer[];
  transactions: TransactionRecord[];
  onBack: () => void;
  onNavigate: (screen: AppScreen) => void;
}

export function BusinessDashboard({
  business,
  customers,
  transactions,
  onBack,
  onNavigate,
}: BusinessDashboardProps) {
  const [showAlerts, setShowAlerts] = useState(false);

  const stats = useMemo(() => {
    const totalCustomers = customers.length;
    const totalBaki = customers.reduce((sum, c) => sum + (Number(c.totalBaki) || 0), 0);
    const today = getTodayIsoDate();
    const todaySales = transactions
      .filter((t) => t.date === today && (t.type === 'sale' || t.type === 'credit'))
      .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);

    const overdueCustomers = customers
      .filter((c) => c.totalBaki > 0)
      .sort((a, b) => b.totalBaki - a.totalBaki)
      .slice(0, 5);

    return { totalCustomers, totalBaki, todaySales, overdueCustomers };
  }, [customers, transactions]);

  const navItems: Array<{
    screen: AppScreen;
    title: string;
    subtitle: string;
    caption: string;
    icon: React.ReactNode;
    accent: string;
  }> = [
    {
      screen: 'customer_index',
      title: 'Customer Index',
      subtitle: 'View All Customers',
      caption: 'Open customer list',
      icon: <Users className="w-6 h-6 text-emerald-700" />,
      accent: 'bg-emerald-100',
    },
    {
      screen: 'custom_tables',
      title: 'Custom Books',
      subtitle: 'Pages and Tables',
      caption: 'Create and manage custom tables',
      icon: <Table2 className="w-6 h-6 text-teal-700" />,
      accent: 'bg-teal-100',
    },
    {
      screen: 'transactions',
      title: 'Transactions',
      subtitle: 'Sales and Payments',
      caption: 'View transaction history',
      icon: <Receipt className="w-6 h-6 text-blue-700" />,
      accent: 'bg-blue-100',
    },
    {
      screen: 'reports',
      title: 'Reports',
      subtitle: 'Analytics and Summary',
      caption: 'View business performance',
      icon: <BarChart3 className="w-6 h-6 text-indigo-700" />,
      accent: 'bg-indigo-100',
    },
    {
      screen: 'business_settings',
      title: 'Settings',
      subtitle: 'Business Settings',
      caption: 'Manage business information',
      icon: <Settings className="w-6 h-6 text-slate-700" />,
      accent: 'bg-slate-200',
    },
  ];

  return (
    <div className="pb-32">
      {/* Green Header (Reference Image 2, Screen 2) */}
      <header className="bg-gradient-to-br from-[#15803D] to-[#16A34A] text-white px-4 pt-4 pb-8 rounded-b-3xl shadow-md">
        <div className="max-w-3xl mx-auto">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={onBack}
                aria-label="Back to Businesses"
                className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center transition cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div className="w-11 h-11 rounded-2xl bg-white text-emerald-700 flex items-center justify-center shadow shrink-0">
                <BusinessIcon icon={business.icon} className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <h1 className="text-xl font-extrabold truncate">{business.name}</h1>
                <p className="text-xs text-emerald-100 font-medium truncate">{business.category}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowAlerts(true)}
              aria-label="Notifications"
              className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center relative transition cursor-pointer shrink-0"
            >
              <Bell className="w-5 h-5" />
              {stats.overdueCustomers.length > 0 && (
                <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-amber-300" />
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 -mt-5 space-y-5">
        {/* Three Summary Cards */}
        <section className="grid grid-cols-3 gap-2.5 sm:gap-4">
          <div className="bg-white border border-emerald-100 rounded-2xl p-3.5 sm:p-4 shadow-sm">
            <div className="flex items-center gap-1.5 text-emerald-700 text-xs font-semibold mb-1">
              <Users className="w-3.5 h-3.5" />
              <span className="truncate">Customers</span>
            </div>
            <p className="text-xl sm:text-2xl font-extrabold text-slate-900">{stats.totalCustomers}</p>
          </div>

          <div className="bg-white border border-emerald-100 rounded-2xl p-3.5 sm:p-4 shadow-sm">
            <div className="flex items-center gap-1.5 text-amber-700 text-xs font-semibold mb-1">
              <IndianRupee className="w-3.5 h-3.5" />
              <span className="truncate">Total Baki</span>
            </div>
            <p className="text-lg sm:text-2xl font-extrabold text-slate-900 truncate">
              {formatCurrency(stats.totalBaki)}
            </p>
          </div>

          <div className="bg-white border border-emerald-100 rounded-2xl p-3.5 sm:p-4 shadow-sm">
            <div className="flex items-center gap-1.5 text-emerald-700 text-xs font-semibold mb-1">
              <TrendingUp className="w-3.5 h-3.5" />
              <span className="truncate">Today Sales</span>
            </div>
            <p className="text-lg sm:text-2xl font-extrabold text-emerald-700 truncate">
              {formatCurrency(stats.todaySales)}
            </p>
          </div>
        </section>

        {/* Exact Five Navigation Sections */}
        <section className="space-y-3">
          {navItems.map((item) => (
            <button
              key={item.screen}
              type="button"
              onClick={() => onNavigate(item.screen)}
              className="w-full bg-white hover:bg-emerald-50/50 border border-slate-200 hover:border-emerald-400 rounded-2xl p-4 shadow-sm flex items-center justify-between gap-3 text-left transition cursor-pointer"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className={`w-12 h-12 rounded-2xl ${item.accent} flex items-center justify-center shrink-0`}>
                  {item.icon}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="font-bold text-slate-900 text-base truncate">{item.title}</h2>
                    <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md hidden sm:inline">
                      {item.subtitle}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5 truncate">{item.caption}</p>
                </div>
              </div>
              <ArrowRight className="w-5 h-5 text-slate-400 shrink-0" />
            </button>
          ))}
        </section>
      </main>

      {/* Notifications Drawer */}
      {showAlerts && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl p-5 shadow-2xl max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-emerald-700" />
                <h3 className="font-bold text-slate-900">{business.name} Alerts</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAlerts(false)}
                className="p-1.5 rounded-full bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {stats.overdueCustomers.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">
                All customer balances are settled. No pending Baki alerts!
              </p>
            ) : (
              <div className="space-y-2.5">
                <p className="text-xs font-semibold text-slate-500 uppercase">Outstanding Baki Balances</p>
                {stats.overdueCustomers.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between p-3 rounded-xl bg-amber-50/70 border border-amber-200/70"
                  >
                    <div>
                      <p className="font-semibold text-sm text-slate-900">{c.name}</p>
                      <p className="text-xs text-slate-500">Page #{c.pageNumber} · {c.mobile || 'No mobile'}</p>
                    </div>
                    <span className="font-bold text-sm text-amber-800">{formatCurrency(c.totalBaki)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
