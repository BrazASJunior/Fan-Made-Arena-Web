import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Cloud, Image as ImageIcon, Link2, RefreshCw, Search, Upload, X } from 'lucide-react';
import localAssets from 'virtual:local-assets';
import { useDatabase } from '../../context/DatabaseContext';
import {
  convertBlobToWebp,
  listSupabaseStorageAssets,
  sanitizeStorageFileName,
  uploadImageToSupabaseStorage,
  type StorageAssetFolder,
} from '../../db/supabaseAdapter';
import { buildDynamicAssetGallery, resolveAssetUrl, type AssetGalleryGroups } from '../../utils/assets';
import { ModalDialog } from './ModalDialog';

interface IconPickerModalProps {
  currentIcon: string;
  defaultFolder?: StorageAssetFolder;
  defaultNameHint?: string;
  onSelect: (iconPath: string) => void;
  onClose: () => void;
}

const FOLDER_OPTIONS: Array<{ value: StorageAssetFolder; label: string }> = [
  { value: 'characters', label: 'Characters' },
  { value: 'skills', label: 'Skills & Actions' },
  { value: 'elements', label: 'Elements & Minions' },
  { value: 'universes', label: 'Universes' },
];

function resizeImageToDataUrl(file: File, maxSize = 256): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/webp', 0.85));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function IconPickerModal({
  currentIcon,
  defaultFolder = 'elements',
  defaultNameHint = '',
  onSelect,
  onClose,
}: IconPickerModalProps) {
  const { db, config } = useDatabase();
  const titleId = useId();
  const requestCloseRef = useRef<() => void>(onClose);
  const [tab, setTab] = useState<'gallery' | 'url' | 'upload'>('gallery');
  const [urlInput, setUrlInput] = useState(currentIcon);
  const [gallerySearch, setGallerySearch] = useState('');
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);

  // Supabase Storage upload settings
  const [targetFolder, setTargetFolder] = useState<StorageAssetFolder>(defaultFolder);
  const [fileNameHint, setFileNameHint] = useState(defaultNameHint);
  const [maxRes, setMaxRes] = useState<'512' | 'original'>('512');

  // Live cloud gallery state
  const [cloudAssets, setCloudAssets] = useState<AssetGalleryGroups | undefined>(undefined);
  const [cloudStatus, setCloudStatus] = useState<'idle' | 'loading' | 'ok' | 'error'>('idle');
  const [cloudMessage, setCloudMessage] = useState('');

  const isSupabaseReady =
    config.mode === 'supabase' &&
    Boolean(config.supabase.url.trim() && config.supabase.anonKey.trim());

  const refreshCloudGallery = useCallback(async () => {
    if (!isSupabaseReady) return;
    setCloudStatus('loading');
    setCloudMessage('');
    try {
      const listed = await listSupabaseStorageAssets(config.supabase);
      setCloudAssets(listed);
      const count =
        listed.characters.length +
        listed.skills.length +
        listed.elements.length +
        listed.universes.length;
      setCloudStatus('ok');
      setCloudMessage(`${count} cloud image${count === 1 ? '' : 's'} synced`);
    } catch (err) {
      setCloudStatus('error');
      setCloudMessage(
        err instanceof Error
          ? err.message
          : 'Could not list fma-assets bucket. Run the updated SQL schema in Supabase.'
      );
    }
  }, [config.supabase, isSupabaseReady]);

  useEffect(() => {
    if (isSupabaseReady) {
      void refreshCloudGallery();
    }
  }, [isSupabaseReady, refreshCloudGallery]);

  const galleryGroups = useMemo(() => {
    const allGroups = buildDynamicAssetGallery(db, localAssets, cloudAssets);
    const q = gallerySearch.trim().toLowerCase();
    if (!q) return allGroups;
    return allGroups
      .map((g) => ({
        ...g,
        items: g.items.filter(
          (item) =>
            item.label.toLowerCase().includes(q) ||
            item.path.toLowerCase().includes(q) ||
            g.title.toLowerCase().includes(q)
        ),
      }))
      .filter((g) => g.items.length > 0);
  }, [db, gallerySearch, cloudAssets]);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setUploading(true);
    try {
      if (isSupabaseReady) {
        const limit = maxRes === '512' ? 512 : null;
        const webpBlob = await convertBlobToWebp(file, limit);
        const chosenName = fileNameHint.trim() || file.name;
        const ext =
          webpBlob.type === 'image/png'
            ? 'png'
            : webpBlob.type === 'image/jpeg'
            ? 'jpg'
            : 'webp';
        const { publicUrl } = await uploadImageToSupabaseStorage(
          config.supabase,
          webpBlob,
          targetFolder,
          chosenName,
          ext
        );
        onSelect(publicUrl);
        requestCloseRef.current();
      } else {
        const dataUrl = await resizeImageToDataUrl(file, 256);
        onSelect(dataUrl);
        requestCloseRef.current();
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? `${err.message} (Make sure you ran the latest Supabase SQL schema including the fma-assets bucket.)`
          : 'Upload failed'
      );
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const previewStoragePath = `${targetFolder}/${sanitizeStorageFileName(
    fileNameHint.trim() || 'image-name'
  )}.webp`;

  return (
    <ModalDialog onClose={onClose} ariaLabelledBy={titleId} panelClassName="w-full max-w-2xl">
      {({ requestClose }) => {
        requestCloseRef.current = requestClose;
        return (
          <div className="flex max-h-[85vh] w-full flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
              <h3 id={titleId} className="flex items-center gap-2 text-base font-semibold text-white">
                <ImageIcon className="h-4 w-4 text-amber-400" />
                Choose Portrait / Icon
              </h3>
              <button
                type="button"
                aria-label="Close icon picker"
                onClick={requestClose}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex gap-2 border-b border-slate-800 px-5 py-2.5">
              <button
                type="button"
                onClick={() => setTab('gallery')}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                  tab === 'gallery'
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                Gallery
              </button>
              <button
                type="button"
                onClick={() => setTab('upload')}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
                  tab === 'upload'
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {isSupabaseReady ? <Cloud className="h-3.5 w-3.5" /> : <Upload className="h-3.5 w-3.5" />}
                {isSupabaseReady ? 'Upload to Cloud' : 'Upload File'}
              </button>
              <button
                type="button"
                onClick={() => setTab('url')}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
                  tab === 'url'
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                <Link2 className="h-3.5 w-3.5" />
                Image URL
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {tab === 'gallery' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative min-w-[180px] flex-1">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={gallerySearch}
                        onChange={(e) => setGallerySearch(e.target.value)}
                        placeholder="Filter gallery images..."
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 py-1.5 pl-8 pr-3 text-xs text-white focus:border-amber-400 focus:outline-none"
                      />
                    </div>
                    {isSupabaseReady && (
                      <button
                        type="button"
                        onClick={() => void refreshCloudGallery()}
                        disabled={cloudStatus === 'loading'}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/40 bg-indigo-950/35 px-2.5 py-1.5 text-[11px] font-semibold text-indigo-200 hover:border-indigo-400 disabled:opacity-50"
                        title="Refresh images from Supabase Storage bucket (fma-assets)"
                      >
                        <RefreshCw
                          className={`h-3 w-3 ${cloudStatus === 'loading' ? 'animate-spin' : ''}`}
                        />
                        {cloudStatus === 'loading' ? 'Syncing...' : 'Sync Cloud'}
                      </button>
                    )}
                  </div>

                  {isSupabaseReady && cloudMessage && (
                    <div
                      className={`rounded-lg border px-3 py-1.5 text-[11px] ${
                        cloudStatus === 'error'
                          ? 'border-rose-500/40 bg-rose-950/20 text-rose-200'
                          : 'border-indigo-500/30 bg-indigo-950/20 text-indigo-200'
                      }`}
                    >
                      {cloudStatus === 'error' ? `Cloud gallery: ${cloudMessage}` : cloudMessage}
                    </div>
                  )}

                  {galleryGroups.length === 0 ? (
                    <p className="py-8 text-center text-xs text-slate-500">
                      No images match &ldquo;{gallerySearch}&rdquo;.
                    </p>
                  ) : (
                    galleryGroups.map((group) => (
                      <div key={group.title}>
                        <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                          {group.title} ({group.items.length})
                        </h4>
                        <div className="grid grid-cols-4 gap-2.5 sm:grid-cols-5">
                          {group.items.map((item) => (
                            <button
                              key={item.path}
                              type="button"
                              title={item.label}
                              onClick={() => {
                                onSelect(item.path);
                                requestClose();
                              }}
                              className={`group flex flex-col items-center rounded-xl border p-2 text-center transition ${
                                currentIcon === item.path
                                  ? 'border-amber-400 bg-amber-500/15'
                                  : 'border-slate-800 bg-slate-950/60 hover:border-slate-600'
                              }`}
                            >
                              <img
                                src={resolveAssetUrl(item.path)}
                                alt={item.label}
                                loading="lazy"
                                decoding="async"
                                className="h-14 w-14 rounded-lg object-cover"
                              />
                              <span className="mt-1.5 line-clamp-1 text-[11px] text-slate-300 group-hover:text-white">
                                {item.label}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {tab === 'upload' && (
                <div className="space-y-4">
                  {isSupabaseReady && (
                    <div className="grid gap-3 rounded-xl border border-indigo-500/30 bg-indigo-950/15 p-3.5 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-indigo-200">
                          Supabase Folder
                        </label>
                        <select
                          value={targetFolder}
                          onChange={(e) => setTargetFolder(e.target.value as StorageAssetFolder)}
                          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white focus:border-amber-400 focus:outline-none"
                        >
                          {FOLDER_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label} ({opt.value}/)
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-indigo-200">
                          File Name (Optional)
                        </label>
                        <input
                          type="text"
                          value={fileNameHint}
                          onChange={(e) => setFileNameHint(e.target.value)}
                          placeholder="Uses uploaded filename"
                          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white focus:border-amber-400 focus:outline-none"
                        />
                      </div>
                      <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="font-mono text-indigo-300">
                          Bucket path: fma-assets/{previewStoragePath}
                        </span>
                        <label className="inline-flex items-center gap-1.5 text-slate-300">
                          <span>Size:</span>
                          <select
                            value={maxRes}
                            onChange={(e) => setMaxRes(e.target.value as '512' | 'original')}
                            className="rounded border border-slate-700 bg-slate-950 px-2 py-0.5 text-[11px] text-white"
                          >
                            <option value="512">512px WebP (Recommended)</option>
                            <option value="original">Original Size WebP</option>
                          </select>
                        </label>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-700 bg-slate-950/50 p-8 text-center">
                    {isSupabaseReady ? (
                      <Cloud className="mb-3 h-8 w-8 text-indigo-400" />
                    ) : (
                      <Upload className="mb-3 h-8 w-8 text-amber-400" />
                    )}
                    <p className="mb-1 text-sm font-medium text-slate-200">
                      {isSupabaseReady
                        ? 'Upload directly to Supabase Storage (fma-assets)'
                        : 'Upload a custom portrait or skill icon'}
                    </p>
                    <p className="mb-4 max-w-md text-xs text-slate-400">
                      {isSupabaseReady
                        ? 'Stores the image in your cloud bucket and saves a lightweight public HTTPS URL on this entry — keeping GitHub Pages and Postgres fast and tiny.'
                        : 'Currently in Local mode: resized to 256px WebP data URL. Switch to Supabase mode to store high-res images in cloud storage.'}
                    </p>
                    <label
                      className={`cursor-pointer rounded-lg px-4 py-2 text-xs font-semibold transition ${
                        uploading
                          ? 'pointer-events-none bg-slate-700 text-slate-300'
                          : isSupabaseReady
                          ? 'bg-indigo-500 text-white hover:bg-indigo-400'
                          : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                      }`}
                    >
                      {uploading ? 'Uploading...' : 'Choose Image File'}
                      <input
                        type="file"
                        accept="image/*"
                        disabled={uploading}
                        onChange={handleFile}
                        className="hidden"
                      />
                    </label>
                    {error && <p className="mt-3 text-xs text-rose-400">{error}</p>}
                  </div>
                </div>
              )}

              {tab === 'url' && (
                <div className="space-y-4">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-300">
                      Direct Image URL
                    </label>
                    <input
                      type="url"
                      value={urlInput}
                      onChange={(e) => setUrlInput(e.target.value)}
                      placeholder="https://..."
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                  {urlInput && (
                    <div className="flex items-center gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                      <img
                        src={resolveAssetUrl(urlInput)}
                        alt="Preview"
                        className="h-16 w-16 rounded-lg object-cover"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).src = resolveAssetUrl(
                            'assets/images/Empty.png'
                          );
                        }}
                      />
                      <span className="text-xs text-slate-400">Live preview</span>
                    </div>
                  )}
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        if (urlInput.trim()) {
                          onSelect(urlInput.trim());
                          requestClose();
                        }
                      }}
                      className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400"
                    >
                      Apply URL
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      }}
    </ModalDialog>
  );
}
