import React from 'react';
import {
  BookOpen,
  Droplets,
  Factory,
  Mic,
  ShoppingBag,
  Store,
  Tractor,
  Truck,
  Utensils,
  Wrench,
} from 'lucide-react';

export function BrandLogo({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const dim = size === 'lg' ? 'w-14 h-14' : size === 'sm' ? 'w-9 h-9' : 'w-11 h-11';
  const iconDim = size === 'lg' ? 'w-7 h-7' : size === 'sm' ? 'w-4 h-4' : 'w-5 h-5';
  return (
    <div
      className={`${dim} rounded-2xl bg-gradient-to-br from-emerald-500 to-green-700 flex items-center justify-center shadow-lg shadow-emerald-900/20 relative shrink-0`}
    >
      <BookOpen className={`${iconDim} text-white`} />
      <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-white text-emerald-700 flex items-center justify-center shadow border border-emerald-200">
        <Mic className="w-3 h-3" />
      </span>
    </div>
  );
}

export const BUSINESS_ICONS = [
  { id: 'store', label: 'Shop / Retail' },
  { id: 'water', label: 'Water Plant' },
  { id: 'factory', label: 'Manufacturing' },
  { id: 'grocery', label: 'Grocery' },
  { id: 'food', label: 'Hotel / Food' },
  { id: 'farm', label: 'Agriculture' },
  { id: 'transport', label: 'Transport' },
  { id: 'service', label: 'Services' },
] as const;

export function BusinessIcon({
  icon,
  className = 'w-6 h-6',
}: {
  icon?: string;
  className?: string;
}) {
  switch (icon) {
    case 'water':
      return <Droplets className={className} />;
    case 'factory':
      return <Factory className={className} />;
    case 'grocery':
      return <ShoppingBag className={className} />;
    case 'food':
      return <Utensils className={className} />;
    case 'farm':
      return <Tractor className={className} />;
    case 'transport':
      return <Truck className={className} />;
    case 'service':
      return <Wrench className={className} />;
    case 'store':
    default:
      return <Store className={className} />;
  }
}
