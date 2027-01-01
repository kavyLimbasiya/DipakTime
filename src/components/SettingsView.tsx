import React, { useRef, useState } from 'react';
import { Download, Moon, Save, Sparkles, Sun, Upload } from 'lucide-react';
import { BusinessProfile, WorkspaceData } from '../types';
import { getStateName, INDIAN_STATES, isValidGstin } from '../lib/gst';
import { DIPAK_TIME_PRESET, sanitizeImportedWorkspace } from '../lib/storage';

interface SettingsViewProps {
  profile: BusinessProfile;
  workspace: WorkspaceData;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onSaveProfile: (profile: BusinessProfile) => void;
  onImportBackup: (data: WorkspaceData) => void;
}

export function SettingsView({
  profile,
  workspace,
  theme,
  onToggleTheme,
  onSaveProfile,
  onImportBackup,
}: SettingsViewProps) {
  const [form, setForm] = useState<BusinessProfile>(profile);
  const [savedMsg, setSavedMsg] = useState('');
  const [error, setError] = useState('');
  const backupInputRef = useRef<HTMLInputElement>(null);

  function update<K extends keyof BusinessProfile>(key: K, value: BusinessProfile[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setSavedMsg('');
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSavedMsg('');
    if (!form.name.trim()) {
      setError('Business name is required.');
      return;
    }
    if (form.gstin.trim() && !isValidGstin(form.gstin)) {
      setError('GSTIN must be a valid 15-character Indian GSTIN (or left blank).');
      return;
    }
    onSaveProfile({
      ...form,
      name: form.name.trim(),
      logoDataUrl: '',
      gstin: form.gstin.trim().toUpperCase(),
      stateName: getStateName(form.stateCode),
      nextInvoiceNumber: Math.max(1, Math.floor(Number(form.nextInvoiceNumber) || 1)),
    });
    setSavedMsg('Settings saved.');
  }

  function handleApplyDipakPreset() {
    setForm({
      ...DIPAK_TIME_PRESET,
      logoDataUrl: '',
      email: form.email,
      theme: form.theme,
    });
    setSavedMsg('Dipak Time (Rajkot) details loaded. Click Save Settings to apply.');
  }

  function handleExportBackup() {
    const blob = new Blob([JSON.stringify(workspace, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `InvoicePro_Backup_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function handleImportBackup(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    if (file.size > 5 * 1024 * 1024) {
      setError('Backup file must be smaller than 5 MB.');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const sanitized = sanitizeImportedWorkspace(JSON.parse(String(reader.result)));
        onImportBackup(sanitized);
        setForm(sanitized.profile);
        setSavedMsg('Backup imported successfully.');
      } catch {
        setError('Could not read backup file. Please select a valid InvoicePro JSON export.');
      } finally {
        e.target.value = '';
      }
    };
    reader.readAsText(file);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Settings
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Manage your business profile, appearance, and local backup.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onToggleTheme}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
          </button>
          <button
            type="button"
            onClick={handleApplyDipakPreset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Sparkles className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
            Load Dipak Time Preset
          </button>
          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
          >
            <Save className="h-4 w-4" />
            Save Settings
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
          {error}
        </div>
      )}
      {savedMsg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
          {savedMsg}
        </div>
      )}

      {/* Business Profile */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
          Business Profile
        </h2>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              Business Name *
            </label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => update('name', e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              Gujarati Name (Cash Memo Header)
            </label>
            <input
              type="text"
              value={form.gujaratiName}
              onChange={(e) => update('gujaratiName', e.target.value)}
              placeholder="દિપક ટાઈમ"
              className="font-gujarati w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              GSTIN
            </label>
            <input
              type="text"
              maxLength={15}
              value={form.gstin}
              onChange={(e) => update('gstin', e.target.value.toUpperCase())}
              placeholder="24AAAAA0000A1Z5"
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm uppercase text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              Address (English)
            </label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => update('address', e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              Business State
            </label>
            <select
              value={form.stateCode}
              onChange={(e) => update('stateCode', e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              {INDIAN_STATES.map((s) => (
                <option key={s.code} value={s.code}>
                  {s.code} - {s.name}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              Gujarati Address (Cash Memo)
            </label>
            <input
              type="text"
              value={form.gujaratiAddress}
              onChange={(e) => update('gujaratiAddress', e.target.value)}
              className="font-gujarati w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              Dealer Brands (Gujarati)
            </label>
            <input
              type="text"
              value={form.dealerBrandsGujarati}
              onChange={(e) => update('dealerBrandsGujarati', e.target.value)}
              className="font-gujarati w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              Phone Number
            </label>
            <input
              type="text"
              value={form.phone}
              onChange={(e) => update('phone', e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              Email
            </label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => update('email', e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              Jurisdiction Line
            </label>
            <input
              type="text"
              value={form.jurisdiction}
              onChange={(e) => update('jurisdiction', e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
        </div>
      </section>

      {/* Local Data Backup */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
          Local Backup & Restore
        </h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Because Firebase cloud setup was skipped, records are stored locally in this browser.
          Download a JSON backup regularly to move or restore your data.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleExportBackup}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Download className="h-3.5 w-3.5" />
            Export JSON Backup
          </button>
          <input
            ref={backupInputRef}
            type="file"
            accept="application/json"
            onChange={handleImportBackup}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => backupInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Upload className="h-3.5 w-3.5" />
            Import JSON Backup
          </button>
        </div>
      </section>
    </form>
  );
}
