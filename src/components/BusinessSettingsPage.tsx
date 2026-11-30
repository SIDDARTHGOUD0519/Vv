import React, { useState } from 'react';
import { ArrowLeft, Save, Trash2 } from 'lucide-react';
import { deleteBusinessCascade, updateBusinessDetails } from '../lib/firestoreService';
import type { Business } from '../types';
import { BUSINESS_ICONS, BusinessIcon } from './BrandLogo';

interface BusinessSettingsPageProps {
  uid: string;
  business: Business;
  onBack: () => void;
  onDeleted: () => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

export function BusinessSettingsPage({
  uid,
  business,
  onBack,
  onDeleted,
  onToast,
}: BusinessSettingsPageProps) {
  const [name, setName] = useState(business.name);
  const [category, setCategory] = useState(business.category);
  const [address, setAddress] = useState(business.address || '');
  const [mobile, setMobile] = useState(business.mobile || '');
  const [icon, setIcon] = useState(business.icon || 'store');
  const [saving, setSaving] = useState(false);

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      onToast('Business name is required.', 'error');
      return;
    }
    setSaving(true);
    try {
      await updateBusinessDetails(uid, business.id, {
        name: name.trim(),
        category: category.trim() || 'Retail',
        address: address.trim(),
        mobile: mobile.trim(),
        icon,
      });
      onToast('Business settings saved.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Save failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await deleteBusinessCascade(uid, business.id);
      onToast(`Deleted "${business.name}"`);
      onDeleted();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Delete failed.', 'error');
      setDeleting(false);
    }
  };

  return (
    <div className="pb-32">
      <header className="bg-white border-b border-slate-200 px-4 py-3.5 sticky top-0 z-20">
        <div className="max-w-2xl mx-auto flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="w-10 h-10 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-lg font-extrabold text-slate-900">Business Settings</h1>
            <p className="text-xs text-slate-500">{business.name}</p>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 pt-5 space-y-5">
        <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Business Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Icon</label>
            <div className="grid grid-cols-4 gap-2">
              {BUSINESS_ICONS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setIcon(item.id)}
                  className={`p-2.5 rounded-xl border text-xs flex flex-col items-center gap-1 cursor-pointer ${
                    icon === item.id
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-800 font-semibold'
                      : 'border-slate-200 text-slate-600'
                  }`}
                >
                  <BusinessIcon icon={item.id} className="w-5 h-5" />
                  <span className="text-[10px] truncate w-full text-center">{item.label.split(' ')[0]}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Address</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Mobile Number</label>
            <input
              type="tel"
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Business Settings'}
          </button>
        </form>

        <div className="bg-white border border-red-200 rounded-2xl p-5 shadow-sm">
          <h2 className="text-sm font-bold text-red-700 mb-1">Danger Zone</h2>
          <p className="text-xs text-slate-600 mb-3">
            Deleting this business permanently removes its Customer Index, Katha transactions, and Custom Tables.
          </p>
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="px-4 py-2.5 rounded-xl border border-red-300 text-red-600 hover:bg-red-50 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" /> Delete {business.name}
            </button>
          ) : (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 space-y-3">
              <p className="text-xs font-semibold text-red-900">
                Are you absolutely sure you want to delete &ldquo;{business.name}&rdquo;?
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
                  disabled={deleting}
                  onClick={handleDelete}
                  className="flex-1 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer"
                >
                  {deleting ? 'Deleting...' : 'Confirm Delete'}
                </button>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
