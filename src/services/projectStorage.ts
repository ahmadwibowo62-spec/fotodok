import {
  clampGridDimension,
  clampPhotoDimensionMm,
  createDefaultProject,
  getGridDimensions,
  PHOTO_SIZE_PRESETS,
  PhotoSizePreset,
  ProjectDocument,
  SavedProjectSummary,
} from '../types/document';

const DB_NAME = 'foto_dokumentasi_pro_db';
const DB_VERSION = 1;
const STORE_PROJECTS = 'projects';
const ACTIVE_KEY = 'active_project';

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB tidak didukung di browser ini.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error('Gagal membuka penyimpanan lokal perangkat.'));
  });
}

export async function saveProjectToDB(project: ProjectDocument, customId?: string): Promise<void> {
  const db = await openDB();
  const payload: ProjectDocument = {
    ...project,
    id: customId || project.id || ACTIVE_KEY,
    updatedAt: Date.now(),
  };

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readwrite');
    const store = tx.objectStore(STORE_PROJECTS);
    const req = store.put(payload);

    req.onerror = () => {
      reject(new Error('Penyimpanan perangkat penuh atau gagal menyimpan proyek.'));
    };
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(new Error('Penyimpanan perangkat penuh atau terjadi kesalahan saat menyimpan.'));
    };
  });
}

export async function loadProjectFromDB(projectId = ACTIVE_KEY): Promise<ProjectDocument | null> {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, 'readonly');
      const store = tx.objectStore(STORE_PROJECTS);
      const req = store.get(projectId);
      req.onsuccess = () => {
        db.close();
        const raw = req.result as ProjectDocument | undefined;
        if (!raw) {
          resolve(null);
          return;
        }
        const defaults = createDefaultProject();
        resolve({
          ...raw,
          settings: {
            ...defaults.settings,
            ...raw.settings,
            margins: {
              ...defaults.settings.margins,
              ...(raw.settings?.margins || {}),
            },
          },
        });
      };
      req.onerror = () => {
        db.close();
        reject(new Error('Gagal memuat proyek dari penyimpanan lokal.'));
      };
    });
  } catch {
    return null;
  }
}

export async function listSavedProjects(): Promise<SavedProjectSummary[]> {
  try {
    const db = await openDB();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_PROJECTS, 'readonly');
      const store = tx.objectStore(STORE_PROJECTS);
      const req = store.getAll();
      req.onsuccess = () => {
        db.close();
        const docs = (req.result as ProjectDocument[]) || [];
        const summaries: SavedProjectSummary[] = docs
          .filter((d) => d && d.settings && d.pages)
          .map((d) => ({
            id: d.id,
            title: d.settings.titleText || 'Tanpa Judul',
            fileName: d.settings.fileName || 'Dokumentasi',
            photoCount: Object.keys(d.photos || {}).length,
            pageCount: (d.pages || []).length,
            paperSize: d.settings.paperSize,
            updatedAt: d.updatedAt || Date.now(),
          }))
          .sort((a, b) => b.updatedAt - a.updatedAt);
        resolve(summaries);
      };
      req.onerror = () => {
        db.close();
        resolve([]);
      };
    });
  } catch {
    return [];
  }
}

export async function deleteProjectFromDB(projectId: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readwrite');
    const store = tx.objectStore(STORE_PROJECTS);
    store.delete(projectId);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(new Error('Gagal menghapus proyek tersimpan.'));
    };
  });
}

export async function checkStorageQuotaWarning(): Promise<{
  nearLimit: boolean;
  usedMB: number;
  quotaMB: number;
  percentUsed: number;
}> {
  if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.estimate) {
    try {
      const est = await navigator.storage.estimate();
      const usage = est.usage || 0;
      const quota = est.quota || 0;
      if (quota > 0) {
        const percentUsed = Math.round((usage / quota) * 100);
        return {
          nearLimit: percentUsed >= 80,
          usedMB: Math.round((usage / (1024 * 1024)) * 10) / 10,
          quotaMB: Math.round((quota / (1024 * 1024)) * 10) / 10,
          percentUsed,
        };
      }
    } catch {
      // Ignore unsupported quota estimation
    }
  }
  return { nearLimit: false, usedMB: 0, quotaMB: 0, percentUsed: 0 };
}

export function exportProjectFile(project: ProjectDocument): Blob {
  const safePayload = JSON.stringify({
    app: 'FOTO_DOKUMENTASI_PRO',
    formatVersion: 1,
    exportedAt: Date.now(),
    project,
  });
  return new Blob([safePayload], { type: 'application/json' });
}

export function parseAndValidateProjectFile(rawJson: string): ProjectDocument {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('File proyek rusak atau bukan format JSON yang valid.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Struktur file proyek tidak valid.');
  }

  const envelope = parsed as Record<string, unknown>;
  if (envelope.app !== 'FOTO_DOKUMENTASI_PRO' || !envelope.project || typeof envelope.project !== 'object') {
    throw new Error('File ini bukan proyek FOTO DOKUMENTASI PRO yang sah.');
  }

  const proj = envelope.project as Record<string, unknown>;
  const defaults = createDefaultProject();

  if (!proj.settings || typeof proj.settings !== 'object' || !Array.isArray(proj.pages) || !proj.photos || typeof proj.photos !== 'object') {
    throw new Error('Data proyek tidak lengkap atau rusak.');
  }

  // Sanitize and merge safely without executing anything
  const rawSettings = proj.settings as Record<string, unknown>;
  const mergedSettings = {
    ...defaults.settings,
    paperSize: rawSettings.paperSize === 'F4' ? 'F4' : 'A4',
    orientation: rawSettings.orientation === 'landscape' ? 'landscape' : 'portrait',
    marginPreset:
      rawSettings.marginPreset === 'narrow' || rawSettings.marginPreset === 'custom'
        ? rawSettings.marginPreset
        : 'normal',
    margins:
      rawSettings.margins && typeof rawSettings.margins === 'object'
        ? {
            top: Number((rawSettings.margins as Record<string, unknown>).top) || 15,
            bottom: Number((rawSettings.margins as Record<string, unknown>).bottom) || 15,
            left: Number((rawSettings.margins as Record<string, unknown>).left) || 15,
            right: Number((rawSettings.margins as Record<string, unknown>).right) || 15,
          }
        : defaults.settings.margins,
    bindingGutterMm: Math.min(40, Math.max(0, Number(rawSettings.bindingGutterMm) ?? defaults.settings.bindingGutterMm)),
    titleText: typeof rawSettings.titleText === 'string' ? rawSettings.titleText : defaults.settings.titleText,
    titleFont:
      rawSettings.titleFont === 'Times New Roman' ||
      rawSettings.titleFont === 'Calibri' ||
      rawSettings.titleFont === 'Georgia' ||
      rawSettings.titleFont === 'Verdana'
        ? rawSettings.titleFont
        : 'Arial',
    titleFontSizePt: Math.min(32, Math.max(10, Number(rawSettings.titleFontSizePt) || 16)),
    titleBold: typeof rawSettings.titleBold === 'boolean' ? rawSettings.titleBold : true,
    titleItalic: typeof rawSettings.titleItalic === 'boolean' ? rawSettings.titleItalic : false,
    titleColor: typeof rawSettings.titleColor === 'string' ? rawSettings.titleColor : '#000000',
    titleAlign:
      rawSettings.titleAlign === 'left' || rawSettings.titleAlign === 'right' ? rawSettings.titleAlign : 'center',
    titleSpacingMm: Math.min(25, Math.max(0, Number(rawSettings.titleSpacingMm) ?? 6)),
    titleMode:
      rawSettings.titleMode === 'first' ||
      rawSettings.titleMode === 'per-page' ||
      rawSettings.titleMode === 'none'
        ? rawSettings.titleMode
        : 'all',
    titleFrameStyle:
      rawSettings.titleFrameStyle === 'none' ||
      rawSettings.titleFrameStyle === 'modern' ||
      rawSettings.titleFrameStyle === 'double' ||
      rawSettings.titleFrameStyle === 'top-bottom' ||
      rawSettings.titleFrameStyle === 'accent-left' ||
      rawSettings.titleFrameStyle === 'underline'
        ? rawSettings.titleFrameStyle
        : defaults.settings.titleFrameStyle,
    titleBgColor:
      typeof rawSettings.titleBgColor === 'string'
        ? rawSettings.titleBgColor
        : defaults.settings.titleBgColor,
    titleBorderColor:
      typeof rawSettings.titleBorderColor === 'string'
        ? rawSettings.titleBorderColor
        : defaults.settings.titleBorderColor,
    showPageNumbers: typeof rawSettings.showPageNumbers === 'boolean' ? rawSettings.showPageNumbers : true,
    showEmptySlotsOnExport: Boolean(rawSettings.showEmptySlotsOnExport),
    gridPreset:
      rawSettings.gridPreset === 'grid8' ||
      rawSettings.gridPreset === 'grid3' ||
      rawSettings.gridPreset === 'custom'
        ? rawSettings.gridPreset
        : 'grid16',
    customCols: clampGridDimension(rawSettings.customCols as number, 4),
    customRows: clampGridDimension(rawSettings.customRows as number, 4),
    photoSizePreset:
      typeof rawSettings.photoSizePreset === 'string' && rawSettings.photoSizePreset in PHOTO_SIZE_PRESETS
        ? (rawSettings.photoSizePreset as PhotoSizePreset)
        : 'auto',
    photoSizeOrientation:
      rawSettings.photoSizeOrientation === 'landscape' ? 'landscape' : 'portrait',
    customPhotoWidthMm: clampPhotoDimensionMm(rawSettings.customPhotoWidthMm as number, 89),
    customPhotoHeightMm: clampPhotoDimensionMm(rawSettings.customPhotoHeightMm as number, 127),
    layoutMode: rawSettings.layoutMode === 'manual' ? 'manual' : 'auto',
    gapMm: Math.min(12, Math.max(0, Number(rawSettings.gapMm) ?? 3)),
    borderPreset:
      rawSettings.borderPreset === 'none' ||
      rawSettings.borderPreset === 'medium' ||
      rawSettings.borderPreset === 'full'
        ? rawSettings.borderPreset
        : 'thin',
    borderEnabled: typeof rawSettings.borderEnabled === 'boolean' ? rawSettings.borderEnabled : true,
    borderColor: typeof rawSettings.borderColor === 'string' ? rawSettings.borderColor : '#9CA3AF',
    borderThicknessMm: Math.min(3, Math.max(0, Number(rawSettings.borderThicknessMm) ?? 0.3)),
    photoFitMode:
      rawSettings.photoFitMode === 'fit' || rawSettings.photoFitMode === 'auto'
        ? rawSettings.photoFitMode
        : 'cover',
    compressionQuality:
      rawSettings.compressionQuality === 'hemat' || rawSettings.compressionQuality === 'tinggi'
        ? rawSettings.compressionQuality
        : 'standar',
    fileName: typeof rawSettings.fileName === 'string' ? rawSettings.fileName : defaults.settings.fileName,
  } as ProjectDocument['settings'];

  // Validate photos
  const cleanPhotos: ProjectDocument['photos'] = {};
  for (const [key, val] of Object.entries(proj.photos as Record<string, unknown>)) {
    if (!val || typeof val !== 'object') continue;
    const p = val as Record<string, unknown>;
    if (typeof p.dataUrl !== 'string' || !p.dataUrl.startsWith('data:image/')) continue;
    cleanPhotos[key] = {
      id: typeof p.id === 'string' ? p.id : key,
      name: typeof p.name === 'string' ? p.name : 'Foto',
      dataUrl: p.dataUrl,
      thumbnailUrl: typeof p.thumbnailUrl === 'string' && p.thumbnailUrl.startsWith('data:image/') ? p.thumbnailUrl : p.dataUrl,
      width: Number(p.width) || 800,
      height: Number(p.height) || 600,
      originalSize: Number(p.originalSize) || 0,
      compressedSize: Number(p.compressedSize) || 0,
      rotation: p.rotation === 90 || p.rotation === 180 || p.rotation === 270 ? p.rotation : 0,
      zoom: Math.min(3, Math.max(1, Number(p.zoom) || 1)),
      panX: Math.min(50, Math.max(-50, Number(p.panX) || 0)),
      panY: Math.min(50, Math.max(-50, Number(p.panY) || 0)),
      fitMode: p.fitMode === 'auto' || p.fitMode === 'fit' || p.fitMode === 'cover' ? p.fitMode : 'inherit',
      createdAt: Number(p.createdAt) || Date.now(),
    };
  }

  // Validate pages (supporting per-page custom grid, photo print size, orientation, and photoFitMode)
  const cleanPages: ProjectDocument['pages'] = (proj.pages as unknown[]).map((pg, idx) => {
    const pObj = (pg && typeof pg === 'object' ? pg : {}) as Record<string, unknown>;
    const pageGridPreset =
      pObj.gridPreset === 'grid8' ||
      pObj.gridPreset === 'grid3' ||
      pObj.gridPreset === 'grid16' ||
      pObj.gridPreset === 'custom'
        ? pObj.gridPreset
        : mergedSettings.gridPreset;
    const pageCustomCols =
      typeof pObj.customCols === 'number'
        ? clampGridDimension(pObj.customCols, mergedSettings.customCols)
        : undefined;
    const pageCustomRows =
      typeof pObj.customRows === 'number'
        ? clampGridDimension(pObj.customRows, mergedSettings.customRows)
        : undefined;
    const pagePhotoSizePreset =
      typeof pObj.photoSizePreset === 'string' && pObj.photoSizePreset in PHOTO_SIZE_PRESETS
        ? (pObj.photoSizePreset as PhotoSizePreset)
        : undefined;
    const pagePhotoSizeOrientation =
      pObj.photoSizeOrientation === 'landscape' || pObj.photoSizeOrientation === 'portrait'
        ? pObj.photoSizeOrientation
        : undefined;
    const pageCustomPhotoWidthMm =
      typeof pObj.customPhotoWidthMm === 'number'
        ? clampPhotoDimensionMm(pObj.customPhotoWidthMm, mergedSettings.customPhotoWidthMm)
        : undefined;
    const pageCustomPhotoHeightMm =
      typeof pObj.customPhotoHeightMm === 'number'
        ? clampPhotoDimensionMm(pObj.customPhotoHeightMm, mergedSettings.customPhotoHeightMm)
        : undefined;
    const pageOrientation =
      pObj.orientation === 'landscape' || pObj.orientation === 'portrait'
        ? pObj.orientation
        : undefined;
    const pagePhotoFitMode =
      pObj.photoFitMode === 'cover' || pObj.photoFitMode === 'fit' || pObj.photoFitMode === 'auto'
        ? pObj.photoFitMode
        : undefined;
    const slotsCount = getGridDimensions(
      pageGridPreset,
      pageCustomCols ?? mergedSettings.customCols,
      pageCustomRows ?? mergedSettings.customRows
    ).slotsPerPage;
    const rawSlots = Array.isArray(pObj.slots) ? pObj.slots : [];
    const slots = Array.from({ length: slotsCount }, (_, sIdx) => {
      const pid = rawSlots[sIdx];
      return typeof pid === 'string' && cleanPhotos[pid] ? pid : null;
    });
    return {
      id: typeof pObj.id === 'string' ? pObj.id : `page_imported_${idx}`,
      customTitle: typeof pObj.customTitle === 'string' ? pObj.customTitle : '',
      hideTitle: Boolean(pObj.hideTitle),
      gridPreset: pageGridPreset,
      customCols: pageCustomCols,
      customRows: pageCustomRows,
      photoSizePreset: pagePhotoSizePreset,
      photoSizeOrientation: pagePhotoSizeOrientation,
      customPhotoWidthMm: pageCustomPhotoWidthMm,
      customPhotoHeightMm: pageCustomPhotoHeightMm,
      orientation: pageOrientation,
      photoFitMode: pagePhotoFitMode,
      slots,
    };
  });

  if (cleanPages.length === 0) {
    cleanPages.push(defaults.pages[0]);
  }

  return {
    id: 'active_project',
    version: 1,
    updatedAt: Date.now(),
    settings: mergedSettings,
    photos: cleanPhotos,
    pages: cleanPages,
  };
}
