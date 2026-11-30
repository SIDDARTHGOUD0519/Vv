import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  DatabaseBackup,
  Download,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import {
  exportAllUserData,
  restoreUserBackup,
  type VaanikhataBackupPayload,
} from '../lib/firestoreService';

interface BackupPageProps {
  uid: string;
  onBack: () => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

export function BackupPage({ uid, onBack, onToast }: BackupPageProps) {
  const [exporting, setExporting] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [pendingBackup, setPendingBackup] = useState<VaanikhataBackupPayload | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleExport = async () => {
    setExporting(true);
    try {
      const payload = await exportAllUserData(uid);
      const json = JSON.stringify(payload, null, 2);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `vaanikhata_backup_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      onToast(`Exported ${payload.businesses.length} business(es) securely.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Export failed.', 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as VaanikhataBackupPayload;
      if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.businesses)) {
        throw new Error('Invalid VAANIKHATA AI backup file.');
      }
      setPendingBackup(parsed);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to read backup file.', 'error');
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingBackup) return;
    setRestoring(true);
    try {
      const summary = await restoreUserBackup(uid, pendingBackup);
      onToast(
        `Restored ${summary.businessCount} business(es), ${summary.customerCount} customer(s), and ${summary.transactionCount} transaction(s).`
      );
      setPendingBackup(null);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Restore failed.', 'error');
    } finally {
      setRestoring(false);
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
            <h1 className="text-lg font-extrabold text-slate-900">Cloud Backup &amp; Restore</h1>
            <p className="text-xs text-slate-500">Export or restore your private business books</p>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 pt-5 space-y-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <DatabaseBackup className="w-6 h-6" />
            </div>
            <div>
              <h2 className="font-bold text-slate-900">Export Complete Backup</h2>
              <p className="text-xs text-slate-500">
                Download all your businesses, customer indexes, Katha transactions, and custom tables as JSON.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={exporting}
            onClick={handleExport}
            className="w-full py-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            {exporting ? 'Preparing Backup...' : 'Download Encrypted-Account Backup'}
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
              <Upload className="w-6 h-6" />
            </div>
            <div>
              <h2 className="font-bold text-slate-900">Restore from Backup</h2>
              <p className="text-xs text-slate-500">
                Upload a previously exported VAANIKHATA AI `.json` backup file to restore your books to your account.
              </p>
            </div>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleFilePick}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full py-3 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-800 font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Upload className="w-4 h-4" /> Choose Backup File (.json)
          </button>
        </div>

        {pendingBackup && (
          <div className="bg-amber-50 border border-amber-300 rounded-2xl p-5 space-y-3">
            <div className="flex items-start gap-2.5">
              <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <h3 className="font-bold text-amber-950 text-sm">Confirm Backup Restoration</h3>
                <p className="text-xs text-amber-900 mt-1">
                  This backup contains <strong>{pendingBackup.businesses.length}</strong> business(es) exported on{' '}
                  {new Date(pendingBackup.exportedAt).toLocaleString()}. Matching business IDs will be updated in your cloud account.
                </p>
              </div>
            </div>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setPendingBackup(null)}
                className="flex-1 py-2.5 rounded-xl bg-white border border-slate-300 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={restoring}
                onClick={handleConfirmRestore}
                className="flex-1 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                {restoring ? 'Restoring...' : 'Confirm & Restore'}
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
