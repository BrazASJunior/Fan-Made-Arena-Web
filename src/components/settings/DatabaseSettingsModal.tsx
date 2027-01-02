import React, { useCallback, useEffect, useId, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  Copy,
  Database,
  Download,
  HardDrive,
  RefreshCw,
  RotateCcw,
  Table2,
  Upload,
  X,
} from 'lucide-react';
import { useDatabase } from '../../context/DatabaseContext';
import {
  downloadSupabaseStorageAssetsZip,
  listSupabaseStorageAssets,
  migrateDatabaseImagesToSupabase,
  SUPABASE_SCHEMA_SQL,
} from '../../db/supabaseAdapter';
import type { DbConfig, DbMode } from '../../db/types';
import type { HeroBundle } from '../../db/bundle';
import type { GameDatabase } from '../../types/game';
import {
  formatStorageBytes,
  resolveAssetUrl,
  summarizeCloudStorageUsage,
  type CloudStorageUsageSummary,
} from '../../utils/assets';
import { triggerBlobDownload } from '../../utils/zip';
import { ModalDialog } from '../common/ModalDialog';

interface DatabaseSettingsModalProps {
  onClose: () => void;
}

export function DatabaseSettingsModal({ onClose }: DatabaseSettingsModalProps) {
  const titleId = useId();
  const {
    db,
    config,
    syncStatus,
    updateConfig,
    pullFromRemote,
    pushToRemote,
    replaceDatabaseAndPush,
    testRemoteConnection,
    setupGristTables,
    importJsonData,
    resetToSeed,
  } = useDatabase();

  const [draft, setDraft] = useState<DbConfig>(() => structuredClone(config));
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);
  const [migrationStatus, setMigrationStatus] = useState('');
  const [storageUsage, setStorageUsage] = useState<CloudStorageUsageSummary | null>(null);
  const [loadingUsage, setLoadingUsage] = useState(false);

  const refreshStorageUsage = useCallback(async (cfg: DbConfig) => {
    if (cfg.mode !== 'supabase' || !cfg.supabase.url.trim() || !cfg.supabase.anonKey.trim()) {
      setStorageUsage(null);
      return;
    }
    setLoadingUsage(true);
    try {
      const listed = await listSupabaseStorageAssets(cfg.supabase);
      setStorageUsage(summarizeCloudStorageUsage(listed));
    } catch {
      setStorageUsage(null);
    } finally {
      setLoadingUsage(false);
    }
  }, []);

  useEffect(() => {
    void refreshStorageUsage(draft);
  }, [draft.mode, draft.supabase.url, draft.supabase.anonKey, refreshStorageUsage]);

  const handleSaveAndTest = async () => {
    setBusy(true);
    updateConfig(draft);
    const res = await testRemoteConnection(draft);
    setTestResult(res);
    setBusy(false);
  };

  const handleInitGrist = async () => {
    setBusy(true);
    try {
      updateConfig(draft);
      await setupGristTables(draft);
      setTestResult({ ok: true, message: 'All 9 FMA tables created in Grist! Click "Push Local → Remote" to upload starter heroes.' });
    } catch (err) {
      setTestResult({ ok: false, message: err instanceof Error ? err.message : 'Failed to initialize Grist tables.' });
    }
    setBusy(false);
  };

  const handleExportFullDb = () => {
    const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fan_made_arena_db_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as HeroBundle | GameDatabase;
      await importJsonData(parsed);
      setTestResult({ ok: true, message: 'Imported JSON successfully!' });
    } catch (err) {
      setTestResult({ ok: false, message: err instanceof Error ? err.message : 'Invalid JSON file' });
    }
    e.target.value = '';
  };

  const handleMigrateImages = async () => {
    setBusy(true);
    setTestResult(null);
    setMigrationStatus('Scanning database for local & base64 images...');
    try {
      updateConfig(draft);
      const res = await migrateDatabaseImagesToSupabase(
        draft.supabase,
        db,
        resolveAssetUrl,
        ({ done, total, label }) => {
          setMigrationStatus(
            total === 0 ? 'No local images found to migrate.' : `Uploading ${done}/${total}: ${label}`
          );
        }
      );
      if (res.uploadedCount > 0) {
        await replaceDatabaseAndPush(res.nextDb, draft);
      }
      const failNote = res.failed.length > 0 ? ` (${res.failed.length} failed — check bucket SQL)` : '';
      setTestResult({
        ok: res.failed.length === 0,
        message: `Migrated ${res.uploadedCount} image${res.uploadedCount === 1 ? '' : 's'} to Supabase Storage (fma-assets) and updated database URLs.${failNote}`,
      });
    } catch (err) {
      setTestResult({
        ok: false,
        message: err instanceof Error ? err.message : 'Image migration failed.',
      });
    } finally {
      setMigrationStatus('');
      setBusy(false);
    }
  };

  const handleDownloadCloudZip = async () => {
    setBusy(true);
    setTestResult(null);
    setMigrationStatus('Listing cloud images...');
    try {
      const listed = await listSupabaseStorageAssets(draft.supabase);
      const items = [
        ...listed.characters,
        ...listed.skills,
        ...listed.elements,
        ...listed.universes,
      ];
      if (items.length === 0) {
        setTestResult({ ok: true, message: 'No cloud images found in fma-assets.' });
        return;
      }
      const res = await downloadSupabaseStorageAssetsZip(items, ({ done, total, label }) => {
        setMigrationStatus(`Downloading ${done}/${total}: ${label}`);
      });
      const dateStamp = new Date().toISOString().slice(0, 10);
      triggerBlobDownload(res.blob, `fma-cloud-images-${dateStamp}.zip`);
      const failNote = res.failed.length > 0 ? ` (${res.failed.length} failed)` : '';
      setTestResult({
        ok: res.failed.length === 0,
        message: `Downloaded ${res.downloadedCount} cloud image${res.downloadedCount === 1 ? '' : 's'} as ZIP.${failNote}`,
      });
    } catch (err) {
      setTestResult({
        ok: false,
        message: err instanceof Error ? err.message : 'Cloud backup download failed.',
      });
    } finally {
      setMigrationStatus('');
      setBusy(false);
    }
  };

  const copySql = () => {
    void navigator.clipboard.writeText(SUPABASE_SCHEMA_SQL);
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 2000);
  };

  return (
    <ModalDialog onClose={onClose} ariaLabelledBy={titleId} panelClassName="w-full max-w-3xl">
      {({ requestClose }) => (
      <div className="flex max-h-[90vh] w-full flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <h3 id={titleId} className="flex items-center gap-2 text-base font-bold text-white">
            <Database className="h-4 w-4 text-amber-400" />
            Database & Sync Settings
          </h3>
          <button
            type="button"
            aria-label="Close database settings"
            onClick={requestClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {/* Mode Selector */}
          <div className="grid gap-3 sm:grid-cols-3">
            {(
              [
                ['local', 'Local Browser', 'Zero setup, offline-ready cache', HardDrive],
                ['grist', 'Grist Tables', 'Sync with a Grist document via REST API', Table2],
                ['supabase', 'Supabase Postgres', 'Shared cloud DB for friends', Cloud],
              ] as const
            ).map(([modeKey, title, desc, Icon]) => (
              <button
                key={modeKey}
                type="button"
                onClick={() => setDraft({ ...draft, mode: modeKey as DbMode })}
                className={`flex flex-col items-start rounded-xl border p-3.5 text-left transition ${
                  draft.mode === modeKey
                    ? 'border-amber-400 bg-amber-500/15'
                    : 'border-slate-800 bg-slate-950/60 hover:border-slate-600'
                }`}
              >
                <Icon className={`mb-2 h-5 w-5 ${draft.mode === modeKey ? 'text-amber-400' : 'text-slate-400'}`} />
                <div className="text-xs font-bold text-white">{title}</div>
                <div className="mt-0.5 text-[11px] text-slate-400">{desc}</div>
              </button>
            ))}
          </div>

          {/* Grist Config */}
          {draft.mode === 'grist' && (
            <div className="space-y-3 rounded-xl border border-emerald-500/30 bg-emerald-950/15 p-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                Grist REST API Configuration
              </h4>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">Grist Server URL</label>
                  <input
                    type="url"
                    value={draft.grist.baseUrl}
                    onChange={(e) =>
                      setDraft({ ...draft, grist: { ...draft.grist, baseUrl: e.target.value } })
                    }
                    placeholder="https://docs.getgrist.com"
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">Document ID</label>
                  <input
                    type="text"
                    value={draft.grist.docId}
                    onChange={(e) =>
                      setDraft({ ...draft, grist: { ...draft.grist, docId: e.target.value } })
                    }
                    placeholder="e.g. aBcDeFg12345"
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] text-slate-400">Grist API Key (Profile Settings → API)</label>
                  <input
                    type="password"
                    value={draft.grist.apiKey}
                    onChange={(e) =>
                      setDraft({ ...draft, grist: { ...draft.grist, apiKey: e.target.value } })
                    }
                    placeholder="Your Grist API key"
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleInitGrist}
                  className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                >
                  1-Click Initialize Grist Tables
                </button>
                <span className="self-center text-[11px] text-slate-400">
                  Creates FMA_Heroes, FMA_Skills, FMA_Buffs, etc. automatically.
                </span>
              </div>
            </div>
          )}

          {/* Supabase Config */}
          {draft.mode === 'supabase' && (
            <div className="space-y-3 rounded-xl border border-indigo-500/30 bg-indigo-950/15 p-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-indigo-300">
                Supabase Postgres Configuration
              </h4>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">Project URL</label>
                  <input
                    type="url"
                    value={draft.supabase.url}
                    onChange={(e) =>
                      setDraft({ ...draft, supabase: { ...draft.supabase, url: e.target.value } })
                    }
                    placeholder="https://xxxx.supabase.co"
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">Anon Public Key</label>
                  <input
                    type="password"
                    value={draft.supabase.anonKey}
                    onChange={(e) =>
                      setDraft({ ...draft, supabase: { ...draft.supabase, anonKey: e.target.value } })
                    }
                    placeholder="eyJ..."
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white"
                  />
                </div>
              </div>
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-[11px] text-slate-400">SQL Schema (creates fma_entities table + fma-assets Storage bucket)</span>
                  <button
                    type="button"
                    onClick={copySql}
                    className="flex items-center gap-1 text-[11px] font-semibold text-indigo-300 hover:text-indigo-200"
                  >
                    <Copy className="h-3 w-3" />
                    {copiedSql ? 'Copied!' : 'Copy SQL'}
                  </button>
                </div>
                <pre className="max-h-32 overflow-y-auto rounded-lg border border-slate-800 bg-slate-950 p-2.5 text-[10px] text-slate-300">
                  {SUPABASE_SCHEMA_SQL}
                </pre>
              </div>
              {/* Cloud Image Storage Usage Meter */}
              {draft.supabase.url.trim() && draft.supabase.anonKey.trim() && (
                <div className="space-y-1.5 rounded-lg border border-indigo-500/30 bg-slate-950/70 px-3 py-2.5 text-[11px]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-indigo-200">
                      Cloud Image Storage (fma-assets)
                    </span>
                    <button
                      type="button"
                      disabled={loadingUsage}
                      onClick={() => void refreshStorageUsage(draft)}
                      className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] text-slate-300 hover:border-indigo-400 hover:text-white disabled:opacity-50"
                    >
                      <RefreshCw className={`h-2.5 w-2.5 ${loadingUsage ? 'animate-spin' : ''}`} />
                      {loadingUsage ? 'Checking...' : 'Refresh'}
                    </button>
                  </div>
                  {storageUsage ? (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-slate-300">
                        <span>
                          {storageUsage.fileCount} file{storageUsage.fileCount === 1 ? '' : 's'} ·{' '}
                          <span className="font-semibold text-white">
                            {formatStorageBytes(storageUsage.usedBytes)}
                          </span>{' '}
                          / {formatStorageBytes(storageUsage.quotaBytes)}
                        </span>
                        <span className="text-slate-400">
                          {storageUsage.percentUsed.toFixed(1)}% used ·{' '}
                          <span className="font-semibold text-emerald-300">
                            {formatStorageBytes(storageUsage.remainingBytes)} left
                          </span>
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className={`h-full transition-all ${
                            storageUsage.percentUsed > 85
                              ? 'bg-rose-500'
                              : storageUsage.percentUsed > 60
                              ? 'bg-amber-400'
                              : 'bg-emerald-500'
                          }`}
                          style={{
                            width: `${Math.max(storageUsage.usedBytes > 0 ? 0.5 : 0, storageUsage.percentUsed)}%`,
                          }}
                        />
                      </div>
                    </>
                  ) : (
                    <span className="text-[10px] text-slate-500">
                      {loadingUsage ? 'Calculating bucket usage...' : 'Click Refresh to check bucket usage.'}
                    </span>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={busy || !draft.supabase.url.trim() || !draft.supabase.anonKey.trim()}
                  onClick={handleMigrateImages}
                  className="flex items-center gap-1.5 rounded-lg bg-indigo-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-400 disabled:opacity-50"
                >
                  <Cloud className="h-3.5 w-3.5" />
                  Migrate Local / Base64 Images → Supabase Storage
                </button>
                <button
                  type="button"
                  disabled={busy || !draft.supabase.url.trim() || !draft.supabase.anonKey.trim()}
                  onClick={() => void handleDownloadCloudZip()}
                  className="flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-950/40 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:border-emerald-400 disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download All Cloud Images (.zip)
                </button>
                {migrationStatus && (
                  <span className="text-[11px] text-indigo-200">{migrationStatus}</span>
                )}
              </div>
            </div>
          )}

          {/* Save / Test / Sync Actions */}
          <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
            <button
              type="button"
              disabled={busy}
              onClick={handleSaveAndTest}
              className="flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              Save & Test Connection
            </button>
            {draft.mode !== 'local' && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    updateConfig(draft);
                    await pullFromRemote();
                    setBusy(false);
                  }}
                  className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-medium text-white hover:bg-slate-700"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Pull Remote → Local
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    updateConfig(draft);
                    try {
                      await pushToRemote(draft);
                      setTestResult({ ok: true, message: 'Pushed local database to remote!' });
                    } catch (err) {
                      setTestResult({ ok: false, message: err instanceof Error ? err.message : 'Push failed' });
                    }
                    setBusy(false);
                  }}
                  className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-medium text-white hover:bg-slate-700"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Push Local → Remote
                </button>
              </>
            )}
          </div>

          {(testResult || syncStatus.message) && (
            <div
              className={`rounded-xl border px-4 py-2.5 text-xs ${
                testResult
                  ? testResult.ok
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                    : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                  : syncStatus.state === 'error'
                  ? 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                  : 'border-slate-700 bg-slate-800 text-slate-200'
              }`}
            >
              {testResult?.message ?? syncStatus.message}
            </div>
          )}

          {/* Backup & Reset */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-4">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleExportFullDb}
                className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-700"
              >
                <Download className="h-3.5 w-3.5" />
                Export Full DB (.json)
              </button>
              <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-700">
                <Upload className="h-3.5 w-3.5" />
                Import JSON
                <input type="file" accept=".json" onChange={handleImportJson} className="hidden" />
              </label>
            </div>
            <button
              type="button"
              onClick={async () => {
                await resetToSeed();
                setTestResult({ ok: true, message: 'Restored original Fan-Made Arena starter roster!' });
              }}
              className="flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs text-rose-300 hover:bg-rose-500/20"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset to Seed Data
            </button>
          </div>
        </div>
      </div>
      )}
    </ModalDialog>
  );
}
