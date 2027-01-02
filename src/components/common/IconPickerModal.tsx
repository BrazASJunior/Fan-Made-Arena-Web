import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Cloud,
  Download,
  FlipHorizontal2,
  FlipVertical2,
  FolderInput,
  Grid3x3,
  Image as ImageIcon,
  Layers,
  Link2,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Search,
  Trash2,
  Upload,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import localAssets from 'virtual:local-assets';
import { useDatabase } from '../../context/DatabaseContext';
import {
  convertBlobToWebp,
  deleteSupabaseStorageAssets,
  downloadSupabaseStorageAssetsZip,
  listSupabaseStorageAssets,
  moveSupabaseStorageAsset,
  sanitizeStorageFileName,
  uploadImageToSupabaseStorage,
  type StorageAssetFolder,
} from '../../db/supabaseAdapter';
import type { EntityCollection, FMThingBase, GameDatabase } from '../../types/game';
import {
  EMPTY_ICON_PATH,
  areSameBaseAsset,
  buildDynamicAssetGallery,
  buildHeroFolderAssetGallery,
  findIconReferencesInDatabase,
  formatStorageBytes,
  getAssetFolderKey,
  remapIconUrlInDatabase,
  stripAssetFragment,
  summarizeCloudStorageUsage,
  type AssetGalleryGroups,
  type GalleryAssetItem,
  type GalleryFolderSection,
  type IconReferenceEntry,
} from '../../utils/assets';
import {
  DEFAULT_ICON_TRANSFORM,
  applyIconTransformToUrl,
  describeIconTransform,
  hasIconTransform,
  parseIconTransform,
  type IconTransform,
} from '../../utils/iconTransform';
import { triggerBlobDownload } from '../../utils/zip';
import { AssetImg } from './AssetImg';
import { ModalDialog } from './ModalDialog';

interface IconPickerModalProps {
  currentIcon: string;
  defaultFolder?: StorageAssetFolder;
  defaultNameHint?: string;
  defaultHeroFolderId?: string;
  draftOverlay?: { collection: EntityCollection; entity: FMThingBase };
  onRetargetDeletedUrls?: (deletedUrls: string[]) => void;
  onSelect: (iconPath: string) => void;
  onClose: () => void;
}

const FOLDER_OPTIONS: Array<{ value: StorageAssetFolder; label: string }> = [
  { value: 'characters', label: 'Characters' },
  { value: 'skills', label: 'Skills & Actions' },
  { value: 'elements', label: 'Elements & Minions' },
  { value: 'universes', label: 'Universes' },
];

const COLOR_PRESETS: Array<{ label: string; patch: Partial<IconTransform> }> = [
  { label: 'Normal', patch: { invert: false, hue: 0, grayscale: 0, brightness: 100, contrast: 100, saturate: 100 } },
  { label: 'Invert', patch: { invert: true, hue: 0, grayscale: 0, brightness: 100, contrast: 100, saturate: 100 } },
  { label: 'Crimson', patch: { invert: false, hue: 345, grayscale: 0, brightness: 100, contrast: 105, saturate: 135 } },
  { label: 'Emerald', patch: { invert: false, hue: 115, grayscale: 0, brightness: 100, contrast: 105, saturate: 125 } },
  { label: 'Frost', patch: { invert: false, hue: 195, grayscale: 0, brightness: 110, contrast: 105, saturate: 120 } },
  { label: 'Void', patch: { invert: false, hue: 270, grayscale: 0, brightness: 85, contrast: 120, saturate: 115 } },
  { label: 'Gold', patch: { invert: false, hue: 42, grayscale: 0, brightness: 110, contrast: 105, saturate: 145 } },
  { label: 'Mono', patch: { invert: false, hue: 0, grayscale: 100, brightness: 100, contrast: 115, saturate: 100 } },
];

interface TransformSliderProps {
  label: string;
  value: number;
  defaultValue: number;
  min: number;
  max: number;
  step: number;
  format: (v: number) => string;
  onChange: (v: number) => void;
}

function TransformSlider({
  label,
  value,
  defaultValue,
  min,
  max,
  step,
  format,
  onChange,
}: TransformSliderProps) {
  const isModified = Math.abs(value - defaultValue) > 0.001;
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11px]">
        <button
          type="button"
          onClick={() => onChange(defaultValue)}
          title={isModified ? `Click to reset ${label}` : label}
          className={`font-medium transition ${
            isModified ? 'text-amber-300 hover:text-amber-200' : 'text-slate-300'
          }`}
        >
          {label}
        </button>
        <span className={`font-mono text-[10px] ${isModified ? 'text-amber-200' : 'text-slate-500'}`}>
          {format(value)}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-slate-800 accent-amber-400"
      />
    </div>
  );
}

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

function getFileExtBadge(item: GalleryAssetItem): string | null {
  const source = item.storagePath ?? item.path;
  const clean = source.split('#')[0].split('?')[0];
  const dot = clean.lastIndexOf('.');
  const slash = clean.lastIndexOf('/');
  if (dot <= slash) return null;
  const ext = clean.slice(dot + 1).toLowerCase();
  if (!ext || ext.length > 5) return null;
  return `.${ext}`;
}

export function IconPickerModal({
  currentIcon,
  defaultFolder = 'elements',
  defaultNameHint = '',
  defaultHeroFolderId,
  draftOverlay,
  onRetargetDeletedUrls,
  onSelect,
  onClose,
}: IconPickerModalProps) {
  const { db, config, updateAssetFolders, replaceDatabaseAndPush } = useDatabase();
  const titleId = useId();
  const requestCloseRef = useRef<() => void>(onClose);
  const [tab, setTab] = useState<'gallery' | 'edit' | 'url' | 'upload'>('gallery');
  const [urlInput, setUrlInput] = useState(currentIcon);
  const [gallerySearch, setGallerySearch] = useState('');
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const input = fileInputRef.current;
    if (!input) return;
    const stopCancelBubble = (event: Event) => {
      event.stopPropagation();
    };
    input.addEventListener('cancel', stopCancelBubble);
    return () => input.removeEventListener('cancel', stopCancelBubble);
  }, [tab]);

  // Non-destructive icon transform editor state (#fx=...)
  const [editBaseUrl, setEditBaseUrl] = useState(() => stripAssetFragment(currentIcon));
  const [editTransform, setEditTransform] = useState<IconTransform>(() => parseIconTransform(currentIcon));
  const [showGrid, setShowGrid] = useState(false);
  const [isDraggingStage, setIsDraggingStage] = useState(false);
  const dragOriginRef = useRef<{ clientX: number; clientY: number; x: number; y: number } | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  // Gallery grouping & cloud management state
  const [groupByHero, setGroupByHero] = useState(true);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [manageMode, setManageMode] = useState(false);
  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(() => new Set());
  const [pendingDeleteItems, setPendingDeleteItems] = useState<GalleryAssetItem[] | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [actionProgress, setActionProgress] = useState('');

  // Relocate / Rename state
  const [pendingMoveItems, setPendingMoveItems] = useState<GalleryAssetItem[] | null>(null);
  const [moveGalleryFolder, setMoveGalleryFolder] = useState<string>('keep');
  const [moveStorageFolder, setMoveStorageFolder] = useState<StorageAssetFolder | 'keep'>('keep');
  const [moveFileName, setMoveFileName] = useState('');
  const [moving, setMoving] = useState(false);

  // Supabase Storage upload settings
  const [targetFolder, setTargetFolder] = useState<StorageAssetFolder>(defaultFolder);
  const [uploadGalleryFolder, setUploadGalleryFolder] = useState<string>(
    defaultHeroFolderId ? `hero:${defaultHeroFolderId}` : 'auto'
  );
  const [fileNameHint, setFileNameHint] = useState(defaultNameHint);
  const [maxRes, setMaxRes] = useState<'original' | '1024' | '512'>('original');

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

  // Overlay the active unsaved Forge draft so newly uploaded/edited icons appear immediately
  const effectiveDb = useMemo<GameDatabase>(() => {
    if (!draftOverlay) return db;
    const col = draftOverlay.collection;
    const existingList = (db[col] ?? []) as FMThingBase[];
    const idx = existingList.findIndex((item) => item.id === draftOverlay.entity.id);
    const nextList =
      idx >= 0
        ? existingList.map((item, i) => (i === idx ? draftOverlay.entity : item))
        : [...existingList, draftOverlay.entity];
    return { ...db, [col]: nextList };
  }, [db, draftOverlay]);

  const rawFolders = useMemo<GalleryFolderSection[]>(() => {
    if (groupByHero) {
      return buildHeroFolderAssetGallery(effectiveDb, localAssets, cloudAssets);
    }
    return buildDynamicAssetGallery(effectiveDb, localAssets, cloudAssets).map((section) => ({
      key: `type:${section.title}`,
      kind: section.title === 'Universes & Misc' ? 'universes' : 'unassigned',
      title: section.title,
      items: section.items,
    }));
  }, [effectiveDb, cloudAssets, groupByHero]);

  const allCloudItems = useMemo(() => {
    const out: GalleryAssetItem[] = [];
    const seen = new Set<string>();
    for (const folder of rawFolders) {
      for (const item of folder.items) {
        if (item.source === 'cloud' && item.storagePath && !seen.has(item.storagePath)) {
          seen.add(item.storagePath);
          out.push(item);
        }
      }
    }
    return out;
  }, [rawFolders]);

  const filteredFolders = useMemo(() => {
    const q = gallerySearch.trim().toLowerCase();
    if (!q) return rawFolders;
    return rawFolders
      .map((folder) => ({
        ...folder,
        items: folder.items.filter(
          (item) =>
            item.label.toLowerCase().includes(q) ||
            item.path.toLowerCase().includes(q) ||
            (item.storagePath ?? '').toLowerCase().includes(q) ||
            folder.title.toLowerCase().includes(q)
        ),
      }))
      .filter((folder) => folder.items.length > 0);
  }, [rawFolders, gallerySearch]);

  const pendingDeleteRefs = useMemo<Array<{ item: GalleryAssetItem; refs: IconReferenceEntry[] }>>(
    () =>
      (pendingDeleteItems ?? [])
        .map((item) => ({ item, refs: findIconReferencesInDatabase(effectiveDb, item.path) }))
        .filter((entry) => entry.refs.length > 0),
    [pendingDeleteItems, effectiveDb]
  );

  const sortedHeroes = useMemo(
    () => [...(effectiveDb.heroes ?? [])].sort((a, b) => a.name.localeCompare(b.name)),
    [effectiveDb.heroes]
  );

  const openMovePanel = (items: GalleryAssetItem[]) => {
    if (items.length === 0) return;
    setPendingDeleteItems(null);
    setPendingMoveItems(items);
    if (items.length === 1) {
      const only = items[0];
      const existingOverride = effectiveDb.assetFolders?.[getAssetFolderKey(only.path)];
      setMoveGalleryFolder(existingOverride ?? 'auto');
      if (only.storagePath) {
        const slash = only.storagePath.indexOf('/');
        const folderPart = slash > 0 ? only.storagePath.slice(0, slash) : 'elements';
        const filePart = slash > 0 ? only.storagePath.slice(slash + 1) : only.storagePath;
        const dot = filePart.lastIndexOf('.');
        setMoveStorageFolder(
          FOLDER_OPTIONS.some((o) => o.value === folderPart)
            ? (folderPart as StorageAssetFolder)
            : 'elements'
        );
        setMoveFileName(dot > 0 ? filePart.slice(0, dot) : filePart);
      } else {
        setMoveStorageFolder('keep');
        setMoveFileName('');
      }
    } else {
      setMoveGalleryFolder('keep');
      setMoveStorageFolder('keep');
      setMoveFileName('');
    }
  };

  const handleConfirmMove = async () => {
    if (!pendingMoveItems || pendingMoveItems.length === 0) return;
    const isSingle = pendingMoveItems.length === 1;
    setMoving(true);
    setActionProgress(`Relocating ${pendingMoveItems.length} image${isSingle ? '' : 's'}...`);
    try {
      let workingDb = structuredClone(db);
      let dbChanged = false;
      const nextFolders: Record<string, string> = { ...(workingDb.assetFolders ?? {}) };
      let foldersChanged = false;
      let movedCloudCount = 0;
      let totalRemappedRefs = 0;

      for (const item of pendingMoveItems) {
        let effectiveUrl = item.path;

        // 1. Move/Rename inside Supabase Storage if requested & item is cloud
        if (
          isSupabaseReady &&
          item.source === 'cloud' &&
          item.storagePath &&
          (moveStorageFolder !== 'keep' || (isSingle && moveFileName.trim().length > 0))
        ) {
          const origSlash = item.storagePath.indexOf('/');
          const origFolder = (origSlash > 0 ? item.storagePath.slice(0, origSlash) : 'elements') as StorageAssetFolder;
          const origFile = origSlash > 0 ? item.storagePath.slice(origSlash + 1) : item.storagePath;
          const origDot = origFile.lastIndexOf('.');
          const origStem = origDot > 0 ? origFile.slice(0, origDot) : origFile;
          const origExt = origDot > 0 ? origFile.slice(origDot + 1).toLowerCase() : 'webp';

          const targetCloudFolder = moveStorageFolder === 'keep' ? origFolder : moveStorageFolder;
          const targetStem =
            isSingle && moveFileName.trim()
              ? sanitizeStorageFileName(moveFileName)
              : origStem;
          const expectedTargetPath = `${targetCloudFolder}/${targetStem}.${origExt}`;

          if (expectedTargetPath !== item.storagePath) {
            const moved = await moveSupabaseStorageAsset(
              config.supabase,
              item.storagePath,
              targetCloudFolder,
              targetStem
            );
            movedCloudCount += 1;
            const remapped = remapIconUrlInDatabase(workingDb, item.path, moved.publicUrl);
            workingDb = remapped.nextDb;
            totalRemappedRefs += remapped.replacedCount;
            dbChanged = true;

            // Update active item reference if currentIcon pointed here
            if (areSameBaseAsset(currentIcon, item.path)) {
              const hashIdx = currentIcon.indexOf('#');
              const suffix = hashIdx >= 0 ? currentIcon.slice(hashIdx) : '';
              onSelect(`${moved.publicUrl}${suffix}`);
            }

            // Keep working folder overrides in sync with migrated key
            const oldKey = getAssetFolderKey(item.path);
            const newKey = getAssetFolderKey(moved.publicUrl);
            if (oldKey !== newKey && nextFolders[oldKey]) {
              nextFolders[newKey] = nextFolders[oldKey];
              delete nextFolders[oldKey];
              foldersChanged = true;
            }
            effectiveUrl = moved.publicUrl;
          }
        }

        // 2. Apply Gallery Hero Folder override if requested
        if (moveGalleryFolder !== 'keep') {
          const key = getAssetFolderKey(effectiveUrl);
          if (moveGalleryFolder === 'auto') {
            if (nextFolders[key]) {
              delete nextFolders[key];
              foldersChanged = true;
            }
          } else if (nextFolders[key] !== moveGalleryFolder) {
            nextFolders[key] = moveGalleryFolder;
            foldersChanged = true;
          }
        }
      }

      if (dbChanged) {
        if (foldersChanged) {
          workingDb.assetFolders = nextFolders;
        }
        await replaceDatabaseAndPush(workingDb);
      } else if (foldersChanged) {
        await updateAssetFolders(nextFolders);
      }

      setPendingMoveItems(null);
      if (isSupabaseReady && movedCloudCount > 0) {
        await refreshCloudGallery();
      }
      setCloudStatus('ok');
      const parts: string[] = [];
      if (movedCloudCount > 0) {
        parts.push(`Moved ${movedCloudCount} cloud file${movedCloudCount === 1 ? '' : 's'}`);
      }
      if (totalRemappedRefs > 0) {
        parts.push(`updated ${totalRemappedRefs} DB reference${totalRemappedRefs === 1 ? '' : 's'}`);
      }
      if (moveGalleryFolder !== 'keep') {
        parts.push(
          moveGalleryFolder === 'auto' ? 'reset folder to Auto' : 'updated Gallery folder'
        );
      }
      setCloudMessage(parts.length > 0 ? `${parts.join(', ')}.` : 'No changes needed.');
    } catch (err) {
      setCloudStatus('error');
      setCloudMessage(err instanceof Error ? err.message : 'Failed to move/rename image.');
    } finally {
      setMoving(false);
      setActionProgress('');
    }
  };

  const toggleGroupCollapsed = (groupId: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
  };

  const toggleSelectPath = (storagePath: string) => {
    setSelectedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(storagePath)) next.delete(storagePath);
      else next.add(storagePath);
      return next;
    });
  };

  const handleToggleManageMode = () => {
    setManageMode((prev) => {
      if (prev) {
        setSelectedPaths(new Set());
        setPendingDeleteItems(null);
      }
      return !prev;
    });
  };

  const handleSelectAllCloud = () => {
    setSelectedPaths(
      new Set(allCloudItems.map((item) => item.storagePath!).filter(Boolean))
    );
  };

  const handleRequestBulkDelete = () => {
    const items = allCloudItems.filter(
      (item) => item.storagePath && selectedPaths.has(item.storagePath)
    );
    if (items.length > 0) setPendingDeleteItems(items);
  };

  const handleConfirmDelete = async () => {
    if (!pendingDeleteItems || pendingDeleteItems.length === 0) return;
    const itemsToDelete = pendingDeleteItems;
    const paths = itemsToDelete
      .map((item) => item.storagePath)
      .filter((p): p is string => Boolean(p));
    if (paths.length === 0) {
      setPendingDeleteItems(null);
      return;
    }

    setDeleting(true);
    setActionProgress(`Deleting ${paths.length} cloud image${paths.length === 1 ? '' : 's'}...`);
    try {
      const res = await deleteSupabaseStorageAssets(config.supabase, paths);
      const deletedUrls = itemsToDelete.map((item) => item.path);

      // Retarget every DB reference using deleted URLs back to Empty.png and clean folder overrides
      let workingDb = structuredClone(db);
      let totalRetargeted = 0;
      let foldersChanged = false;
      for (const url of deletedUrls) {
        const prevFolderCount = Object.keys(workingDb.assetFolders ?? {}).length;
        const remapped = remapIconUrlInDatabase(workingDb, url, EMPTY_ICON_PATH, {
          preserveFragment: false,
          deleteFolderOverride: true,
        });
        workingDb = remapped.nextDb;
        totalRetargeted += remapped.replacedCount;
        if (Object.keys(workingDb.assetFolders ?? {}).length !== prevFolderCount) {
          foldersChanged = true;
        }
      }
      if (totalRetargeted > 0 || foldersChanged) {
        await replaceDatabaseAndPush(workingDb);
      }

      if (deletedUrls.some((url) => areSameBaseAsset(currentIcon, url))) {
        onSelect(EMPTY_ICON_PATH);
      }
      if (deletedUrls.some((url) => areSameBaseAsset(editBaseUrl, url))) {
        setEditBaseUrl('');
        setEditTransform({ ...DEFAULT_ICON_TRANSFORM });
      }
      onRetargetDeletedUrls?.(deletedUrls);

      setPendingDeleteItems(null);
      setSelectedPaths((prev) => {
        const next = new Set(prev);
        for (const p of res.deleted) next.delete(p);
        return next;
      });
      await refreshCloudGallery();
      setCloudStatus('ok');
      setCloudMessage(
        `Deleted ${res.deleted.length} cloud image${res.deleted.length === 1 ? '' : 's'}` +
          (totalRetargeted > 0
            ? ` and retargeted ${totalRetargeted} reference${totalRetargeted === 1 ? '' : 's'} to Empty.`
            : ' from fma-assets.')
      );
    } catch (err) {
      setCloudStatus('error');
      setCloudMessage(err instanceof Error ? err.message : 'Failed to delete cloud images.');
    } finally {
      setDeleting(false);
      setActionProgress('');
    }
  };

  const handleDownloadZip = async () => {
    const targets =
      selectedPaths.size > 0
        ? allCloudItems.filter((item) => item.storagePath && selectedPaths.has(item.storagePath))
        : allCloudItems;

    if (targets.length === 0) {
      setCloudStatus('error');
      setCloudMessage('No cloud images available to download.');
      return;
    }

    setDownloading(true);
    setActionProgress(`Preparing ZIP (${targets.length} images)...`);
    try {
      const res = await downloadSupabaseStorageAssetsZip(targets, ({ done, total, label }) => {
        setActionProgress(
          total === 0 ? 'No images found.' : `Downloading ${done}/${total}: ${label}`
        );
      });
      const dateStamp = new Date().toISOString().slice(0, 10);
      triggerBlobDownload(res.blob, `fma-assets-${dateStamp}.zip`);
      setCloudStatus(res.failed.length === 0 ? 'ok' : 'error');
      setCloudMessage(
        `Downloaded ${res.downloadedCount} image${res.downloadedCount === 1 ? '' : 's'} as ZIP` +
          (res.failed.length > 0 ? ` (${res.failed.length} failed)` : '.')
      );
    } catch (err) {
      setCloudStatus('error');
      setCloudMessage(err instanceof Error ? err.message : 'ZIP download failed.');
    } finally {
      setDownloading(false);
      setActionProgress('');
    }
  };

  const openInTransformEditor = useCallback(
    (rawUrl: string) => {
      const cleanPath = stripAssetFragment(rawUrl);
      if (!cleanPath) return;
      setEditBaseUrl(cleanPath);
      if (rawUrl.includes('#fx=')) {
        setEditTransform(parseIconTransform(rawUrl));
      } else if (areSameBaseAsset(cleanPath, currentIcon)) {
        setEditTransform(parseIconTransform(currentIcon));
      } else {
        setEditTransform({ ...DEFAULT_ICON_TRANSFORM });
      }
      setTab('edit');
    },
    [currentIcon]
  );

  const storageUsage = useMemo(() => summarizeCloudStorageUsage(cloudAssets), [cloudAssets]);

  const formatBytes = (bytes: number): string => formatStorageBytes(bytes);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setUploading(true);
    try {
      if (isSupabaseReady) {
        const limit = maxRes === '1024' ? 1024 : maxRes === '512' ? 512 : null;
        setUploadStatus(`Converting ${formatBytes(file.size)} image to WebP...`);
        const webpBlob = await convertBlobToWebp(file, limit);
        const chosenName = fileNameHint.trim() || file.name;
        const ext =
          webpBlob.type === 'image/png'
            ? 'png'
            : webpBlob.type === 'image/jpeg'
            ? 'jpg'
            : 'webp';
        setUploadStatus(
          `Uploading ${formatBytes(webpBlob.size)} to ${targetFolder}/${sanitizeStorageFileName(chosenName)}.${ext}...`
        );
        const { publicUrl } = await uploadImageToSupabaseStorage(
          config.supabase,
          webpBlob,
          targetFolder,
          chosenName,
          ext
        );
        if (uploadGalleryFolder !== 'auto') {
          const nextFolders = {
            ...(db.assetFolders ?? {}),
            [getAssetFolderKey(publicUrl)]: uploadGalleryFolder,
          };
          await updateAssetFolders(nextFolders);
        }
        await refreshCloudGallery();
        openInTransformEditor(publicUrl);
      } else {
        setUploadStatus(`Resizing ${formatBytes(file.size)} image...`);
        const dataUrl = await resizeImageToDataUrl(file, 256);
        openInTransformEditor(dataUrl);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? `${err.message} (Make sure you ran the latest Supabase SQL schema including the fma-assets bucket.)`
          : 'Upload failed'
      );
    } finally {
      setUploadStatus('');
      setUploading(false);
      e.target.value = '';
    }
  };

  const previewStoragePath = `${targetFolder}/${sanitizeStorageFileName(
    fileNameHint.trim() || 'image-name'
  )}.webp`;

  const isSearching = gallerySearch.trim().length > 0;

  const renderAssetTile = (item: GalleryAssetItem) => {
    const isCloud = item.source === 'cloud' && Boolean(item.storagePath);
    const isSelected = Boolean(item.storagePath && selectedPaths.has(item.storagePath));
    const isCurrent = areSameBaseAsset(currentIcon, item.path);
    const extBadge = manageMode && isCloud ? getFileExtBadge(item) : null;
    const disabledInManage = manageMode && !isCloud;

    return (
      <div key={`${item.source ?? 'x'}:${item.path}`} className="group relative">
        <button
          type="button"
          disabled={disabledInManage}
          title={item.storagePath ? `${item.label} (${item.storagePath})` : item.label}
          onClick={() => {
            if (manageMode) {
              if (isCloud && item.storagePath) {
                toggleSelectPath(item.storagePath);
              }
              return;
            }
            openInTransformEditor(item.path);
          }}
          className={`flex w-full flex-col items-center rounded-xl border p-2 text-center transition ${
            disabledInManage
              ? 'cursor-not-allowed border-slate-800/60 bg-slate-950/30 opacity-45'
              : isSelected
              ? 'border-indigo-400 bg-indigo-500/20 ring-1 ring-indigo-400/50'
              : isCurrent
              ? 'border-amber-400 bg-amber-500/15'
              : 'border-slate-800 bg-slate-950/60 hover:border-slate-600'
          }`}
        >
          <AssetImg
            src={item.path}
            alt={item.label}
            loading="lazy"
            decoding="async"
            className="h-14 w-14 rounded-lg"
          />
          <span className="mt-1.5 line-clamp-1 w-full text-[11px] text-slate-300 group-hover:text-white">
            {item.label}
          </span>
          {manageMode && (
            <span className="mt-0.5 line-clamp-1 font-mono text-[9px] text-slate-500">
              {isCloud
                ? `${extBadge ?? 'cloud'}${typeof item.sizeBytes === 'number' ? ` · ${formatStorageBytes(item.sizeBytes)}` : ''}`
                : item.source === 'custom'
                ? 'Custom'
                : 'Local'}
            </span>
          )}
        </button>

        {/* Quick hover move / relocate button */}
        {!manageMode && (
          <button
            type="button"
            aria-label={`Move or relocate ${item.label}`}
            title="Move folder / rename"
            onClick={(e) => {
              e.stopPropagation();
              openMovePanel([item]);
            }}
            className="absolute left-1 top-1 hidden h-6 w-6 items-center justify-center rounded-md border border-indigo-400/50 bg-slate-950/90 text-indigo-300 shadow hover:bg-indigo-500 hover:text-white group-hover:flex focus:flex"
          >
            <FolderInput className="h-3 w-3" />
          </button>
        )}

        {/* Selection checkbox indicator in Manage mode */}
        {manageMode && isCloud && (
          <div
            className={`pointer-events-none absolute left-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded border ${
              isSelected
                ? 'border-indigo-300 bg-indigo-500 text-white'
                : 'border-slate-500 bg-slate-950/80'
            }`}
          >
            {isSelected && <Check className="h-3 w-3 stroke-[3]" />}
          </div>
        )}

        {/* Quick hover delete button for single cloud images */}
        {!manageMode && isSupabaseReady && isCloud && (
          <button
            type="button"
            aria-label={`Delete ${item.label} from cloud`}
            title={`Delete ${item.storagePath} from Supabase Storage`}
            onClick={(e) => {
              e.stopPropagation();
              setPendingDeleteItems([item]);
            }}
            className="absolute right-1 top-1 hidden h-6 w-6 items-center justify-center rounded-md border border-rose-500/50 bg-slate-950/90 text-rose-300 shadow hover:bg-rose-600 hover:text-white group-hover:flex focus:flex"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        )}
      </div>
    );
  };

  return (
    <ModalDialog
      onClose={onClose}
      dismissible={!uploading && !deleting && !downloading && !moving}
      ariaLabelledBy={titleId}
      panelClassName="w-full max-w-3xl"
    >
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

            <div className="flex flex-wrap gap-2 border-b border-slate-800 px-5 py-2.5">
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
                onClick={() => {
                  if (!editBaseUrl && currentIcon) {
                    setEditBaseUrl(stripAssetFragment(currentIcon));
                    setEditTransform(parseIconTransform(currentIcon));
                  }
                  setTab('edit');
                }}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
                  tab === 'edit'
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                <Wand2 className="h-3.5 w-3.5" />
                Edit / Transform
                {hasIconTransform(editTransform) && (
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      tab === 'edit' ? 'bg-slate-950' : 'bg-amber-400'
                    }`}
                  />
                )}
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
                  {/* Toolbar */}
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative min-w-[170px] flex-1">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={gallerySearch}
                        onChange={(e) => setGallerySearch(e.target.value)}
                        placeholder="Filter gallery images or hero..."
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 py-1.5 pl-8 pr-3 text-xs text-white focus:border-amber-400 focus:outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setGroupByHero((prev) => !prev)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                        groupByHero
                          ? 'border-amber-400/60 bg-amber-500/15 text-amber-200'
                          : 'border-slate-700 bg-slate-800/70 text-slate-300 hover:border-slate-500'
                      }`}
                      title="Organize all images into single-level character-focused folders (off = group by type)"
                    >
                      <Users className="h-3 w-3" />
                      By Hero
                    </button>
                    {isSupabaseReady && (
                      <>
                        <button
                          type="button"
                          onClick={() => void refreshCloudGallery()}
                          disabled={cloudStatus === 'loading' || deleting || downloading}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/40 bg-indigo-950/35 px-2.5 py-1.5 text-[11px] font-semibold text-indigo-200 hover:border-indigo-400 disabled:opacity-50"
                          title="Refresh images from Supabase Storage bucket (fma-assets)"
                        >
                          <RefreshCw
                            className={`h-3 w-3 ${cloudStatus === 'loading' ? 'animate-spin' : ''}`}
                          />
                          {cloudStatus === 'loading' ? 'Syncing...' : 'Sync'}
                        </button>
                        <button
                          type="button"
                          onClick={handleToggleManageMode}
                          disabled={deleting || downloading}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition disabled:opacity-50 ${
                            manageMode
                              ? 'border-indigo-400 bg-indigo-500 text-white'
                              : 'border-slate-700 bg-slate-800/70 text-slate-200 hover:border-indigo-400/60'
                          }`}
                          title="Select multiple cloud images to delete or download"
                        >
                          <CheckSquare className="h-3 w-3" />
                          Manage
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDownloadZip()}
                          disabled={downloading || deleting || allCloudItems.length === 0}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-950/35 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-200 hover:border-emerald-400 disabled:opacity-50"
                          title={
                            selectedPaths.size > 0
                              ? `Download ${selectedPaths.size} selected cloud images as ZIP`
                              : `Download all ${allCloudItems.length} cloud images as ZIP`
                          }
                        >
                          <Download className="h-3 w-3" />
                          {selectedPaths.size > 0 ? `ZIP (${selectedPaths.size})` : 'Download ZIP'}
                        </button>
                      </>
                    )}
                  </div>

                  {/* Manage Mode Action Bar */}
                  {isSupabaseReady && manageMode && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-500/40 bg-indigo-950/25 px-3 py-2 text-[11px]">
                      <div className="flex items-center gap-2 text-indigo-100">
                        <span className="font-semibold">
                          {selectedPaths.size} selected
                        </span>
                        <button
                          type="button"
                          onClick={handleSelectAllCloud}
                          className="rounded border border-indigo-500/40 bg-slate-900/70 px-2 py-0.5 text-indigo-200 hover:border-indigo-300"
                        >
                          Select All Cloud ({allCloudItems.length})
                        </button>
                        {selectedPaths.size > 0 && (
                          <button
                            type="button"
                            onClick={() => setSelectedPaths(new Set())}
                            className="rounded border border-slate-700 bg-slate-900/70 px-2 py-0.5 text-slate-300 hover:border-slate-500"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={selectedPaths.size === 0 || deleting || downloading || moving}
                          onClick={() => {
                            const items = allCloudItems.filter(
                              (item) => item.storagePath && selectedPaths.has(item.storagePath)
                            );
                            openMovePanel(items);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 font-semibold text-white hover:bg-indigo-500 disabled:opacity-40"
                        >
                          <FolderInput className="h-3 w-3" />
                          Move ({selectedPaths.size})
                        </button>
                        <button
                          type="button"
                          disabled={selectedPaths.size === 0 || deleting || downloading || moving}
                          onClick={handleRequestBulkDelete}
                          className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 font-semibold text-white hover:bg-rose-500 disabled:opacity-40"
                        >
                          <Trash2 className="h-3 w-3" />
                          Delete ({selectedPaths.size})
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Inline Relocate / Rename Panel */}
                  {pendingMoveItems && pendingMoveItems.length > 0 && (
                    <div className="space-y-3 rounded-xl border border-indigo-500/50 bg-indigo-950/25 p-3.5 text-xs">
                      <div className="flex items-start gap-2">
                        <FolderInput className="mt-0.5 h-4 w-4 shrink-0 text-indigo-300" />
                        <div className="min-w-0 flex-1 space-y-2.5">
                          <div className="font-semibold text-indigo-100">
                            Relocate / Rename {pendingMoveItems.length} image
                            {pendingMoveItems.length === 1 ? `: ${pendingMoveItems[0].label}` : 's'}
                          </div>
                          <div className="grid gap-2.5 sm:grid-cols-2">
                            <div>
                              <label className="mb-1 block text-[10px] font-medium text-indigo-200">
                                Gallery Folder (By Hero)
                              </label>
                              <select
                                value={moveGalleryFolder}
                                onChange={(e) => setMoveGalleryFolder(e.target.value)}
                                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-[11px] text-white focus:border-indigo-400 focus:outline-none"
                              >
                                <option value="keep">— Keep current —</option>
                                <option value="auto">Auto (infer from usage)</option>
                                <option value="shared">Shared (Multiple Heroes)</option>
                                <option value="universes">Universes</option>
                                <option value="unassigned">General / Unassigned</option>
                                {sortedHeroes.map((h) => (
                                  <option key={h.id} value={`hero:${h.id}`}>
                                    Hero: {h.name}
                                  </option>
                                ))}
                              </select>
                            </div>
                            {isSupabaseReady && pendingMoveItems.some((i) => i.source === 'cloud' && i.storagePath) && (
                              <div>
                                <label className="mb-1 block text-[10px] font-medium text-indigo-200">
                                  Cloud Storage Folder
                                </label>
                                <select
                                  value={moveStorageFolder}
                                  onChange={(e) =>
                                    setMoveStorageFolder(e.target.value as StorageAssetFolder | 'keep')
                                  }
                                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-[11px] text-white focus:border-indigo-400 focus:outline-none"
                                >
                                  <option value="keep">— Keep current —</option>
                                  {FOLDER_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                      {opt.label} ({opt.value}/)
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}
                            {isSupabaseReady &&
                              pendingMoveItems.length === 1 &&
                              pendingMoveItems[0].source === 'cloud' &&
                              pendingMoveItems[0].storagePath && (
                                <div className="sm:col-span-2">
                                  <label className="mb-1 block text-[10px] font-medium text-indigo-200">
                                    Cloud File Name (without extension)
                                  </label>
                                  <input
                                    type="text"
                                    value={moveFileName}
                                    onChange={(e) => setMoveFileName(e.target.value)}
                                    placeholder="e.g. flamethrower-cast"
                                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-[11px] text-white focus:border-indigo-400 focus:outline-none"
                                  />
                                </div>
                              )}
                          </div>
                        </div>
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          disabled={moving}
                          onClick={() => setPendingMoveItems(null)}
                          className="rounded-lg border border-slate-600 bg-slate-800 px-3 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-50"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={moving}
                          onClick={() => void handleConfirmMove()}
                          className="rounded-lg bg-indigo-500 px-3 py-1 text-[11px] font-semibold text-white hover:bg-indigo-400 disabled:opacity-50"
                        >
                          {moving ? 'Moving...' : 'Apply Move'}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Inline Delete Confirmation Panel */}
                  {pendingDeleteItems && pendingDeleteItems.length > 0 && (
                    <div className="space-y-2.5 rounded-xl border border-rose-500/50 bg-rose-950/25 p-3.5 text-xs">
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="font-semibold text-rose-100">
                            Permanently delete {pendingDeleteItems.length} cloud image
                            {pendingDeleteItems.length === 1 ? '' : 's'} from Supabase Storage?
                          </div>
                          <ul className="space-y-0.5 font-mono text-[10px] text-rose-200/85">
                            {pendingDeleteItems.slice(0, 6).map((item) => (
                              <li key={item.storagePath ?? item.path} className="truncate">
                                • {item.storagePath ?? item.label}
                              </li>
                            ))}
                            {pendingDeleteItems.length > 6 && (
                              <li className="text-rose-300">
                                ...and {pendingDeleteItems.length - 6} more
                              </li>
                            )}
                          </ul>
                          {pendingDeleteRefs.length > 0 && (
                            <div className="rounded-lg border border-amber-500/40 bg-amber-950/30 p-2 text-[11px] text-amber-200">
                              <div className="font-semibold">
                                Referenced database entries will be retargeted to the default Empty icon:
                              </div>
                              <ul className="mt-1 space-y-0.5 text-[10px] text-amber-100/90">
                                {pendingDeleteRefs.slice(0, 5).map(({ item, refs }) => (
                                  <li key={item.path}>
                                    <span className="font-semibold">{item.label}</span>:{' '}
                                    {refs.map((r) => `${r.name} (${r.field})`).join(', ')}
                                  </li>
                                ))}
                                {pendingDeleteRefs.length > 5 && (
                                  <li>...and {pendingDeleteRefs.length - 5} more referenced images</li>
                                )}
                              </ul>
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          disabled={deleting}
                          onClick={() => setPendingDeleteItems(null)}
                          className="rounded-lg border border-slate-600 bg-slate-800 px-3 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-50"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={deleting}
                          onClick={() => void handleConfirmDelete()}
                          className="rounded-lg bg-rose-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
                        >
                          {deleting ? 'Deleting...' : 'Permanently Delete'}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Cloud Storage Quota Meter */}
                  {isSupabaseReady && cloudAssets && (
                    <div className="space-y-1 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-[11px]">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-slate-300">
                        <span className="font-medium">
                          Cloud Storage: {storageUsage.fileCount} file{storageUsage.fileCount === 1 ? '' : 's'} ·{' '}
                          <span className="text-white">{formatStorageBytes(storageUsage.usedBytes)}</span> /{' '}
                          {formatStorageBytes(storageUsage.quotaBytes)}
                        </span>
                        <span className="text-slate-400">
                          {storageUsage.percentUsed.toFixed(1)}% used ·{' '}
                          <span className="text-emerald-300">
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
                          style={{ width: `${Math.max(storageUsage.usedBytes > 0 ? 0.5 : 0, storageUsage.percentUsed)}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Status / Progress Banner */}
                  {isSupabaseReady && (actionProgress || cloudMessage) && (
                    <div
                      className={`rounded-lg border px-3 py-1.5 text-[11px] ${
                        actionProgress
                          ? 'border-amber-500/40 bg-amber-950/20 text-amber-200'
                          : cloudStatus === 'error'
                          ? 'border-rose-500/40 bg-rose-950/20 text-rose-200'
                          : 'border-indigo-500/30 bg-indigo-950/20 text-indigo-200'
                      }`}
                    >
                      {actionProgress
                        ? actionProgress
                        : cloudStatus === 'error'
                        ? `Cloud gallery: ${cloudMessage}`
                        : cloudMessage}
                    </div>
                  )}

                  {/* Character-Focused Folders */}
                  {filteredFolders.length === 0 ? (
                    <p className="py-8 text-center text-xs text-slate-500">
                      No images match &ldquo;{gallerySearch}&rdquo;.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {filteredFolders.map((folder) => {
                        const folderCollapseKey = `folder:${folder.key}`;
                        const folderCollapsed = !isSearching && Boolean(collapsedGroups[folderCollapseKey]);

                        return (
                          <div
                            key={folder.key}
                            className="rounded-xl border border-slate-800/80 bg-slate-950/35 p-2.5"
                          >
                            <button
                              type="button"
                              onClick={() => toggleGroupCollapsed(folderCollapseKey)}
                              className="flex w-full items-center gap-2 text-left hover:text-white"
                            >
                              {folderCollapsed ? (
                                <ChevronRight className="h-4 w-4 text-slate-500" />
                              ) : (
                                <ChevronDown className="h-4 w-4 text-slate-500" />
                              )}
                              {folder.kind === 'hero' ? (
                                <AssetImg
                                  src={folder.icon}
                                  alt={folder.title}
                                  className="h-6 w-6 rounded-md border border-slate-700"
                                />
                              ) : (
                                <span className="flex h-6 w-6 items-center justify-center rounded-md border border-slate-700 bg-slate-900 text-slate-400">
                                  <Layers className="h-3.5 w-3.5" />
                                </span>
                              )}
                              <span className="text-xs font-semibold text-slate-200">
                                {folder.title}
                              </span>
                              <span className="text-[11px] text-slate-500">
                                ({folder.items.length})
                              </span>
                            </button>

                            {!folderCollapsed && (
                              <div className="mt-2.5 grid grid-cols-4 gap-2 sm:grid-cols-5">
                                {folder.items.map((item) => renderAssetTile(item))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {tab === 'edit' && (
                <div className="space-y-4">
                  {!editBaseUrl ? (
                    <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-700 bg-slate-950/50 p-10 text-center">
                      <Wand2 className="mb-3 h-8 w-8 text-amber-400" />
                      <p className="mb-1 text-sm font-medium text-slate-200">
                        No base image selected yet
                      </p>
                      <p className="mb-4 max-w-sm text-xs text-slate-400">
                        Pick any image from the Gallery (or hover one and click the wand icon) to crop, zoom, rotate, flip, or recolor it with zero extra cloud storage.
                      </p>
                      <button
                        type="button"
                        onClick={() => setTab('gallery')}
                        className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400"
                      >
                        Choose Base Image from Gallery
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="grid gap-4 md:grid-cols-[auto_1fr]">
                        {/* Left column: interactive drag-to-pan preview + size previews */}
                        <div className="flex flex-col items-center gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
                          <div
                            ref={stageRef}
                            onPointerDown={(e) => {
                              e.currentTarget.setPointerCapture(e.pointerId);
                              setIsDraggingStage(true);
                              dragOriginRef.current = {
                                clientX: e.clientX,
                                clientY: e.clientY,
                                x: editTransform.x,
                                y: editTransform.y,
                              };
                            }}
                            onPointerMove={(e) => {
                              const origin = dragOriginRef.current;
                              const rect = stageRef.current?.getBoundingClientRect();
                              if (!origin || !rect) return;
                              const dx = ((e.clientX - origin.clientX) / Math.max(1, rect.width)) * 100;
                              const dy = ((e.clientY - origin.clientY) / Math.max(1, rect.height)) * 100;
                              setEditTransform((prev) => ({
                                ...prev,
                                x: Math.round(Math.min(200, Math.max(-200, origin.x + dx)) * 10) / 10,
                                y: Math.round(Math.min(200, Math.max(-200, origin.y + dy)) * 10) / 10,
                              }));
                            }}
                            onPointerUp={() => {
                              dragOriginRef.current = null;
                              setIsDraggingStage(false);
                            }}
                            onPointerCancel={() => {
                              dragOriginRef.current = null;
                              setIsDraggingStage(false);
                            }}
                            onWheel={(e) => {
                              e.preventDefault();
                              const delta = e.deltaY < 0 ? 0.1 : -0.1;
                              setEditTransform((prev) => ({
                                ...prev,
                                zoom: Math.round(Math.min(4, Math.max(0.5, prev.zoom + delta)) * 100) / 100,
                              }));
                            }}
                            title="Drag to pan · Scroll wheel to zoom"
                            className={`relative h-44 w-44 select-none overflow-hidden rounded-2xl border-2 bg-slate-900 shadow-lg ${
                              isDraggingStage
                                ? 'cursor-grabbing border-amber-400'
                                : 'cursor-grab border-slate-700 hover:border-slate-500'
                            }`}
                          >
                            <AssetImg
                              src={editBaseUrl}
                              transformOverride={editTransform}
                              alt="Transform preview"
                              draggable={false}
                              className="h-full w-full pointer-events-none"
                            />
                            {(showGrid || isDraggingStage) && (
                              <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
                                {Array.from({ length: 9 }).map((_, idx) => (
                                  <div key={idx} className="border border-white/20" />
                                ))}
                              </div>
                            )}
                          </div>

                          <div className="flex items-center gap-2 text-[10px] text-slate-400">
                            <span>Drag to pan · Scroll to zoom</span>
                            <button
                              type="button"
                              onClick={() => setShowGrid((prev) => !prev)}
                              title="Toggle 3×3 framing grid"
                              className={`rounded border p-1 transition ${
                                showGrid
                                  ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                                  : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-white'
                              }`}
                            >
                              <Grid3x3 className="h-3 w-3" />
                            </button>
                          </div>

                          {/* In-game size previews */}
                          <div className="flex items-end gap-3 border-t border-slate-800/80 pt-2.5">
                            <div className="flex flex-col items-center gap-1">
                              <AssetImg
                                src={editBaseUrl}
                                transformOverride={editTransform}
                                alt="Skill size preview"
                                className="h-14 w-14 rounded-xl border border-slate-700"
                              />
                              <span className="text-[9px] text-slate-500">56px</span>
                            </div>
                            <div className="flex flex-col items-center gap-1">
                              <AssetImg
                                src={editBaseUrl}
                                transformOverride={editTransform}
                                alt="Action size preview"
                                className="h-9 w-9 rounded-lg border border-slate-700"
                              />
                              <span className="text-[9px] text-slate-500">36px</span>
                            </div>
                            <div className="flex flex-col items-center gap-1">
                              <AssetImg
                                src={editBaseUrl}
                                transformOverride={editTransform}
                                alt="Badge size preview"
                                className="h-5 w-5 rounded-full border border-slate-700"
                              />
                              <span className="text-[9px] text-slate-500">20px</span>
                            </div>
                          </div>
                        </div>

                        {/* Right column: quick actions, color presets, sliders */}
                        <div className="space-y-3.5">
                          {/* Quick geometry & toggle buttons */}
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setEditTransform((prev) => ({
                                  ...prev,
                                  rotate: ((((prev.rotate - 90) + 180) % 360) + 360) % 360 - 180,
                                }))
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] font-medium text-slate-200 hover:border-slate-500"
                              title="Rotate 90° counter-clockwise"
                            >
                              <RotateCcw className="h-3 w-3" />
                              -90°
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setEditTransform((prev) => ({
                                  ...prev,
                                  rotate: ((((prev.rotate + 90) + 180) % 360) + 360) % 360 - 180,
                                }))
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] font-medium text-slate-200 hover:border-slate-500"
                              title="Rotate 90° clockwise"
                            >
                              <RotateCw className="h-3 w-3" />
                              +90°
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditTransform((prev) => ({ ...prev, flipH: !prev.flipH }))}
                              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                                editTransform.flipH
                                  ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                                  : 'border-slate-700 bg-slate-800 text-slate-200 hover:border-slate-500'
                              }`}
                            >
                              <FlipHorizontal2 className="h-3 w-3" />
                              Flip H
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditTransform((prev) => ({ ...prev, flipV: !prev.flipV }))}
                              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                                editTransform.flipV
                                  ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                                  : 'border-slate-700 bg-slate-800 text-slate-200 hover:border-slate-500'
                              }`}
                            >
                              <FlipVertical2 className="h-3 w-3" />
                              Flip V
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditTransform((prev) => ({ ...prev, invert: !prev.invert }))}
                              className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                                editTransform.invert
                                  ? 'border-indigo-400 bg-indigo-500/25 text-indigo-100'
                                  : 'border-slate-700 bg-slate-800 text-slate-200 hover:border-slate-500'
                              }`}
                            >
                              Invert
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setEditTransform((prev) => ({
                                  ...prev,
                                  grayscale: prev.grayscale >= 50 ? 0 : 100,
                                }))
                              }
                              className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                                editTransform.grayscale > 0
                                  ? 'border-slate-300 bg-slate-200/20 text-white'
                                  : 'border-slate-700 bg-slate-800 text-slate-200 hover:border-slate-500'
                              }`}
                            >
                              Grayscale
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditTransform({ ...DEFAULT_ICON_TRANSFORM })}
                              className="ml-auto rounded-lg border border-rose-500/40 bg-rose-950/30 px-2 py-1 text-[11px] font-medium text-rose-200 hover:border-rose-400"
                            >
                              Reset All
                            </button>
                          </div>

                          {/* Color presets */}
                          <div className="space-y-1">
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                              Quick Color Presets
                            </span>
                            <div className="flex flex-wrap gap-1.5">
                              {COLOR_PRESETS.map((preset) => (
                                <button
                                  key={preset.label}
                                  type="button"
                                  onClick={() => setEditTransform((prev) => ({ ...prev, ...preset.patch }))}
                                  className="rounded-md border border-slate-700 bg-slate-950/80 px-2 py-0.5 text-[10px] font-medium text-slate-300 hover:border-amber-400/60 hover:text-white"
                                >
                                  {preset.label}
                                </button>
                              ))}
                            </div>
                          </div>

                          {/* Sliders grid */}
                          <div className="grid gap-x-4 gap-y-2.5 sm:grid-cols-2">
                            <TransformSlider
                              label="Zoom"
                              value={editTransform.zoom}
                              defaultValue={1}
                              min={0.5}
                              max={4}
                              step={0.05}
                              format={(v) => `${Math.round(v * 100)}%`}
                              onChange={(zoom) => setEditTransform((prev) => ({ ...prev, zoom }))}
                            />
                            <TransformSlider
                              label="Rotate / Tilt"
                              value={editTransform.rotate}
                              defaultValue={0}
                              min={-180}
                              max={180}
                              step={1}
                              format={(v) => `${v}°`}
                              onChange={(rotate) => setEditTransform((prev) => ({ ...prev, rotate }))}
                            />
                            <TransformSlider
                              label="Pan X"
                              value={editTransform.x}
                              defaultValue={0}
                              min={-200}
                              max={200}
                              step={1}
                              format={(v) => `${v}%`}
                              onChange={(x) => setEditTransform((prev) => ({ ...prev, x }))}
                            />
                            <TransformSlider
                              label="Pan Y"
                              value={editTransform.y}
                              defaultValue={0}
                              min={-200}
                              max={200}
                              step={1}
                              format={(v) => `${v}%`}
                              onChange={(y) => setEditTransform((prev) => ({ ...prev, y }))}
                            />
                            <TransformSlider
                              label="Hue Shift"
                              value={editTransform.hue}
                              defaultValue={0}
                              min={0}
                              max={359}
                              step={5}
                              format={(v) => `${v}°`}
                              onChange={(hue) => setEditTransform((prev) => ({ ...prev, hue }))}
                            />
                            <TransformSlider
                              label="Grayscale"
                              value={editTransform.grayscale}
                              defaultValue={0}
                              min={0}
                              max={100}
                              step={5}
                              format={(v) => `${v}%`}
                              onChange={(grayscale) => setEditTransform((prev) => ({ ...prev, grayscale }))}
                            />
                            <TransformSlider
                              label="Brightness"
                              value={editTransform.brightness}
                              defaultValue={100}
                              min={50}
                              max={200}
                              step={5}
                              format={(v) => `${v}%`}
                              onChange={(brightness) => setEditTransform((prev) => ({ ...prev, brightness }))}
                            />
                            <TransformSlider
                              label="Contrast"
                              value={editTransform.contrast}
                              defaultValue={100}
                              min={50}
                              max={200}
                              step={5}
                              format={(v) => `${v}%`}
                              onChange={(contrast) => setEditTransform((prev) => ({ ...prev, contrast }))}
                            />
                            <TransformSlider
                              label="Saturation"
                              value={editTransform.saturate}
                              defaultValue={100}
                              min={0}
                              max={250}
                              step={5}
                              format={(v) => `${v}%`}
                              onChange={(saturate) => setEditTransform((prev) => ({ ...prev, saturate }))}
                            />
                          </div>
                        </div>
                      </div>

                      {/* Footer summary & actions */}
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/60 px-3.5 py-2.5">
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[11px] font-medium text-slate-200">
                            {describeIconTransform(editTransform)}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            Stored in URL fragment (#fx=...) — zoom samples full native resolution with 0 extra storage. Upload at 1024px or Original for sharp 2×–3× crops.
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setTab('gallery')}
                            className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
                          >
                            Change Base
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onSelect(applyIconTransformToUrl(editBaseUrl, editTransform));
                              requestClose();
                            }}
                            className="rounded-lg bg-amber-500 px-4 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400"
                          >
                            Apply Icon
                          </button>
                        </div>
                      </div>
                    </>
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
                          Gallery Hero Folder
                        </label>
                        <select
                          value={uploadGalleryFolder}
                          onChange={(e) => setUploadGalleryFolder(e.target.value)}
                          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white focus:border-amber-400 focus:outline-none"
                        >
                          <option value="auto">Auto (infer from usage)</option>
                          <option value="shared">Shared (Multiple Heroes)</option>
                          <option value="universes">Universes</option>
                          <option value="unassigned">General / Unassigned</option>
                          {sortedHeroes.map((h) => (
                            <option key={h.id} value={`hero:${h.id}`}>
                              Hero: {h.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-2">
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
                            onChange={(e) => setMaxRes(e.target.value as 'original' | '1024' | '512')}
                            className="rounded border border-slate-700 bg-slate-950 px-2 py-0.5 text-[11px] text-white"
                          >
                            <option value="original">Original Size WebP (Recommended — Max Detail)</option>
                            <option value="1024">1024px WebP (Sharp for Zoom)</option>
                            <option value="512">512px WebP (Compact)</option>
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
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      disabled={uploading}
                      onChange={handleFile}
                      className="sr-only"
                    />
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => fileInputRef.current?.click()}
                      className={`rounded-lg px-4 py-2 text-xs font-semibold transition ${
                        uploading
                          ? 'cursor-not-allowed bg-slate-700 text-slate-300'
                          : isSupabaseReady
                          ? 'bg-indigo-500 text-white hover:bg-indigo-400'
                          : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                      }`}
                    >
                      {uploading ? 'Uploading...' : 'Choose Image File'}
                    </button>
                    {uploadStatus && (
                      <p className="mt-2.5 text-[11px] text-indigo-300">{uploadStatus}</p>
                    )}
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
                      <AssetImg
                        src={urlInput}
                        alt="Preview"
                        className="h-16 w-16 rounded-lg"
                      />
                      <span className="text-xs text-slate-400">Live preview</span>
                    </div>
                  )}
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        if (urlInput.trim()) {
                          openInTransformEditor(urlInput.trim());
                        }
                      }}
                      className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400"
                    >
                      Continue to Edit / Transform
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
