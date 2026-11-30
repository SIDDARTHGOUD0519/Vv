import React, { useState } from 'react';
import { sendPasswordResetEmail, signOut } from 'firebase/auth';
import { ArrowLeft, Globe, KeyRound, LogOut, Save, User } from 'lucide-react';
import { auth } from '../lib/firebase';
import { updateUserProfile } from '../lib/firestoreService';
import type { UserProfile } from '../types';

interface ProfilePageProps {
  profile: UserProfile | null;
  uid: string;
  onBack: () => void;
  onProfileUpdated: (updated: UserProfile) => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

const LANGUAGES = [
  { code: 'te-IN', label: 'Telugu + English (తెలుగు)' },
  { code: 'en-IN', label: 'English (India)' },
  { code: 'hi-IN', label: 'Hindi (हिन्दी)' },
  { code: 'ta-IN', label: 'Tamil (தமிழ்)' },
  { code: 'kn-IN', label: 'Kannada (ಕನ್ನಡ)' },
  { code: 'ml-IN', label: 'Malayalam (മലയാളം)' },
  { code: 'mr-IN', label: 'Marathi (मराठी)' },
  { code: 'bn-IN', label: 'Bengali (বাংলা)' },
];

export function ProfilePage({
  profile,
  uid,
  onBack,
  onProfileUpdated,
  onToast,
}: ProfilePageProps) {
  const [fullName, setFullName] = useState(profile?.fullName || auth.currentUser?.displayName || '');
  const [username, setUsername] = useState(profile?.username || '');
  const [mobile, setMobile] = useState(profile?.mobile || auth.currentUser?.phoneNumber || '');
  const [preferredLanguage, setPreferredLanguage] = useState(profile?.preferredLanguage || 'te-IN');
  const [saving, setSaving] = useState(false);

  const email = profile?.email || auth.currentUser?.email || '';

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      onToast('Full Name is required.', 'error');
      return;
    }
    setSaving(true);
    try {
      await updateUserProfile(uid, {
        fullName: fullName.trim(),
        username: username.trim() || `user_${uid.slice(0, 6)}`,
        mobile: mobile.trim(),
        preferredLanguage,
        email,
      });
      onProfileUpdated({
        uid,
        fullName: fullName.trim(),
        username: username.trim(),
        email,
        mobile: mobile.trim(),
        preferredLanguage,
      });
      onToast('Profile & voice language saved.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save profile.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleResetPassword = async () => {
    if (!email) {
      onToast('No email linked to this account.', 'error');
      return;
    }
    try {
      await sendPasswordResetEmail(auth, email);
      onToast(`Password reset email sent to ${email}.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to send reset email.', 'error');
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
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
            <h1 className="text-lg font-extrabold text-slate-900">Account Profile</h1>
            <p className="text-xs text-slate-500">Account details, voice language &amp; logout</p>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 pt-5 space-y-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
            <User className="w-7 h-7" />
          </div>
          <div className="min-w-0">
            <h2 className="font-bold text-slate-900 text-base truncate">{fullName || 'Business Owner'}</h2>
            <p className="text-xs text-slate-500 truncate">{email || mobile}</p>
            <p className="text-xs text-emerald-700 font-semibold mt-0.5">@{username || 'owner'}</p>
          </div>
        </div>

        <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Username</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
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
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-emerald-700" /> Preferred Voice AI Language
            </label>
            <select
              value={preferredLanguage}
              onChange={(e) => setPreferredLanguage(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Profile'}
          </button>
        </form>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
          {email && (
            <button
              type="button"
              onClick={handleResetPassword}
              className="w-full py-2.5 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-800 font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <KeyRound className="w-4 h-4 text-blue-600" /> Send Password Reset Email
            </button>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="w-full py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogOut className="w-4 h-4" /> Logout
          </button>
        </div>
      </main>
    </div>
  );
}
