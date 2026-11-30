import React from 'react';
import { BarChart3, DatabaseBackup, Home, User } from 'lucide-react';
import type { AppScreen } from '../types';

interface BottomNavProps {
  currentScreen: AppScreen;
  onSelect: (tab: 'home' | 'reports' | 'backup' | 'profile') => void;
}

export function BottomNav({ currentScreen, onSelect }: BottomNavProps) {
  const isHomeActive =
    currentScreen === 'home' ||
    currentScreen === 'business_dashboard' ||
    currentScreen === 'customer_index' ||
    currentScreen === 'customer_katha' ||
    currentScreen === 'custom_tables' ||
    currentScreen === 'transactions' ||
    currentScreen === 'business_settings';

  const items: Array<{
    id: 'home' | 'reports' | 'backup' | 'profile';
    label: string;
    active: boolean;
    icon: React.ReactNode;
  }> = [
    { id: 'home', label: 'Home', active: isHomeActive, icon: <Home className="w-5 h-5" /> },
    { id: 'reports', label: 'Reports', active: currentScreen === 'reports', icon: <BarChart3 className="w-5 h-5" /> },
    { id: 'backup', label: 'Backup', active: currentScreen === 'backup', icon: <DatabaseBackup className="w-5 h-5" /> },
    { id: 'profile', label: 'Profile', active: currentScreen === 'profile', icon: <User className="w-5 h-5" /> },
  ];

  return (
    <nav className="fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 px-2 py-1.5 shadow-[0_-4px_20px_rgba(0,0,0,0.05)]">
      <div className="max-w-3xl mx-auto grid grid-cols-4 gap-1">
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(item.id)}
            className={`py-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 transition cursor-pointer ${
              item.active ? 'text-[#15803D] bg-emerald-50 font-bold' : 'text-slate-500 hover:text-slate-800 font-medium'
            }`}
          >
            {item.icon}
            <span className="text-[11px]">{item.label}</span>
          </button>
        ))}
      </div>
    </nav>
  );
}
