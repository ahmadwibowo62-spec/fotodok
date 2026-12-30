import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Cloud,
  Download,
  Eye,
  FilePlus2,
  FolderOpen,
  Grid2x2,
  Images,
  Layers,
  Printer,
  RotateCw,
  Save,
  Settings2,
  Upload,
  X,
} from 'lucide-react';
import { DocumentPreview, PrintPagesRoot } from './components/DocumentPreview';
import { DocumentSettings } from './components/DocumentSettings';
import { ExportPanel } from './components/ExportPanel';
import { GoogleDriveModal } from './components/GoogleDriveModal';
import { PageManager } from './components/PageManager';
import { PhotoEditor } from './components/PhotoEditor';
import { PhotoGrid } from './components/PhotoGrid';
import { PhotoUploader } from './components/PhotoUploader';
import { ProjectModal } from './components/ProjectModal';
import { OfflineIndicator, PWAInstallButton } from './components/PWAControls';
import { generateDOCXBlob } from './services/exportDOCX';
import { generatePDFBlob } from './services/exportPDF';
import {
  checkStorageQuotaWarning,
  loadProjectFromDB,
  saveProjectToDB,
} from './services/projectStorage';
import {
  createDefaultProject,
  createEmptyPage,
  DocumentSettings as DocumentSettingsType,
  getGridDimensions,
  getGridShortLabel,
  GridPreset,
  LayoutMode,
  Orientation,
  PageData,
  PAPER_DIMENSIONS_MM,
  PHOTO_SIZE_PRESETS,
  PhotoFitMode,
  PhotoItem,
  PhotoSizeOrientation,
  PhotoSizePreset,
  ProjectDocument,
} from './types/document';
import { processAndCompressPhoto } from './utils/imageProcessor';
import {
  computePageLayout,
  getDocumentBaseTitle,
  isFileNameSyncedWithTitle,
  resolvePageConfig,
  sanitizeFileName,
  validateMargins,
} from './utils/layoutEngine';
import {
  buildExportFileNameWithRange,
  ExportPageMode,
  resolveExportPageRange,
} from './utils/pageRange';

type DesktopRightTab = 'upload' | 'grid' | 'pages';
type MobileTab = 'upload' | 'grid' | 'pages' | 'preview' | 'download';

interface ToastState {
  id: number;
  type: 'success' | 'error' | 'info';
  message: string;
  retryAction?: () => void;
}

function packPhotosIntoPages(
  photoIds: string[],
  existingPages: PageData[],
  fallbackPreset: GridPreset,
  fallbackOrientation: Orientation,
  fallbackCustomCols = 4,
  fallbackCustomRows = 4
): PageData[] {
  const result: PageData[] = [];
  let cursor = 0;
  let pageIndex = 0;

  while (cursor < photoIds.length || pageIndex === 0) {
    const prev = existingPages[pageIndex];
    const lastExisting = existingPages[existingPages.length - 1];
    const pagePreset = prev?.gridPreset || lastExisting?.gridPreset || fallbackPreset;
    const pageCustomCols = prev?.customCols ?? lastExisting?.customCols ?? fallbackCustomCols;
    const pageCustomRows = prev?.customRows ?? lastExisting?.customRows ?? fallbackCustomRows;
    const pageOrientation =
      prev?.orientation ||
      (prev?.gridPreset
        ? prev.gridPreset === 'grid8'
          ? 'landscape'
          : prev.gridPreset === 'grid16' || prev.gridPreset === 'grid3'
          ? 'portrait'
          : undefined
        : undefined) ||
      lastExisting?.orientation ||
      fallbackOrientation;
    const pageFitMode = prev?.photoFitMode;
    const pagePhotoSizePreset = prev?.photoSizePreset ?? lastExisting?.photoSizePreset;
    const pagePhotoSizeOrientation = prev?.photoSizeOrientation ?? lastExisting?.photoSizeOrientation;
    const pageCustomPhotoW = prev?.customPhotoWidthMm ?? lastExisting?.customPhotoWidthMm;
    const pageCustomPhotoH = prev?.customPhotoHeightMm ?? lastExisting?.customPhotoHeightMm;
    const pageSlotsCount = getGridDimensions(pagePreset, pageCustomCols, pageCustomRows).slotsPerPage;

    const slice = photoIds.slice(cursor, cursor + pageSlotsCount);
    cursor += pageSlotsCount;

    const slots: (string | null)[] = Array.from(
      { length: pageSlotsCount },
      (_, i) => slice[i] || null
    );

    result.push({
      id: prev
        ? prev.id
        : createEmptyPage('', pageSlotsCount, {
            gridPreset: pagePreset,
            customCols: pageCustomCols,
            customRows: pageCustomRows,
            photoSizePreset: pagePhotoSizePreset,
            photoSizeOrientation: pagePhotoSizeOrientation,
            customPhotoWidthMm: pageCustomPhotoW,
            customPhotoHeightMm: pageCustomPhotoH,
            orientation: pageOrientation,
            photoFitMode: pageFitMode,
          }).id,
      customTitle: prev ? prev.customTitle : '',
      hideTitle: prev?.hideTitle,
      gridPreset: pagePreset,
      customCols: pageCustomCols,
      customRows: pageCustomRows,
      photoSizePreset: pagePhotoSizePreset,
      photoSizeOrientation: pagePhotoSizeOrientation,
      customPhotoWidthMm: pageCustomPhotoW,
      customPhotoHeightMm: pageCustomPhotoH,
      orientation: pageOrientation,
      photoFitMode: pageFitMode,
      slots,
    });
    pageIndex++;
  }
  return result;
}

function collectOrderedPhotoIds(pages: PageData[]): string[] {
  const ids: string[] = [];
  for (const page of pages) {
    for (const slot of page.slots) {
      if (slot) ids.push(slot);
    }
  }
  return ids;
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function App() {
  const [project, setProject] = useState<ProjectDocument>(() => createDefaultProject());
  const [currentPageIndex, setCurrentPageIndex] = useState(0);
  const [desktopRightTab, setDesktopRightTab] = useState<DesktopRightTab>('upload');
  const [mobileTab, setMobileTab] = useState<MobileTab>('upload');
  const [mobilePagesSubTab, setMobilePagesSubTab] = useState<'pages' | 'settings'>('pages');

  const [editingPhotoId, setEditingPhotoId] = useState<string | null>(null);
  const [projectModalMode, setProjectModalMode] = useState<'open' | 'save' | null>(null);
  const [showDriveModal, setShowDriveModal] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    onConfirm: () => void;
  } | null>(null);
  const [showF4PrintModal, setShowF4PrintModal] = useState(false);

  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'unsaved'>('saved');
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const [exportingType, setExportingType] = useState<'docx' | 'pdf' | 'share' | null>(null);
  const [exportProgress, setExportProgress] = useState('');
  const [pageRangeMode, setPageRangeMode] = useState<ExportPageMode>('all');
  const [customPageRange, setCustomPageRange] = useState('');
  const [toast, setToast] = useState<ToastState | null>(null);
  const [hasLoadedInitial, setHasLoadedInitial] = useState(false);

  const notify = useCallback(
    (type: 'success' | 'error' | 'info', message: string, retryAction?: () => void) => {
      const id = Date.now();
      setToast({ id, type, message, retryAction });
    },
    []
  );

  useEffect(() => {
    if (!toast || toast.type === 'error') return;
    const timer = setTimeout(() => {
      setToast((prev) => (prev?.id === toast.id ? null : prev));
    }, 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const saved = await loadProjectFromDB('active_project');
      if (mounted && saved) {
        // Ensure backward compatibility with older saved projects missing new fields
        const defaults = createDefaultProject().settings;
        const normalizedSettings: DocumentSettingsType = {
          ...defaults,
          ...saved.settings,
        };
        const savedTitle = getDocumentBaseTitle(normalizedSettings, saved.pages);
        if (
          saved.settings.fileName === 'Dokumentasi_Kegiatan_Pembelajaran' &&
          savedTitle
        ) {
          normalizedSettings.fileName = sanitizeFileName(savedTitle);
        }
        setProject({ ...saved, settings: normalizedSettings });
        setCurrentPageIndex(0);
      }
      if (mounted) {
        setHasLoadedInitial(true);
      }
      const quota = await checkStorageQuotaWarning();
      if (mounted && quota.nearLimit) {
        setStorageWarning(
          `Penyimpanan browser hampir penuh (${quota.percentUsed}% terpakai). Disarankan mengekspor proyek secara berkala.`
        );
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!hasLoadedInitial) return;
    setSaveStatus('saving');
    const timer = setTimeout(async () => {
      try {
        await saveProjectToDB(project, 'active_project');
        setSaveStatus('saved');
        const quota = await checkStorageQuotaWarning();
        if (quota.nearLimit) {
          setStorageWarning(
            `Penyimpanan perangkat hampir penuh (${quota.percentUsed}%). Ekspor file proyek atau hapus proyek lama.`
          );
        } else {
          setStorageWarning(null);
        }
      } catch {
        setSaveStatus('unsaved');
      }
    }, 900);
    return () => clearTimeout(timer);
  }, [project, hasLoadedInitial]);

  useEffect(() => {
    const basePaper = PAPER_DIMENSIONS_MM[project.settings.paperSize];
    let styleEl = document.getElementById('dynamic-print-page-style') as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'dynamic-print-page-style';
      document.head.appendChild(styleEl);
    }
    const firstOrient = resolvePageConfig(project.settings, project.pages[0]).orientation;
    const defaultW = firstOrient === 'landscape' ? basePaper.height : basePaper.width;
    const defaultH = firstOrient === 'landscape' ? basePaper.width : basePaper.height;
    styleEl.textContent = `@media print {
      @page { size: ${defaultW}mm ${defaultH}mm; margin: 0; }
      @page page-portrait { size: ${basePaper.width}mm ${basePaper.height}mm; margin: 0; }
      @page page-landscape { size: ${basePaper.height}mm ${basePaper.width}mm; margin: 0; }
      .print-page-portrait { page: page-portrait; }
      .print-page-landscape { page: page-landscape; }
    }`;
  }, [project.settings, project.pages]);

  const photoList = useMemo(() => {
    const orderedIds = collectOrderedPhotoIds(project.pages);
    const seen = new Set<string>();
    const list: PhotoItem[] = [];
    for (const id of orderedIds) {
      if (project.photos[id] && !seen.has(id)) {
        seen.add(id);
        list.push(project.photos[id]);
      }
    }
    for (const p of Object.values(project.photos)) {
      if (!seen.has(p.id)) list.push(p);
    }
    return list;
  }, [project.pages, project.photos]);

  const safePageIndex = Math.min(currentPageIndex, Math.max(0, project.pages.length - 1));
  const currentPage = project.pages[safePageIndex] || project.pages[0];
  const currentLayout = useMemo(
    () => computePageLayout(project.settings, currentPage, safePageIndex),
    [project.settings, currentPage, safePageIndex]
  );

  const resolvedPageRange = useMemo(
    () =>
      resolveExportPageRange(
        pageRangeMode,
        customPageRange,
        safePageIndex,
        project.pages.length
      ),
    [pageRangeMode, customPageRange, safePageIndex, project.pages.length]
  );

  const updateSettings = (patch: Partial<DocumentSettingsType>) => {
    setProject((prev) => {
      const prevBaseTitle = getDocumentBaseTitle(prev.settings, prev.pages);
      const nextSettings = { ...prev.settings, ...patch };
      let nextPages = prev.pages;
      // When switching to per-page titles, copy existing global title to Page 1 if Page 1 customTitle is empty
      if (
        patch.titleMode === 'per-page' &&
        prev.pages[0] &&
        !prev.pages[0].customTitle.trim() &&
        nextSettings.titleText.trim()
      ) {
        nextPages = prev.pages.map((pg, idx) =>
          idx === 0 ? { ...pg, customTitle: nextSettings.titleText.trim() } : pg
        );
      }
      if (!('fileName' in patch)) {
        const nextBaseTitle = getDocumentBaseTitle(nextSettings, nextPages);
        if (nextBaseTitle && isFileNameSyncedWithTitle(prev.settings.fileName, prevBaseTitle)) {
          nextSettings.fileName = sanitizeFileName(nextBaseTitle);
        }
      }
      return {
        ...prev,
        settings: nextSettings,
        pages: nextPages,
      };
    });
  };

  const handleUpdatePageConfig = (
    pageIndex: number,
    patch: {
      gridPreset?: GridPreset;
      customCols?: number;
      customRows?: number;
      photoSizePreset?: PhotoSizePreset;
      photoSizeOrientation?: PhotoSizeOrientation;
      customPhotoWidthMm?: number;
      customPhotoHeightMm?: number;
      orientation?: Orientation;
      photoFitMode?: PhotoFitMode | undefined;
      hideTitle?: boolean;
    }
  ) => {
    setProject((prev) => {
      const target = prev.pages[pageIndex];
      if (!target) return prev;

      const currentPreset = target.gridPreset || prev.settings.gridPreset;
      const currentCols = target.customCols ?? prev.settings.customCols ?? 4;
      const currentRows = target.customRows ?? prev.settings.customRows ?? 4;
      const nextPreset = patch.gridPreset ?? currentPreset;
      const nextCols = patch.customCols ?? currentCols;
      const nextRows = patch.customRows ?? currentRows;

      const prevCap = getGridDimensions(currentPreset, currentCols, currentRows).slotsPerPage;
      const nextCap = getGridDimensions(nextPreset, nextCols, nextRows).slotsPerPage;
      const gridChanged =
        nextPreset !== currentPreset ||
        (nextPreset === 'custom' && (nextCols !== currentCols || nextRows !== currentRows)) ||
        prevCap !== nextCap;

      const nextOrientation =
        patch.orientation !== undefined
          ? patch.orientation
          : nextPreset !== currentPreset
          ? nextPreset === 'grid8'
            ? 'landscape'
            : nextPreset === 'grid16' || nextPreset === 'grid3'
            ? 'portrait'
            : target.orientation || prev.settings.orientation
          : target.orientation || prev.settings.orientation;

      const nextPhotoSizePreset =
        'photoSizePreset' in patch
          ? patch.photoSizePreset
          : patch.gridPreset === 'grid3'
          ? 'auto'
          : target.photoSizePreset;
      const nextPhotoSizeOrientation =
        'photoSizeOrientation' in patch ? patch.photoSizeOrientation : target.photoSizeOrientation;
      const nextCustomPhotoWidthMm =
        'customPhotoWidthMm' in patch ? patch.customPhotoWidthMm : target.customPhotoWidthMm;
      const nextCustomPhotoHeightMm =
        'customPhotoHeightMm' in patch ? patch.customPhotoHeightMm : target.customPhotoHeightMm;

      const nextFitMode =
        'photoFitMode' in patch ? patch.photoFitMode : target.photoFitMode;
      const nextHideTitle =
        'hideTitle' in patch ? patch.hideTitle : target.hideTitle;

      const updatedPages = prev.pages.map((pg, i) =>
        i === pageIndex
          ? {
              ...pg,
              gridPreset: nextPreset,
              customCols: nextCols,
              customRows: nextRows,
              photoSizePreset: nextPhotoSizePreset,
              photoSizeOrientation: nextPhotoSizeOrientation,
              customPhotoWidthMm: nextCustomPhotoWidthMm,
              customPhotoHeightMm: nextCustomPhotoHeightMm,
              orientation: nextOrientation,
              photoFitMode: nextFitMode,
              hideTitle: nextHideTitle,
            }
          : pg
      );

      let finalPages = updatedPages;

      if (gridChanged) {
        if (prev.settings.layoutMode === 'auto') {
          const orderedIds = collectOrderedPhotoIds(updatedPages);
          finalPages = packPhotosIntoPages(
            orderedIds,
            updatedPages,
            prev.settings.gridPreset,
            prev.settings.orientation,
            prev.settings.customCols,
            prev.settings.customRows
          );
        } else {
          const oldSlots = [...updatedPages[pageIndex].slots];
          const keptSlots = Array.from({ length: nextCap }, (_, i) => oldSlots[i] ?? null);
          const overflowIds = oldSlots.slice(nextCap).filter((id): id is string => Boolean(id));

          finalPages = updatedPages.map((pg, i) =>
            i === pageIndex ? { ...pg, slots: keptSlots } : { ...pg, slots: [...pg.slots] }
          );

          if (overflowIds.length > 0) {
            const queue = [...overflowIds];
            for (let p = pageIndex + 1; p < finalPages.length && queue.length > 0; p++) {
              const pCfg = finalPages[p];
              const pCap = getGridDimensions(
                pCfg.gridPreset || prev.settings.gridPreset,
                pCfg.customCols ?? prev.settings.customCols,
                pCfg.customRows ?? prev.settings.customRows
              ).slotsPerPage;
              while (finalPages[p].slots.length < pCap) finalPages[p].slots.push(null);
              for (let s = 0; s < pCap && queue.length > 0; s++) {
                if (!finalPages[p].slots[s]) {
                  finalPages[p].slots[s] = queue.shift()!;
                }
              }
            }
            while (queue.length > 0) {
              const newPg = createEmptyPage('', nextCap, {
                gridPreset: nextPreset,
                customCols: nextCols,
                customRows: nextRows,
                photoSizePreset: nextPhotoSizePreset,
                photoSizeOrientation: nextPhotoSizeOrientation,
                customPhotoWidthMm: nextCustomPhotoWidthMm,
                customPhotoHeightMm: nextCustomPhotoHeightMm,
                orientation: nextOrientation,
                photoFitMode: nextFitMode,
              });
              for (let s = 0; s < nextCap && queue.length > 0; s++) {
                newPg.slots[s] = queue.shift()!;
              }
              finalPages.push(newPg);
            }
          }
        }
      }

      const nextSettings =
        pageIndex === safePageIndex
          ? {
              ...prev.settings,
              gridPreset: nextPreset,
              customCols: nextCols,
              customRows: nextRows,
              orientation: nextOrientation,
              ...(nextPhotoSizePreset ? { photoSizePreset: nextPhotoSizePreset } : {}),
              ...(nextPhotoSizeOrientation ? { photoSizeOrientation: nextPhotoSizeOrientation } : {}),
              ...(nextCustomPhotoWidthMm !== undefined ? { customPhotoWidthMm: nextCustomPhotoWidthMm } : {}),
              ...(nextCustomPhotoHeightMm !== undefined ? { customPhotoHeightMm: nextCustomPhotoHeightMm } : {}),
              ...(nextFitMode ? { photoFitMode: nextFitMode } : {}),
            }
          : prev.settings;

      return {
        ...prev,
        settings: nextSettings,
        pages: finalPages,
      };
    });
  };

  const handleApplyLayoutToAllPages = () => {
    const activeCfg = resolvePageConfig(project.settings, currentPage);
    setProject((prev) => {
      const targetPreset = activeCfg.gridPreset;
      const targetCols = activeCfg.customCols;
      const targetRows = activeCfg.customRows;
      const targetOrient = activeCfg.orientation;
      const targetFit = activeCfg.photoFitMode;
      const targetSizePreset = activeCfg.photoSizePreset;
      const targetSizeOrient = activeCfg.photoSizeOrientation;
      const targetCustomW = activeCfg.customPhotoWidthMm;
      const targetCustomH = activeCfg.customPhotoHeightMm;
      const targetCap = activeCfg.slotsPerPage;

      const uniformed = prev.pages.map((pg) => ({
        ...pg,
        gridPreset: targetPreset,
        customCols: targetCols,
        customRows: targetRows,
        photoSizePreset: targetSizePreset,
        photoSizeOrientation: targetSizeOrient,
        customPhotoWidthMm: targetCustomW,
        customPhotoHeightMm: targetCustomH,
        orientation: targetOrient,
        photoFitMode: targetFit,
      }));

      const nextSettings = {
        ...prev.settings,
        gridPreset: targetPreset,
        customCols: targetCols,
        customRows: targetRows,
        photoSizePreset: targetSizePreset,
        photoSizeOrientation: targetSizeOrient,
        customPhotoWidthMm: targetCustomW,
        customPhotoHeightMm: targetCustomH,
        orientation: targetOrient,
        photoFitMode: targetFit,
      };

      if (prev.settings.layoutMode === 'auto') {
        const orderedIds = collectOrderedPhotoIds(uniformed);
        return {
          ...prev,
          settings: nextSettings,
          pages: packPhotosIntoPages(
            orderedIds,
            uniformed,
            targetPreset,
            targetOrient,
            targetCols,
            targetRows
          ),
        };
      }

      const allIds = collectOrderedPhotoIds(uniformed);
      const nextPages = packPhotosIntoPages(
        allIds,
        uniformed,
        targetPreset,
        targetOrient,
        targetCols,
        targetRows
      );
      if (nextPages.length >= uniformed.length && targetCap > 0) {
        return {
          ...prev,
          settings: nextSettings,
          pages: nextPages,
        };
      }
      return {
        ...prev,
        settings: nextSettings,
        pages: uniformed.map((pg) => ({
          ...pg,
          slots: Array.from({ length: targetCap }, (_, i) => pg.slots[i] ?? null),
        })),
      };
    });
    notify('success', `Jumlah, ukuran & orientasi Halaman ${safePageIndex + 1} diterapkan ke semua halaman.`);
  };

  const handleSelectPageForFill = (targetIdx: number) => {
    setProject((prev) => {
      const earlierHasEmpty = prev.pages.slice(0, targetIdx).some((pg) => {
        const cap = getGridDimensions(
          pg.gridPreset || prev.settings.gridPreset,
          pg.customCols ?? prev.settings.customCols,
          pg.customRows ?? prev.settings.customRows
        ).slotsPerPage;
        return pg.slots.slice(0, cap).filter(Boolean).length < cap;
      });
      if (earlierHasEmpty && prev.settings.layoutMode === 'auto') {
        return {
          ...prev,
          settings: { ...prev.settings, layoutMode: 'manual' },
        };
      }
      return prev;
    });
    setCurrentPageIndex(targetIdx);
    setDesktopRightTab('upload');
    setMobileTab('upload');
    notify('info', `Target pengisian foto diarahkan ke Halaman ${targetIdx + 1}.`);
  };

  const handleJumpToFillNewPage = () => {
    const targetIdx = project.pages.length;
    setProject((prev) => {
      const refPage = prev.pages[safePageIndex] || prev.pages[prev.pages.length - 1];
      const nextPreset = refPage?.gridPreset || prev.settings.gridPreset;
      const nextCols = refPage?.customCols ?? prev.settings.customCols;
      const nextRows = refPage?.customRows ?? prev.settings.customRows;
      const nextOrient = refPage?.orientation || prev.settings.orientation;
      const cap = getGridDimensions(nextPreset, nextCols, nextRows).slotsPerPage;
      const nextPages = [
        ...prev.pages,
        createEmptyPage('', cap, {
          gridPreset: nextPreset,
          customCols: nextCols,
          customRows: nextRows,
          photoSizePreset: refPage?.photoSizePreset,
          photoSizeOrientation: refPage?.photoSizeOrientation,
          customPhotoWidthMm: refPage?.customPhotoWidthMm,
          customPhotoHeightMm: refPage?.customPhotoHeightMm,
          orientation: nextOrient,
          photoFitMode: refPage?.photoFitMode,
        }),
      ];
      return {
        ...prev,
        settings: { ...prev.settings, layoutMode: 'manual' },
        pages: nextPages,
      };
    });
    setCurrentPageIndex(targetIdx);
    setDesktopRightTab('upload');
    setMobileTab('upload');
    notify('info', `Meloncat ke Halaman ${targetIdx + 1}. Unggah foto untuk mengisi halaman ini.`);
  };

  const handleJumpToFillOtherPageFromGrid = () => {
    const otherEmptyIdx = project.pages.findIndex((pg, idx) => {
      if (idx === safePageIndex) return false;
      const cap = getGridDimensions(
        pg.gridPreset || project.settings.gridPreset,
        pg.customCols ?? project.settings.customCols,
        pg.customRows ?? project.settings.customRows
      ).slotsPerPage;
      return pg.slots.slice(0, cap).filter(Boolean).length < cap;
    });
    if (otherEmptyIdx >= 0) {
      handleSelectPageForFill(otherEmptyIdx);
    } else {
      handleJumpToFillNewPage();
    }
  };

  const handlePhotosAdded = (newPhotos: PhotoItem[]) => {
    setProject((prev) => {
      const nextPhotos = { ...prev.photos };
      newPhotos.forEach((p) => {
        nextPhotos[p.id] = p;
      });
      const newIds = newPhotos.map((p) => p.id);

      if (prev.settings.layoutMode === 'auto') {
        const existingOrdered = collectOrderedPhotoIds(prev.pages);
        const allIds = [...existingOrdered, ...newIds];
        const nextPages = packPhotosIntoPages(
          allIds,
          prev.pages,
          prev.settings.gridPreset,
          prev.settings.orientation,
          prev.settings.customCols,
          prev.settings.customRows
        );
        return { ...prev, photos: nextPhotos, pages: nextPages };
      } else {
        const nextPages = prev.pages.map((pg) => {
          const cap = getGridDimensions(
            pg.gridPreset || prev.settings.gridPreset,
            pg.customCols ?? prev.settings.customCols,
            pg.customRows ?? prev.settings.customRows
          ).slotsPerPage;
          return {
            ...pg,
            slots: Array.from({ length: cap }, (_, i) => pg.slots[i] ?? null),
          };
        });
        const queue = [...newIds];
        const startPage = Math.min(safePageIndex, Math.max(0, nextPages.length - 1));

        for (let p = startPage; p < nextPages.length && queue.length > 0; p++) {
          const cap = nextPages[p].slots.length;
          for (let s = 0; s < cap && queue.length > 0; s++) {
            if (!nextPages[p].slots[s]) {
              nextPages[p].slots[s] = queue.shift()!;
            }
          }
        }

        const lastPg = nextPages[nextPages.length - 1];
        const overflowPreset = lastPg?.gridPreset || prev.settings.gridPreset;
        const overflowCols = lastPg?.customCols ?? prev.settings.customCols;
        const overflowRows = lastPg?.customRows ?? prev.settings.customRows;
        const overflowOrient = lastPg?.orientation || prev.settings.orientation;
        const overflowCap = getGridDimensions(overflowPreset, overflowCols, overflowRows).slotsPerPage;

        while (queue.length > 0) {
          const newPg = createEmptyPage('', overflowCap, {
            gridPreset: overflowPreset,
            customCols: overflowCols,
            customRows: overflowRows,
            photoSizePreset: lastPg?.photoSizePreset,
            photoSizeOrientation: lastPg?.photoSizeOrientation,
            customPhotoWidthMm: lastPg?.customPhotoWidthMm,
            customPhotoHeightMm: lastPg?.customPhotoHeightMm,
            orientation: overflowOrient,
            photoFitMode: lastPg?.photoFitMode,
          });
          for (let s = 0; s < overflowCap && queue.length > 0; s++) {
            newPg.slots[s] = queue.shift()!;
          }
          nextPages.push(newPg);
        }

        return { ...prev, photos: nextPhotos, pages: nextPages };
      }
    });
  };

  const handleReplacePhotoObj = (oldPhotoId: string, newPhoto: PhotoItem) => {
    setProject((prev) => {
      const nextPhotos = { ...prev.photos };
      delete nextPhotos[oldPhotoId];
      nextPhotos[newPhoto.id] = newPhoto;

      const nextPages = prev.pages.map((pg) => ({
        ...pg,
        slots: pg.slots.map((sid) => (sid === oldPhotoId ? newPhoto.id : sid)),
      }));
      return { ...prev, photos: nextPhotos, pages: nextPages };
    });
  };

  const handleReplacePhotoFromFile = async (photoId: string, file: File) => {
    try {
      const res = await processAndCompressPhoto(file, project.settings.compressionQuality);
      handleReplacePhotoObj(photoId, res.photo);
      setEditingPhotoId(res.photo.id);
      notify('success', 'Foto berhasil diganti dan dikompres otomatis.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal mengganti foto.');
    }
  };

  const handleDeletePhoto = (photoId: string) => {
    setProject((prev) => {
      const nextPhotos = { ...prev.photos };
      delete nextPhotos[photoId];

      if (prev.settings.layoutMode === 'auto') {
        const remainingIds = collectOrderedPhotoIds(prev.pages).filter((id) => id !== photoId);
        const nextPages = packPhotosIntoPages(
          remainingIds,
          prev.pages,
          prev.settings.gridPreset,
          prev.settings.orientation,
          prev.settings.customCols,
          prev.settings.customRows
        );
        return { ...prev, photos: nextPhotos, pages: nextPages };
      } else {
        const nextPages = prev.pages.map((pg) => ({
          ...pg,
          slots: pg.slots.map((sid) => (sid === photoId ? null : sid)),
        }));
        return { ...prev, photos: nextPhotos, pages: nextPages };
      }
    });
    if (currentPageIndex >= project.pages.length) {
      setCurrentPageIndex(Math.max(0, project.pages.length - 1));
    }
  };

  const handleClearAllPhotos = () => {
    setConfirmDialog({
      title: 'Hapus Semua Foto?',
      message: `Tindakan ini akan menghapus seluruh ${photoList.length} foto dari dokumen aktif. Foto tidak dapat dikembalikan kecuali sudah disimpan di proyek.`,
      confirmLabel: 'Ya, Hapus Semua',
      onConfirm: () => {
        setProject((prev) => {
          const first = prev.pages[0];
          const firstPreset = first?.gridPreset || prev.settings.gridPreset;
          const firstCols = first?.customCols ?? prev.settings.customCols;
          const firstRows = first?.customRows ?? prev.settings.customRows;
          const firstOrient = first?.orientation || prev.settings.orientation;
          const firstCap = getGridDimensions(firstPreset, firstCols, firstRows).slotsPerPage;
          return {
            ...prev,
            photos: {},
            pages: [
              createEmptyPage(first?.customTitle || '', firstCap, {
                gridPreset: firstPreset,
                customCols: firstCols,
                customRows: firstRows,
                photoSizePreset: first?.photoSizePreset,
                photoSizeOrientation: first?.photoSizeOrientation,
                customPhotoWidthMm: first?.customPhotoWidthMm,
                customPhotoHeightMm: first?.customPhotoHeightMm,
                orientation: firstOrient,
                photoFitMode: first?.photoFitMode,
              }),
            ],
          };
        });
        setCurrentPageIndex(0);
        setConfirmDialog(null);
        notify('info', 'Semua foto berhasil dihapus.');
      },
    });
  };

  const handleNewDocument = () => {
    const startFresh = () => {
      setProject(createDefaultProject());
      setCurrentPageIndex(0);
      setConfirmDialog(null);
      notify('info', 'Dokumen baru siap digunakan.');
    };

    if (photoList.length > 0) {
      setConfirmDialog({
        title: 'Buat Dokumen Baru?',
        message:
          'Dokumen saat ini memiliki foto. Pastikan Anda sudah menyimpan proyek jika ingin membukanya kembali nanti.',
        confirmLabel: 'Buat Dokumen Baru',
        onConfirm: startFresh,
      });
    } else {
      startFresh();
    }
  };

  const handleUpdatePhoto = (photoId: string, patch: Partial<PhotoItem>) => {
    setProject((prev) => {
      const existing = prev.photos[photoId];
      if (!existing) return prev;
      return {
        ...prev,
        photos: {
          ...prev.photos,
          [photoId]: { ...existing, ...patch },
        },
      };
    });
  };

  const handleChangeLayoutMode = (mode: LayoutMode) => {
    setProject((prev) => {
      if (mode === 'auto') {
        const ordered = collectOrderedPhotoIds(prev.pages);
        return {
          ...prev,
          settings: { ...prev.settings, layoutMode: 'auto' },
          pages: packPhotosIntoPages(
            ordered,
            prev.pages,
            prev.settings.gridPreset,
            prev.settings.orientation,
            prev.settings.customCols,
            prev.settings.customRows
          ),
        };
      }
      return {
        ...prev,
        settings: { ...prev.settings, layoutMode: 'manual' },
      };
    });
  };

  const handleAutoRepack = () => {
    setProject((prev) => {
      const ordered = collectOrderedPhotoIds(prev.pages);
      return {
        ...prev,
        pages: packPhotosIntoPages(
          ordered,
          prev.pages,
          prev.settings.gridPreset,
          prev.settings.orientation,
          prev.settings.customCols,
          prev.settings.customRows
        ),
      };
    });
    setCurrentPageIndex(0);
    notify('success', 'Seluruh foto dirapikan dan dipadatkan ulang.');
  };

  const handleSwapOrMoveSlot = (
    fromPageIdx: number,
    fromSlotIdx: number,
    toPageIdx: number,
    toSlotIdx: number
  ) => {
    setProject((prev) => {
      const nextPages = prev.pages.map((pg) => {
        const cap = getGridDimensions(
          pg.gridPreset || prev.settings.gridPreset,
          pg.customCols ?? prev.settings.customCols,
          pg.customRows ?? prev.settings.customRows
        ).slotsPerPage;
        return {
          ...pg,
          slots: Array.from({ length: cap }, (_, i) => pg.slots[i] ?? null),
        };
      });
      const sourceId = nextPages[fromPageIdx]?.slots[fromSlotIdx] || null;
      const targetId = nextPages[toPageIdx]?.slots[toSlotIdx] || null;
      if (!nextPages[fromPageIdx] || !nextPages[toPageIdx]) return prev;

      nextPages[fromPageIdx].slots[fromSlotIdx] = targetId;
      nextPages[toPageIdx].slots[toSlotIdx] = sourceId;

      if (prev.settings.layoutMode === 'auto') {
        const packedIds = collectOrderedPhotoIds(nextPages);
        return {
          ...prev,
          pages: packPhotosIntoPages(
            packedIds,
            nextPages,
            prev.settings.gridPreset,
            prev.settings.orientation,
            prev.settings.customCols,
            prev.settings.customRows
          ),
        };
      }
      return { ...prev, pages: nextPages };
    });
  };

  const handleMovePhotoToPage = (
    fromPageIdx: number,
    fromSlotIdx: number,
    targetPageIdx: number
  ) => {
    if (fromPageIdx === targetPageIdx) return;
    setProject((prev) => {
      const nextPages = prev.pages.map((pg) => {
        const cap = getGridDimensions(
          pg.gridPreset || prev.settings.gridPreset,
          pg.customCols ?? prev.settings.customCols,
          pg.customRows ?? prev.settings.customRows
        ).slotsPerPage;
        return {
          ...pg,
          slots: Array.from({ length: cap }, (_, i) => pg.slots[i] ?? null),
        };
      });
      const srcPage = nextPages[fromPageIdx];
      const dstPage = nextPages[targetPageIdx];
      if (!srcPage || !dstPage) return prev;

      const movingId = srcPage.slots[fromSlotIdx];
      if (!movingId) return prev;

      const emptyIdx = dstPage.slots.findIndex((s) => s === null);
      if (emptyIdx >= 0) {
        dstPage.slots[emptyIdx] = movingId;
        srcPage.slots[fromSlotIdx] = null;
      } else {
        const lastIdx = dstPage.slots.length - 1;
        const displacedId = dstPage.slots[lastIdx];
        dstPage.slots[lastIdx] = movingId;
        srcPage.slots[fromSlotIdx] = displacedId;
      }

      return {
        ...prev,
        settings: { ...prev.settings, layoutMode: 'manual' },
        pages: nextPages,
      };
    });
    setCurrentPageIndex(targetPageIdx);
    notify('info', `Foto dipindahkan ke Halaman ${targetPageIdx + 1}.`);
  };

  const handleAddSheet = (options?: { preset?: GridPreset; hideTitle?: boolean }) => {
    const nextIdx = project.pages.length;
    setProject((prev) => {
      const refPage = prev.pages[safePageIndex] || prev.pages[prev.pages.length - 1];
      const preset = options?.preset || refPage?.gridPreset || prev.settings.gridPreset;
      const customCols = refPage?.customCols ?? prev.settings.customCols;
      const customRows = refPage?.customRows ?? prev.settings.customRows;
      const orient: Orientation = options?.preset
        ? options.preset === 'grid8'
          ? 'landscape'
          : options.preset === 'grid16' || options.preset === 'grid3'
          ? 'portrait'
          : refPage?.orientation || prev.settings.orientation
        : refPage?.orientation || prev.settings.orientation;
      const cap = getGridDimensions(preset, customCols, customRows).slotsPerPage;
      const nextPages = [
        ...prev.pages,
        createEmptyPage('', cap, {
          gridPreset: preset,
          customCols,
          customRows,
          photoSizePreset: options?.preset === 'grid3' ? 'auto' : refPage?.photoSizePreset,
          photoSizeOrientation: refPage?.photoSizeOrientation,
          customPhotoWidthMm: refPage?.customPhotoWidthMm,
          customPhotoHeightMm: refPage?.customPhotoHeightMm,
          orientation: orient,
          photoFitMode: refPage?.photoFitMode,
          hideTitle: options?.hideTitle,
        }),
      ];
      return {
        ...prev,
        settings: { ...prev.settings, layoutMode: 'manual' },
        pages: nextPages,
      };
    });
    setCurrentPageIndex(nextIdx);
    const labelSuffix = options?.hideTitle ? ' tanpa judul' : '';
    notify('info', `Lembar baru (Halaman ${nextIdx + 1})${labelSuffix} ditambahkan.`);
  };

  const handleDuplicatePage = (index: number) => {
    setProject((prev) => {
      const target = prev.pages[index];
      if (!target) return prev;
      const targetPreset = target.gridPreset || prev.settings.gridPreset;
      const targetCols = target.customCols ?? prev.settings.customCols;
      const targetRows = target.customRows ?? prev.settings.customRows;
      const targetOrient = target.orientation || prev.settings.orientation;
      const targetCap = getGridDimensions(targetPreset, targetCols, targetRows).slotsPerPage;
      const newPhotos = { ...prev.photos };
      const clonedSlots = Array.from({ length: targetCap }, (_, i) => {
        const pid = target.slots[i];
        if (!pid || !prev.photos[pid]) return null;
        const orig = prev.photos[pid];
        const copyId = `photo_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        newPhotos[copyId] = { ...orig, id: copyId };
        return copyId;
      });
      const copyPage: PageData = {
        id: createEmptyPage('', targetCap).id,
        customTitle: target.customTitle,
        hideTitle: target.hideTitle,
        gridPreset: targetPreset,
        customCols: targetCols,
        customRows: targetRows,
        photoSizePreset: target.photoSizePreset,
        photoSizeOrientation: target.photoSizeOrientation,
        customPhotoWidthMm: target.customPhotoWidthMm,
        customPhotoHeightMm: target.customPhotoHeightMm,
        orientation: targetOrient,
        photoFitMode: target.photoFitMode,
        slots: clonedSlots,
      };
      const nextPages = [...prev.pages];
      nextPages.splice(index + 1, 0, copyPage);
      return {
        ...prev,
        settings: { ...prev.settings, layoutMode: 'manual' },
        photos: newPhotos,
        pages: nextPages,
      };
    });
    setCurrentPageIndex(index + 1);
    notify('success', `Halaman ${index + 1} berhasil diduplikat.`);
  };

  const handleDeletePage = (index: number) => {
    if (project.pages.length <= 1) return;
    setProject((prev) => {
      const nextPages = prev.pages.filter((_, i) => i !== index);
      const stillUsed = new Set<string>();
      for (const pg of nextPages) {
        for (const s of pg.slots) {
          if (s) stillUsed.add(s);
        }
      }
      const nextPhotos: Record<string, PhotoItem> = {};
      for (const [id, p] of Object.entries(prev.photos)) {
        if (stillUsed.has(id)) nextPhotos[id] = p;
      }
      return { ...prev, photos: nextPhotos, pages: nextPages };
    });
    setCurrentPageIndex((prevIdx) => Math.max(0, Math.min(prevIdx, project.pages.length - 2)));
  };

  const handleMovePage = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= project.pages.length) return;
    setProject((prev) => {
      const nextPages = [...prev.pages];
      const [moved] = nextPages.splice(fromIdx, 1);
      nextPages.splice(toIdx, 0, moved);
      return { ...prev, pages: nextPages };
    });
    setCurrentPageIndex(toIdx);
  };

  const handleUpdatePageTitle = (index: number, title: string) => {
    setProject((prev) => {
      const prevBaseTitle = getDocumentBaseTitle(prev.settings, prev.pages);
      const nextPages = prev.pages.map((pg, i) => (i === index ? { ...pg, customTitle: title } : pg));
      let nextSettings = prev.settings;
      if (prev.settings.titleMode === 'per-page') {
        const nextBaseTitle = getDocumentBaseTitle(prev.settings, nextPages);
        if (nextBaseTitle && isFileNameSyncedWithTitle(prev.settings.fileName, prevBaseTitle)) {
          nextSettings = {
            ...prev.settings,
            fileName: sanitizeFileName(nextBaseTitle),
          };
        }
      }
      return {
        ...prev,
        settings: nextSettings,
        pages: nextPages,
      };
    });
  };

  const validateBeforeExport = (): boolean => {
    if (photoList.length === 0) {
      notify('error', 'Belum ada foto yang diunggah. Unggah minimal 1 foto sebelum mengekspor dokumen.');
      return false;
    }
    for (let i = 0; i < project.pages.length; i++) {
      const marginCheck = validateMargins(project.settings, project.pages[i]);
      if (!marginCheck.valid) {
        notify('error', `Halaman ${i + 1}: ${marginCheck.error || 'Pengaturan margin tidak valid.'}`);
        return false;
      }
    }
    if (
      (project.settings.titleMode === 'all' || project.settings.titleMode === 'first') &&
      !project.settings.titleText.trim()
    ) {
      notify('info', 'Judul dokumen kosong — mengekspor halaman tanpa teks judul.');
    }
    return true;
  };

  const validatePageRangeSelection = (): boolean => {
    if (resolvedPageRange.error || resolvedPageRange.indices.length === 0) {
      notify(
        'error',
        resolvedPageRange.error || 'Pilih minimal 1 halaman yang valid untuk diunduh.'
      );
      return false;
    }
    return true;
  };

  const handleDownloadDOCX = async () => {
    if (!validateBeforeExport() || !validatePageRangeSelection()) return;
    setExportingType('docx');
    setExportProgress('Menyiapkan dokumen Word...');
    try {
      const blob = await generateDOCXBlob(
        project,
        (cur, total) => {
          setExportProgress(`Menyusun halaman Word ${cur} dari ${total}...`);
        },
        resolvedPageRange.indices
      );
      const baseFileName = sanitizeFileName(
        project.settings.fileName.trim() || getDocumentBaseTitle(project.settings, project.pages)
      );
      const name = buildExportFileNameWithRange(baseFileName, resolvedPageRange, 'docx');
      triggerBlobDownload(blob, name);
      notify('success', `File "${name}" (${resolvedPageRange.indices.length} hal.) berhasil diunduh.`);
    } catch (err) {
      notify(
        'error',
        err instanceof Error ? err.message : 'Gagal membuat file Word (DOCX).',
        () => void handleDownloadDOCX()
      );
    } finally {
      setExportingType(null);
      setExportProgress('');
    }
  };

  const handleDownloadPDF = async () => {
    if (!validateBeforeExport() || !validatePageRangeSelection()) return;
    setExportingType('pdf');
    setExportProgress('Menyiapkan dokumen PDF...');
    try {
      const blob = await generatePDFBlob(
        project,
        (cur, total) => {
          setExportProgress(`Merender halaman PDF ${cur} dari ${total}...`);
        },
        resolvedPageRange.indices
      );
      const baseFileName = sanitizeFileName(
        project.settings.fileName.trim() || getDocumentBaseTitle(project.settings, project.pages)
      );
      const name = buildExportFileNameWithRange(baseFileName, resolvedPageRange, 'pdf');
      triggerBlobDownload(blob, name);
      notify('success', `File "${name}" (${resolvedPageRange.indices.length} hal.) berhasil diunduh.`);
    } catch (err) {
      notify(
        'error',
        err instanceof Error ? err.message : 'Gagal membuat file PDF.',
        () => void handleDownloadPDF()
      );
    } finally {
      setExportingType(null);
      setExportProgress('');
    }
  };

  const handleSharePDF = async () => {
    if (!validateBeforeExport() || !validatePageRangeSelection()) return;
    if (typeof navigator === 'undefined' || !navigator.share) {
      notify('info', 'Browser ini tidak mendukung fitur Bagikan langsung. Gunakan Download PDF.');
      return;
    }
    setExportingType('share');
    setExportProgress('Menyiapkan PDF untuk dibagikan...');
    try {
      const blob = await generatePDFBlob(
        project,
        (cur, total) => {
          setExportProgress(`Merender PDF ${cur}/${total}...`);
        },
        resolvedPageRange.indices
      );
      const baseFileName = sanitizeFileName(
        project.settings.fileName.trim() || getDocumentBaseTitle(project.settings, project.pages)
      );
      const fileName = buildExportFileNameWithRange(baseFileName, resolvedPageRange, 'pdf');
      const file = new File([blob], fileName, { type: 'application/pdf' });
      if (navigator.canShare && !navigator.canShare({ files: [file] })) {
        triggerBlobDownload(blob, fileName);
        notify('info', 'Perangkat belum mendukung berbagi file PDF langsung; file diunduh sebagai gantinya.');
      } else {
        await navigator.share({
          title: project.settings.titleText || 'Dokumentasi Kegiatan',
          text: 'Dokumen Foto Dokumentasi Pro',
          files: [file],
        });
      }
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        notify('error', 'Gagal membagikan PDF.', () => void handleSharePDF());
      }
    } finally {
      setExportingType(null);
      setExportProgress('');
    }
  };

  const handlePrint = () => {
    if (!validateBeforeExport() || !validatePageRangeSelection()) return;
    if (project.settings.paperSize === 'F4') {
      setShowF4PrintModal(true);
      return;
    }
    window.print();
  };

  const editingPhoto = editingPhotoId ? project.photos[editingPhotoId] : null;
  const paperLabel = PAPER_DIMENSIONS_MM[project.settings.paperSize].label;
  const hasMixedLayouts = useMemo(() => {
    if (project.pages.length <= 1) return false;
    const first = resolvePageConfig(project.settings, project.pages[0]);
    return project.pages.some((pg) => {
      const cfg = resolvePageConfig(project.settings, pg);
      return (
        cfg.gridPreset !== first.gridPreset ||
        cfg.cols !== first.cols ||
        cfg.rows !== first.rows ||
        cfg.orientation !== first.orientation ||
        cfg.photoSizePreset !== first.photoSizePreset
      );
    });
  }, [project.pages, project.settings]);
  const gridLabel = hasMixedLayouts
    ? `Campuran (Hal. ${safePageIndex + 1}: ${currentLayout.cols}×${currentLayout.rows})`
    : `${getGridShortLabel(currentLayout.gridPreset, currentLayout.cols, currentLayout.rows)}${
        currentLayout.photoSizePreset !== 'auto'
          ? ` · ${PHOTO_SIZE_PRESETS[currentLayout.photoSizePreset].shortLabel}`
          : ''
      } · ${currentLayout.orientation === 'portrait' ? 'Portrait' : 'Landscape'}`;

  return (
    <>
      <div className="no-print flex min-h-screen flex-col bg-[#F3F4F6] text-slate-900 lg:h-screen lg:overflow-hidden">
        {/* Top Header */}
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-[#163A63] text-white shadow-xs">
          <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 lg:px-6">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src="/icon.svg"
                alt="Logo Foto Dokumentasi Pro"
                className="h-9 w-9 shrink-0 rounded-lg bg-white/10 p-0.5"
              />
              <div className="min-w-0">
                <h1 className="truncate font-display text-sm font-extrabold tracking-tight text-white sm:text-base">
                  FOTO DOKUMENTASI PRO
                </h1>
                <p className="hidden truncate text-[11px] text-blue-100/85 sm:block">
                  Dokumentasi Foto Praktis dan Profesional
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={handleNewDocument}
                className="flex min-h-[40px] items-center gap-1.5 rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-white/20 whitespace-nowrap shrink-0"
                title="Buat Dokumen Baru"
              >
                <FilePlus2 className="h-4 w-4" />
                <span className="hidden sm:inline">+ Buat Dokumen Baru</span>
              </button>

              <button
                type="button"
                onClick={() => setProjectModalMode('open')}
                className="flex min-h-[40px] items-center gap-1.5 rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-white/20 whitespace-nowrap shrink-0"
                title="Buka Proyek"
              >
                <FolderOpen className="h-4 w-4" />
                <span className="hidden md:inline">Buka Proyek</span>
              </button>

              <button
                type="button"
                onClick={() => setProjectModalMode('save')}
                className="flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#1D4ED8] whitespace-nowrap shrink-0"
                title="Simpan Proyek"
              >
                <Save className="h-4 w-4" />
                <span className="hidden sm:inline">Simpan Proyek</span>
              </button>

              <button
                type="button"
                onClick={() => setShowDriveModal(true)}
                className="flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-white/20 whitespace-nowrap shrink-0"
                title="Hubungkan & Simpan ke Google Drive"
              >
                <Cloud className="h-4 w-4" />
                <span className="hidden sm:inline">Google Drive</span>
              </button>

              <PWAInstallButton />
            </div>
          </div>

          <div className="border-t border-white/10 bg-[#102D4F] px-4 py-1.5 text-[11px] text-blue-100/90 lg:px-6">
            <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-x-4 gap-y-1">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 tabular-nums">
                <span>
                  <strong className="text-white">{photoList.length}</strong> Foto
                </span>
                <span aria-hidden="true" className="text-white/35">
                  ·
                </span>
                <span>
                  <strong className="text-white">{project.pages.length}</strong> Halaman
                </span>
                <span aria-hidden="true" className="text-white/35">
                  ·
                </span>
                <span>
                  {gridLabel} · {paperLabel}
                  {project.settings.bindingGutterMm > 0
                    ? ` · Jilid ${project.settings.bindingGutterMm} mm`
                    : ''}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-blue-100/80">
                <span className="font-medium text-white/95">
                  © 2026 Ahmad Heru Wahyu Wibowo | All Rights Reserved.
                </span>
                <span aria-hidden="true" className="hidden text-white/35 sm:inline">
                  ·
                </span>
                <span className="hidden sm:inline">
                  {saveStatus === 'saving'
                    ? 'Menyimpan ke perangkat...'
                    : saveStatus === 'saved'
                    ? 'Tersimpan otomatis di perangkat'
                    : 'Perubahan belum tersimpan'}
                </span>
              </div>
            </div>
          </div>
        </header>

        {storageWarning && (
          <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs font-medium text-amber-800">
            <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-2">
              <span>{storageWarning}</span>
              <button
                type="button"
                onClick={() => setStorageWarning(null)}
                className="text-amber-700 hover:text-amber-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* DESKTOP 3-AREA WORKSPACE */}
        <main className="hidden flex-1 overflow-hidden lg:grid lg:grid-cols-[340px_1fr_340px] xl:grid-cols-[360px_1fr_360px]">
          <aside className="flex h-full flex-col overflow-hidden border-r border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-4 py-3">
              <h2 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#163A63]">
                <Settings2 className="h-4 w-4" />
                <span>Pengaturan Dokumen</span>
              </h2>
            </div>
            <div className="flex-1 overflow-y-auto p-4">
              <DocumentSettings
                settings={project.settings}
                activePage={currentPage}
                activePageIndex={safePageIndex}
                totalPages={project.pages.length}
                onChange={updateSettings}
                onChangeGridPreset={(preset) => handleUpdatePageConfig(safePageIndex, { gridPreset: preset })}
                onChangeCustomGrid={(cols, rows) =>
                  handleUpdatePageConfig(safePageIndex, {
                    gridPreset: 'custom',
                    customCols: cols,
                    customRows: rows,
                  })
                }
                onChangePhotoSize={(sizePatch) => handleUpdatePageConfig(safePageIndex, sizePatch)}
                onChangeOrientation={(orient) => handleUpdatePageConfig(safePageIndex, { orientation: orient })}
                onChangePhotoFitMode={(mode) => handleUpdatePageConfig(safePageIndex, { photoFitMode: mode })}
                onApplyLayoutToAllPages={handleApplyLayoutToAllPages}
              />
            </div>
            <div className="border-t border-slate-200 bg-slate-50 px-4 py-2 text-[11px] font-medium text-[#163A63]">
              © 2026 Ahmad Heru Wahyu Wibowo | All Rights Reserved.
            </div>
          </aside>

          <section className="flex h-full flex-col overflow-hidden bg-[#E5E7EB]">
            <div className="flex-1 overflow-hidden">
              <DocumentPreview
                settings={project.settings}
                pages={project.pages}
                photos={project.photos}
                currentPageIndex={safePageIndex}
                onSelectPage={setCurrentPageIndex}
                onAddSheet={() => handleAddSheet()}
                onSelectPhoto={(id) => setEditingPhotoId(id)}
                onGoToUpload={(pageIdx) => {
                  if (typeof pageIdx === 'number') setCurrentPageIndex(pageIdx);
                  setDesktopRightTab('upload');
                  setMobileTab('upload');
                }}
              />
            </div>
            <ExportPanel
              compact
              settings={project.settings}
              photoCount={photoList.length}
              pageCount={project.pages.length}
              currentPageIndex={safePageIndex}
              pageRangeMode={pageRangeMode}
              customPageRange={customPageRange}
              resolvedPageRange={resolvedPageRange}
              exportingType={exportingType}
              exportProgress={exportProgress}
              onChangeFileName={(fileName) => updateSettings({ fileName })}
              onChangePageRangeMode={setPageRangeMode}
              onChangeCustomPageRange={setCustomPageRange}
              onDownloadDOCX={() => void handleDownloadDOCX()}
              onDownloadPDF={() => void handleDownloadPDF()}
              onSharePDF={() => void handleSharePDF()}
              onPrint={handlePrint}
              onOpenDrive={() => setShowDriveModal(true)}
            />
          </section>

          <aside className="flex h-full flex-col overflow-hidden border-l border-slate-200 bg-[#F9FAFB]">
            <div className="grid grid-cols-3 border-b border-slate-200 bg-white p-1.5 gap-1">
              {([
                { id: 'upload', label: 'Upload', Icon: Upload },
                { id: 'grid', label: 'Atur Foto', Icon: Grid2x2 },
                { id: 'pages', label: 'Halaman', Icon: Layers },
              ] as const).map(({ id, label, Icon }) => {
                const active = desktopRightTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setDesktopRightTab(id)}
                    className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition ${
                      active
                        ? 'bg-[#163A63] text-white shadow-xs'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {desktopRightTab === 'upload' && (
                <PhotoUploader
                  photos={photoList}
                  pages={project.pages}
                  currentPageIndex={safePageIndex}
                  defaultGridPreset={project.settings.gridPreset}
                  defaultCustomCols={project.settings.customCols}
                  defaultCustomRows={project.settings.customRows}
                  compressionQuality={project.settings.compressionQuality}
                  onChangeCompressionQuality={(compressionQuality) =>
                    updateSettings({ compressionQuality })
                  }
                  onSelectPage={handleSelectPageForFill}
                  onJumpToFillNewPage={handleJumpToFillNewPage}
                  onPhotosAdded={handlePhotosAdded}
                  onReplacePhoto={handleReplacePhotoObj}
                  onDeletePhoto={handleDeletePhoto}
                  onRequestClearAll={handleClearAllPhotos}
                  onSelectPhotoForEdit={(id) => setEditingPhotoId(id)}
                  onGoToGrid={() => setDesktopRightTab('grid')}
                  onNotify={(type, msg) => notify(type, msg)}
                />
              )}

              {desktopRightTab === 'grid' && (
                <PhotoGrid
                  pages={project.pages}
                  currentPageIndex={safePageIndex}
                  photos={project.photos}
                  gridPreset={project.settings.gridPreset}
                  customCols={project.settings.customCols}
                  customRows={project.settings.customRows}
                  layoutMode={project.settings.layoutMode}
                  onChangeLayoutMode={handleChangeLayoutMode}
                  onSelectPage={setCurrentPageIndex}
                  onJumpToFillOtherPage={handleJumpToFillOtherPageFromGrid}
                  onGoToUpload={() => setDesktopRightTab('upload')}
                  onSwapOrMoveSlot={handleSwapOrMoveSlot}
                  onMovePhotoToPage={handleMovePhotoToPage}
                  onEditPhoto={(id) => setEditingPhotoId(id)}
                  onDeletePhoto={handleDeletePhoto}
                  onAutoRepack={handleAutoRepack}
                />
              )}

              {desktopRightTab === 'pages' && (
                <PageManager
                  pages={project.pages}
                  currentPageIndex={safePageIndex}
                  photos={project.photos}
                  defaultGridPreset={project.settings.gridPreset}
                  defaultCustomCols={project.settings.customCols}
                  defaultCustomRows={project.settings.customRows}
                  defaultOrientation={project.settings.orientation}
                  defaultPhotoFitMode={project.settings.photoFitMode}
                  titleMode={project.settings.titleMode}
                  onSelectPage={setCurrentPageIndex}
                  onJumpToFillPage={handleSelectPageForFill}
                  onAddSheet={() => handleAddSheet()}
                  onAddUntitledSheet={() => handleAddSheet({ hideTitle: true })}
                  onAddPageWithPreset={(preset) => handleAddSheet({ preset })}
                  onDuplicatePage={handleDuplicatePage}
                  onDeletePage={handleDeletePage}
                  onMovePage={handleMovePage}
                  onUpdatePageTitle={handleUpdatePageTitle}
                  onUpdatePageConfig={handleUpdatePageConfig}
                />
              )}
            </div>
          </aside>
        </main>

        {/* MOBILE SINGLE-COLUMN WORKSPACE */}
        <main className="flex-1 pb-24 lg:hidden">
          {mobileTab === 'upload' && (
            <div className="mx-auto max-w-2xl p-4">
              <PhotoUploader
                photos={photoList}
                pages={project.pages}
                currentPageIndex={safePageIndex}
                defaultGridPreset={project.settings.gridPreset}
                defaultCustomCols={project.settings.customCols}
                defaultCustomRows={project.settings.customRows}
                compressionQuality={project.settings.compressionQuality}
                onChangeCompressionQuality={(compressionQuality) =>
                  updateSettings({ compressionQuality })
                }
                onSelectPage={handleSelectPageForFill}
                onJumpToFillNewPage={handleJumpToFillNewPage}
                onPhotosAdded={handlePhotosAdded}
                onReplacePhoto={handleReplacePhotoObj}
                onDeletePhoto={handleDeletePhoto}
                onRequestClearAll={handleClearAllPhotos}
                onSelectPhotoForEdit={(id) => setEditingPhotoId(id)}
                onGoToGrid={() => setMobileTab('grid')}
                onGoToPreview={() => setMobileTab('preview')}
                onNotify={(type, msg) => notify(type, msg)}
              />
            </div>
          )}

          {mobileTab === 'grid' && (
            <div className="mx-auto max-w-2xl p-4">
              <PhotoGrid
                pages={project.pages}
                currentPageIndex={safePageIndex}
                photos={project.photos}
                gridPreset={project.settings.gridPreset}
                customCols={project.settings.customCols}
                customRows={project.settings.customRows}
                layoutMode={project.settings.layoutMode}
                onChangeLayoutMode={handleChangeLayoutMode}
                onSelectPage={setCurrentPageIndex}
                onJumpToFillOtherPage={handleJumpToFillOtherPageFromGrid}
                onGoToUpload={() => setMobileTab('upload')}
                onSwapOrMoveSlot={handleSwapOrMoveSlot}
                onMovePhotoToPage={handleMovePhotoToPage}
                onEditPhoto={(id) => setEditingPhotoId(id)}
                onDeletePhoto={handleDeletePhoto}
                onAutoRepack={handleAutoRepack}
              />
            </div>
          )}

          {mobileTab === 'pages' && (
            <div className="mx-auto max-w-2xl space-y-4 p-4">
              <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-200/80 p-1">
                <button
                  type="button"
                  onClick={() => setMobilePagesSubTab('pages')}
                  className={`min-h-[42px] rounded-lg text-xs font-bold transition ${
                    mobilePagesSubTab === 'pages'
                      ? 'bg-white text-[#163A63] shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  Kelola Halaman ({project.pages.length})
                </button>
                <button
                  type="button"
                  onClick={() => setMobilePagesSubTab('settings')}
                  className={`min-h-[42px] rounded-lg text-xs font-bold transition ${
                    mobilePagesSubTab === 'settings'
                      ? 'bg-white text-[#163A63] shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  Judul, Kertas & Jilid
                </button>
              </div>

              {mobilePagesSubTab === 'pages' ? (
                <PageManager
                  pages={project.pages}
                  currentPageIndex={safePageIndex}
                  photos={project.photos}
                  defaultGridPreset={project.settings.gridPreset}
                  defaultCustomCols={project.settings.customCols}
                  defaultCustomRows={project.settings.customRows}
                  defaultOrientation={project.settings.orientation}
                  defaultPhotoFitMode={project.settings.photoFitMode}
                  titleMode={project.settings.titleMode}
                  onSelectPage={setCurrentPageIndex}
                  onJumpToFillPage={handleSelectPageForFill}
                  onAddSheet={() => handleAddSheet()}
                  onAddUntitledSheet={() => handleAddSheet({ hideTitle: true })}
                  onAddPageWithPreset={(preset) => handleAddSheet({ preset })}
                  onDuplicatePage={handleDuplicatePage}
                  onDeletePage={handleDeletePage}
                  onMovePage={handleMovePage}
                  onUpdatePageTitle={handleUpdatePageTitle}
                  onUpdatePageConfig={handleUpdatePageConfig}
                />
              ) : (
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <DocumentSettings
                    settings={project.settings}
                    activePage={currentPage}
                    activePageIndex={safePageIndex}
                    totalPages={project.pages.length}
                    onChange={updateSettings}
                    onChangeGridPreset={(preset) => handleUpdatePageConfig(safePageIndex, { gridPreset: preset })}
                    onChangeCustomGrid={(cols, rows) =>
                      handleUpdatePageConfig(safePageIndex, {
                        gridPreset: 'custom',
                        customCols: cols,
                        customRows: rows,
                      })
                    }
                    onChangePhotoSize={(sizePatch) => handleUpdatePageConfig(safePageIndex, sizePatch)}
                    onChangeOrientation={(orient) => handleUpdatePageConfig(safePageIndex, { orientation: orient })}
                    onChangePhotoFitMode={(mode) => handleUpdatePageConfig(safePageIndex, { photoFitMode: mode })}
                    onApplyLayoutToAllPages={handleApplyLayoutToAllPages}
                  />
                </div>
              )}
            </div>
          )}

          {mobileTab === 'preview' && (
            <div className="h-[calc(100vh-186px)] min-h-[420px]">
              <DocumentPreview
                settings={project.settings}
                pages={project.pages}
                photos={project.photos}
                currentPageIndex={safePageIndex}
                onSelectPage={setCurrentPageIndex}
                onAddSheet={() => handleAddSheet()}
                onSelectPhoto={(id) => setEditingPhotoId(id)}
                onGoToUpload={(pageIdx) => {
                  if (typeof pageIdx === 'number') setCurrentPageIndex(pageIdx);
                  setMobileTab('upload');
                }}
              />
            </div>
          )}

          {mobileTab === 'download' && (
            <div className="mx-auto max-w-2xl space-y-4 p-4">
              <ExportPanel
                settings={project.settings}
                photoCount={photoList.length}
                pageCount={project.pages.length}
                currentPageIndex={safePageIndex}
                pageRangeMode={pageRangeMode}
                customPageRange={customPageRange}
                resolvedPageRange={resolvedPageRange}
                layoutSummary={`${paperLabel} · ${gridLabel}`}
                exportingType={exportingType}
                exportProgress={exportProgress}
                onChangeFileName={(fileName) => updateSettings({ fileName })}
                onChangePageRangeMode={setPageRangeMode}
                onChangeCustomPageRange={setCustomPageRange}
                onDownloadDOCX={() => void handleDownloadDOCX()}
                onDownloadPDF={() => void handleDownloadPDF()}
                onSharePDF={() => void handleSharePDF()}
                onPrint={handlePrint}
                onGoToUpload={() => setMobileTab('upload')}
                onOpenDrive={() => setShowDriveModal(true)}
              />

              <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5">
                <h4 className="text-xs font-bold text-[#163A63]">Manajemen Proyek</h4>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setProjectModalMode('save')}
                    className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg bg-[#163A63] px-3 text-xs font-semibold text-white"
                  >
                    <Save className="h-4 w-4" />
                    Simpan / Ekspor
                  </button>
                  <button
                    type="button"
                    onClick={() => setProjectModalMode('open')}
                    className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700"
                  >
                    <FolderOpen className="h-4 w-4" />
                    Buka / Impor
                  </button>
                </div>
              </div>

              <p className="pt-1 text-center text-[11px] font-medium text-slate-600">
                © 2026 Ahmad Heru Wahyu Wibowo | All Rights Reserved.
              </p>
            </div>
          )}
        </main>

        <nav
          aria-label="Navigasi Utama HP"
          className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(0.65rem,env(safe-area-inset-bottom))] pt-2 lg:hidden"
        >
          <div className="pointer-events-auto mx-auto grid h-16 max-w-md grid-cols-5 items-center rounded-2xl border border-white/60 bg-white/45 px-1 shadow-[0_8px_32px_rgba(15,23,42,0.14)] backdrop-blur-xl backdrop-saturate-150">
            {([
              { id: 'upload', label: 'Upload', Icon: Images },
              { id: 'grid', label: 'Atur Foto', Icon: Grid2x2 },
              { id: 'pages', label: 'Halaman', Icon: Layers },
              { id: 'preview', label: 'Preview', Icon: Eye },
              { id: 'download', label: 'Download', Icon: Download },
            ] as const).map(({ id, label, Icon }) => {
              const active = mobileTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setMobileTab(id)}
                  className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl transition ${
                    active ? 'text-[#163A63]' : 'text-slate-700/80 hover:text-slate-950'
                  }`}
                >
                  <span
                    className={`flex h-7 w-12 items-center justify-center rounded-full transition ${
                      active ? 'bg-[#2563EB]/20 text-[#163A63]' : 'bg-transparent'
                    }`}
                  >
                    <Icon className={`h-[19px] w-[19px] ${active ? 'stroke-[2.3]' : 'stroke-[1.9]'}`} />
                  </span>
                  <span className={`text-[10px] tracking-tight ${active ? 'font-bold' : 'font-medium'}`}>
                    {label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>

        {editingPhoto && (
          <PhotoEditor
            photo={editingPhoto}
            globalFitMode={currentLayout.photoFitMode}
            cellAspectRatio={currentLayout.cellWidthMm / currentLayout.cellHeightMm}
            onUpdate={handleUpdatePhoto}
            onReplace={(id, file) => void handleReplacePhotoFromFile(id, file)}
            onDelete={handleDeletePhoto}
            onClose={() => setEditingPhotoId(null)}
          />
        )}

        {projectModalMode && (
          <ProjectModal
            mode={projectModalMode}
            currentProject={project}
            onLoadProject={(loaded) => {
              setProject(loaded);
              setCurrentPageIndex(0);
            }}
            onProjectSaved={() => setSaveStatus('saved')}
            onOpenDrive={() => setShowDriveModal(true)}
            onNotify={(type, msg) => notify(type, msg)}
            onClose={() => setProjectModalMode(null)}
          />
        )}

        {showDriveModal && (
          <GoogleDriveModal
            currentProject={project}
            photoCount={photoList.length}
            onLoadProject={(loaded) => {
              setProject(loaded);
              setCurrentPageIndex(0);
            }}
            onProjectSaved={() => setSaveStatus('saved')}
            onNotify={(type, msg) => notify(type, msg)}
            onClose={() => setShowDriveModal(false)}
          />
        )}

        {confirmDialog && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
            <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl">
              <h3 className="text-base font-bold text-[#163A63]">{confirmDialog.title}</h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">{confirmDialog.message}</p>
              <div className="mt-5 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDialog(null)}
                  className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={confirmDialog.onConfirm}
                  className="min-h-[42px] rounded-xl bg-red-600 px-4 text-xs font-semibold text-white hover:bg-red-700"
                >
                  {confirmDialog.confirmLabel}
                </button>
              </div>
            </div>
          </div>
        )}

        {showF4PrintModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
            <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-[#163A63]">Cetak Ukuran Folio / F4</h3>
                <button
                  type="button"
                  onClick={() => setShowF4PrintModal(false)}
                  className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">
                Sebagian browser tidak menyediakan opsi kertas Folio/F4 (210 × 330 mm) di dialog cetak langsung. Untuk hasil paling presisi tanpa terpotong, Anda dapat mencetak lewat file PDF berdimensi 210 × 330 mm atau lanjutkan cetak browser.
              </p>
              <div className="mt-4 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowF4PrintModal(false);
                    void handleDownloadPDF();
                  }}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#16A34A] px-4 text-xs font-bold text-white hover:bg-[#15803D]"
                >
                  <Download className="h-4 w-4" />
                  Unduh PDF F4 (210 × 330 mm) untuk Dicetak
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowF4PrintModal(false);
                    setTimeout(() => window.print(), 100);
                  }}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-xs font-bold text-[#163A63] hover:bg-slate-50"
                >
                  <Printer className="h-4 w-4" />
                  Lanjut Cetak Langsung Browser
                </button>
              </div>
            </div>
          </div>
        )}

        {toast && (
          <div className="fixed right-4 top-24 z-50 max-w-sm">
            <div
              className={`flex items-start gap-2.5 rounded-xl border p-3.5 shadow-xl ${
                toast.type === 'error'
                  ? 'border-red-200 bg-red-50 text-red-900'
                  : toast.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-blue-200 bg-blue-50 text-[#163A63]'
              }`}
            >
              {toast.type === 'error' ? (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              ) : (
                <CheckCircle2
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    toast.type === 'success' ? 'text-[#16A34A]' : 'text-[#2563EB]'
                  }`}
                />
              )}
              <div className="min-w-0 flex-1 text-xs font-medium leading-relaxed">
                <p>{toast.message}</p>
                {toast.retryAction && (
                  <button
                    type="button"
                    onClick={() => {
                      const fn = toast.retryAction;
                      setToast(null);
                      fn?.();
                    }}
                    className="mt-2 inline-flex items-center gap-1 rounded-md bg-white px-2.5 py-1 text-[11px] font-bold text-red-700 shadow-xs ring-1 ring-red-200 hover:bg-red-100"
                  >
                    <RotateCw className="h-3 w-3" />
                    Coba Lagi
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="shrink-0 text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        <OfflineIndicator />
      </div>

      <PrintPagesRoot
        settings={project.settings}
        pages={project.pages}
        photos={project.photos}
        printPageIndices={resolvedPageRange.indices}
      />
    </>
  );
}
