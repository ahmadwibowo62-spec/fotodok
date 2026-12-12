export type PaperSizeId = 'A4' | 'F4';
export type Orientation = 'portrait' | 'landscape';
export type MarginPreset = 'normal' | 'narrow' | 'custom';
export type TitleFontFamily = 'Arial' | 'Times New Roman' | 'Calibri' | 'Georgia' | 'Verdana';
export type TextAlign = 'left' | 'center' | 'right';
export type TitleMode = 'all' | 'first' | 'per-page' | 'none';
export type CompressionQuality = 'hemat' | 'standar' | 'tinggi';
export type PhotoFitMode = 'auto' | 'fit' | 'cover';
export type BorderPreset = 'none' | 'thin' | 'medium';
export type LayoutMode = 'auto' | 'manual';
export type GridPreset = 'grid16' | 'grid8';
export type TitleFrameStyle = 'none' | 'modern' | 'double' | 'top-bottom' | 'accent-left' | 'underline';

export interface MarginsMm {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export interface PhotoItem {
  id: string;
  name: string;
  dataUrl: string;
  thumbnailUrl: string;
  width: number;
  height: number;
  originalSize: number;
  compressedSize: number;
  rotation: 0 | 90 | 180 | 270;
  zoom: number;
  panX: number;
  panY: number;
  fitMode: 'inherit' | PhotoFitMode;
  createdAt: number;
}

export interface PageData {
  id: string;
  customTitle: string;
  hideTitle?: boolean;
  gridPreset?: GridPreset;
  orientation?: Orientation;
  photoFitMode?: PhotoFitMode;
  slots: (string | null)[]; // 16 slots (4x4) or 8 slots (2x4)
}

export interface DocumentSettings {
  paperSize: PaperSizeId;
  orientation: Orientation;
  marginPreset: MarginPreset;
  margins: MarginsMm;
  bindingGutterMm: number; // Extra left margin for binding/jilid

  titleText: string;
  titleFont: TitleFontFamily;
  titleFontSizePt: number;
  titleBold: boolean;
  titleItalic: boolean;
  titleColor: string;
  titleAlign: TextAlign;
  titleSpacingMm: number;
  titleMode: TitleMode;
  titleFrameStyle: TitleFrameStyle;
  titleBgColor: string;
  titleBorderColor: string;

  showPageNumbers: boolean;
  showEmptySlotsOnExport: boolean;

  gridPreset: GridPreset;
  layoutMode: LayoutMode;
  gapMm: number;
  borderPreset: BorderPreset;
  borderEnabled: boolean;
  borderColor: string;
  borderThicknessMm: number;
  photoFitMode: PhotoFitMode;

  compressionQuality: CompressionQuality;
  fileName: string;
}

export interface ProjectDocument {
  id: string;
  version: number;
  updatedAt: number;
  settings: DocumentSettings;
  photos: Record<string, PhotoItem>;
  pages: PageData[];
}

export interface SavedProjectSummary {
  id: string;
  title: string;
  fileName: string;
  photoCount: number;
  pageCount: number;
  paperSize: PaperSizeId;
  updatedAt: number;
}

export const PAPER_DIMENSIONS_MM: Record<PaperSizeId, { width: number; height: number; label: string }> = {
  A4: { width: 210, height: 297, label: 'A4 (210 × 297 mm)' },
  F4: { width: 210, height: 330, label: 'Folio / F4 (210 × 330 mm)' },
};

export const GRID_PRESETS: Record<
  GridPreset,
  { cols: number; rows: number; slotsPerPage: number; label: string; shortLabel: string; description: string }
> = {
  grid16: {
    cols: 4,
    rows: 4,
    slotsPerPage: 16,
    label: '16 Foto (4 × 4)',
    shortLabel: '16 Foto (4×4)',
    description: '4 kolom × 4 baris · Maksimal 16 foto per halaman',
  },
  grid8: {
    cols: 2,
    rows: 4,
    slotsPerPage: 8,
    label: '8 Foto (2 × 4 Landscape)',
    shortLabel: '8 Foto (2×4)',
    description: '2 kolom × 4 baris · 8 foto lebih besar per halaman',
  },
};

export function getGridDimensions(gridPreset: GridPreset = 'grid16') {
  return GRID_PRESETS[gridPreset] || GRID_PRESETS.grid16;
}

export const COMPRESSION_PRESETS: Record<
  CompressionQuality,
  { label: string; quality: number; maxDimension: number; description: string }
> = {
  hemat: {
    label: 'Hemat',
    quality: 0.65,
    maxDimension: 1200,
    description: 'Ukuran file kecil, cepat diekspor',
  },
  standar: {
    label: 'Standar',
    quality: 0.82,
    maxDimension: 1600,
    description: 'Seimbang untuk cetak dan ukuran file',
  },
  tinggi: {
    label: 'Tinggi',
    quality: 0.92,
    maxDimension: 2200,
    description: 'Detail tajam untuk cetak resolusi tinggi',
  },
};

export const DEFAULT_SETTINGS: DocumentSettings = {
  paperSize: 'A4',
  orientation: 'portrait',
  marginPreset: 'normal',
  margins: { top: 15, bottom: 15, left: 15, right: 15 },
  bindingGutterMm: 10,

  titleText: 'DOKUMENTASI KEGIATAN PEMBELAJARAN',
  titleFont: 'Arial',
  titleFontSizePt: 16,
  titleBold: true,
  titleItalic: false,
  titleColor: '#163A63',
  titleAlign: 'center',
  titleSpacingMm: 6,
  titleMode: 'all',
  titleFrameStyle: 'modern',
  titleBgColor: '#EFF6FF',
  titleBorderColor: '#2563EB',

  showPageNumbers: true,
  showEmptySlotsOnExport: false,

  gridPreset: 'grid16',
  layoutMode: 'auto',
  gapMm: 3,
  borderPreset: 'thin',
  borderEnabled: true,
  borderColor: '#9CA3AF',
  borderThicknessMm: 0.3,
  photoFitMode: 'cover',

  compressionQuality: 'standar',
  fileName: 'DOKUMENTASI KEGIATAN PEMBELAJARAN',
};

export function createEmptyPage(
  customTitle = '',
  slotsCount = 16,
  options?: {
    gridPreset?: GridPreset;
    orientation?: Orientation;
    photoFitMode?: PhotoFitMode;
    hideTitle?: boolean;
  }
): PageData {
  const inferredPreset: GridPreset = options?.gridPreset || (slotsCount === 8 ? 'grid8' : 'grid16');
  return {
    id: `page_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    customTitle,
    hideTitle: options?.hideTitle,
    gridPreset: inferredPreset,
    orientation: options?.orientation,
    photoFitMode: options?.photoFitMode,
    slots: Array(slotsCount).fill(null),
  };
}

export function createDefaultProject(): ProjectDocument {
  return {
    id: 'active_project',
    version: 1,
    updatedAt: Date.now(),
    settings: { ...DEFAULT_SETTINGS, margins: { ...DEFAULT_SETTINGS.margins } },
    photos: {},
    pages: [createEmptyPage('', 16, { gridPreset: 'grid16', orientation: 'portrait' })],
  };
}
