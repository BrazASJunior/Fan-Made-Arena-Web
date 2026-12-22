import React, { useId, useMemo, useRef, useState } from 'react';
import { Image as ImageIcon, Link2, Search, Upload, X } from 'lucide-react';
import localAssets from 'virtual:local-assets';
import { useDatabase } from '../../context/DatabaseContext';
import { buildDynamicAssetGallery, resolveAssetUrl } from '../../utils/assets';
import { ModalDialog } from './ModalDialog';

interface IconPickerModalProps {
  currentIcon: string;
  onSelect: (iconPath: string) => void;
  onClose: () => void;
}

function resizeImageFile(file: File, maxSize = 256): Promise<string> {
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

export function IconPickerModal({ currentIcon, onSelect, onClose }: IconPickerModalProps) {
  const { db } = useDatabase();
  const titleId = useId();
  const requestCloseRef = useRef<() => void>(onClose);
  const [tab, setTab] = useState<'gallery' | 'url' | 'upload'>('gallery');
  const [urlInput, setUrlInput] = useState(currentIcon);
  const [gallerySearch, setGallerySearch] = useState('');
  const [error, setError] = useState('');

  const galleryGroups = useMemo(() => {
    const allGroups = buildDynamicAssetGallery(db, localAssets);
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
  }, [db, gallerySearch]);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      const dataUrl = await resizeImageFile(file, 256);
      onSelect(dataUrl);
      requestCloseRef.current();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    }
  };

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
            onClick={() => setTab('gallery')}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
              tab === 'gallery' ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            Built-in Gallery
          </button>
          <button
            onClick={() => setTab('upload')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
              tab === 'upload' ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Upload className="h-3.5 w-3.5" />
            Upload File
          </button>
          <button
            onClick={() => setTab('url')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
              tab === 'url' ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Link2 className="h-3.5 w-3.5" />
            Image URL
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'gallery' && (
            <div className="space-y-4">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={gallerySearch}
                  onChange={(e) => setGallerySearch(e.target.value)}
                  placeholder="Filter gallery images..."
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 py-1.5 pl-8 pr-3 text-xs text-white focus:border-amber-400 focus:outline-none"
                />
              </div>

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
            <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-700 bg-slate-950/50 p-8 text-center">
              <Upload className="mb-3 h-8 w-8 text-amber-400" />
              <p className="mb-1 text-sm font-medium text-slate-200">
                Upload a custom portrait or skill icon
              </p>
              <p className="mb-4 text-xs text-slate-400">
                Automatically resized to 256px WebP so it saves cleanly in LocalStorage, Grist, or Supabase and syncs over P2P!
              </p>
              <label className="cursor-pointer rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400">
                Choose Image File
                <input type="file" accept="image/*" onChange={handleFile} className="hidden" />
              </label>
              {error && <p className="mt-3 text-xs text-red-400">{error}</p>}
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
                      (e.currentTarget as HTMLImageElement).src = resolveAssetUrl('assets/images/Empty.png');
                    }}
                  />
                  <span className="text-xs text-slate-400">Live preview</span>
                </div>
              )}
              <div className="flex justify-end">
                <button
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
