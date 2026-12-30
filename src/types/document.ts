export type PaperSizeId = 'A4' | 'F4';
export type Orientation = 'portrait' | 'landscape';
export type MarginPreset = 'normal' | 'narrow' | 'custom';
export type TitleFontFamily = 'Arial' | 'Times New Roman' | 'Calibri' | 'Georgia' | 'Verdana';
export type TextAlign = 'left' | 'center' | 'right';
export type TitleMode = 'all' | 'first' | 'per-page' | 'none';
export type CompressionQuality = 'hemat' | 'standar' | 'tinggi';
export type PhotoFitMode = 'auto' | 'fit' | 'cover';
export type BorderPreset = 'none' | 'thin' | 'medium' | 'full';
export type LayoutMode = 'auto' | 'manual';
export type GridPreset = 'grid16' | 'grid8' | 'grid3' | 'custom';
export type PhotoSizePreset =
  | 'auto'
  | 'pas2x3'
  | 'pas3x4'
  | 'pas4x6'
  | '2R'
  | '3R'
  | '4R'
  | '5R'
  | '6R'
  | '8R'
  | 'custom';
export type PhotoSizeOrientation = 'portrait' | 'landscape';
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
  customCols?: number;
  customRows?: number;
  photoSizePreset?: PhotoSizePreset;
  photoSizeOrientation?: PhotoSizeOrientation;
  customPhotoWidthMm?: number;
  customPhotoHeightMm?: number;
  orientation?: Orientation;
  photoFitMode?: PhotoFitMode;
  slots: (string | null)[]; // Dynamic p × q slots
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
  customCols: number;
  customRows: number;
  photoSizePreset: PhotoSizePreset;
  photoSizeOrientation: PhotoSizeOrientation;
  customPhotoWidthMm: number;
  customPhotoHeightMm: number;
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
  'grid16' | 'grid8' | 'grid3',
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
  grid3: {
    cols: 1,
    rows: 3,
    slotsPerPage: 3,
    label: 'Auto 3 Foto (1 × 3) Rapi Pas',
    shortLabel: '3 Foto (1×3)',
    description: '1 kolom × 3 baris · Proporsi otomatis rapi & simetris di tengah',
  },
};

export const QUICK_CUSTOM_GRIDS: { cols: number; rows: number; label: string }[] = [
  { cols: 1, rows: 2, label: '2 (1×2)' },
  { cols: 1, rows: 3, label: '3 (1×3)' },
  { cols: 2, rows: 2, label: '4 (2×2)' },
  { cols: 2, rows: 3, label: '6 (2×3)' },
  { cols: 3, rows: 2, label: '6 (3×2)' },
  { cols: 2, rows: 4, label: '8 (2×4)' },
  { cols: 3, rows: 3, label: '9 (3×3)' },
  { cols: 3, rows: 4, label: '12 (3×4)' },
  { cols: 4, rows: 4, label: '16 (4×4)' },
  { cols: 4, rows: 5, label: '20 (4×5)' },
];

export const PHOTO_SIZE_PRESETS: Record<
  PhotoSizePreset,
  {
    label: string;
    shortLabel: string;
    category: 'auto' | 'pasfoto' | 'standar' | 'custom';
    widthMm: number;
    heightMm: number;
    description: string;
  }
> = {
  auto: {
    label: 'Otomatis (Penuhi Kertas)',
    shortLabel: 'Otomatis',
    category: 'auto',
    widthMm: 0,
    heightMm: 0,
    description: 'Menyesuaikan penuh dengan ruang kertas dan jumlah foto',
  },
  pas2x3: {
    label: 'Pas Foto 2×3 cm',
    shortLabel: '2×3 cm',
    category: 'pasfoto',
    widthMm: 20,
    heightMm: 30,
    description: '20 × 30 mm',
  },
  pas3x4: {
    label: 'Pas Foto 3×4 cm',
    shortLabel: '3×4 cm',
    category: 'pasfoto',
    widthMm: 30,
    heightMm: 40,
    description: '30 × 40 mm',
  },
  pas4x6: {
    label: 'Pas Foto 4×6 cm',
    shortLabel: '4×6 cm',
    category: 'pasfoto',
    widthMm: 40,
    heightMm: 60,
    description: '40 × 60 mm',
  },
  '2R': {
    label: '2R (6 × 9 cm)',
    shortLabel: '2R',
    category: 'standar',
    widthMm: 60,
    heightMm: 90,
    description: '60 × 90 mm · Ukuran dompet',
  },
  '3R': {
    label: '3R (8,9 × 12,7 cm)',
    shortLabel: '3R',
    category: 'standar',
    widthMm: 89,
    heightMm: 127,
    description: '89 × 127 mm · 3,5 × 5 inci',
  },
  '4R': {
    label: '4R (10,2 × 15,2 cm)',
    shortLabel: '4R',
    category: 'standar',
    widthMm: 102,
    heightMm: 152,
    description: '102 × 152 mm · 4 × 6 inci',
  },
  '5R': {
    label: '5R (12,7 × 17,8 cm)',
    shortLabel: '5R',
    category: 'standar',
    widthMm: 127,
    heightMm: 178,
    description: '127 × 178 mm · 5 × 7 inci',
  },
  '6R': {
    label: '6R (15,2 × 20,3 cm)',
    shortLabel: '6R',
    category: 'standar',
    widthMm: 152,
    heightMm: 203,
    description: '152 × 203 mm · 6 × 8 inci',
  },
  '8R': {
    label: '8R (20,3 × 25,4 cm)',
    shortLabel: '8R',
    category: 'standar',
    widthMm: 203,
    heightMm: 254,
    description: '203 × 254 mm · 8 × 10 inci',
  },
  custom: {
    label: 'Ukuran Sendiri (Custom)',
    shortLabel: 'Custom',
    category: 'custom',
    widthMm: 89,
    heightMm: 127,
    description: 'Atur lebar & tinggi foto bebas (cm / mm)',
  },
};

export function clampGridDimension(val: number | undefined, fallback = 4): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(10, Math.max(1, Math.round(num)));
}

export function clampPhotoDimensionMm(val: number | undefined, fallback = 89): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(350, Math.max(10, Math.round(num * 10) / 10));
}

export function getGridDimensions(
  gridPreset: GridPreset = 'grid16',
  customCols?: number,
  customRows?: number
) {
  if (gridPreset === 'custom') {
    const cols = clampGridDimension(customCols, 4);
    const rows = clampGridDimension(customRows, 4);
    return { cols, rows, slotsPerPage: cols * rows };
  }
  return GRID_PRESETS[gridPreset] || GRID_PRESETS.grid16;
}

export function getGridShortLabel(gridPreset: GridPreset, cols: number, rows: number): string {
  if (gridPreset === 'grid16') return GRID_PRESETS.grid16.shortLabel;
  if (gridPreset === 'grid8') return GRID_PRESETS.grid8.shortLabel;
  if (gridPreset === 'grid3') return GRID_PRESETS.grid3.shortLabel;
  return `${cols * rows} Foto (${cols}×${rows})`;
}

export function getResolvedPhotoSizeMm(
  preset: PhotoSizePreset = 'auto',
  photoOrientation: PhotoSizeOrientation = 'portrait',
  customWidthMm = 89,
  customHeightMm = 127
): { widthMm: number; heightMm: number; label: string } | null {
  if (preset === 'auto') return null;

  let w = 0;
  let h = 0;
  if (preset === 'custom') {
    w = clampPhotoDimensionMm(customWidthMm, 89);
    h = clampPhotoDimensionMm(customHeightMm, 127);
  } else {
    const def = PHOTO_SIZE_PRESETS[preset];
    if (!def) return null;
    w = def.widthMm;
    h = def.heightMm;
    // Allow explicit portrait/landscape flip for standard print sizes
    if (photoOrientation === 'landscape' && w < h) {
      [w, h] = [h, w];
    } else if (photoOrientation === 'portrait' && w > h) {
      [w, h] = [h, w];
    }
  }

  const label =
    preset === 'custom'
      ? `Custom ${(w / 10).toFixed(1).replace(/\.0$/, '')}×${(h / 10).toFixed(1).replace(/\.0$/, '')} cm`
      : `${PHOTO_SIZE_PRESETS[preset].shortLabel} (${(w / 10).toFixed(1).replace(/\.0$/, '')}×${(h / 10).toFixed(1).replace(/\.0$/, '')} cm)`;

  return { widthMm: w, heightMm: h, label };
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
  customCols: 4,
  customRows: 4,
  photoSizePreset: 'auto',
  photoSizeOrientation: 'portrait',
  customPhotoWidthMm: 89,
  customPhotoHeightMm: 127,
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
    customCols?: number;
    customRows?: number;
    photoSizePreset?: PhotoSizePreset;
    photoSizeOrientation?: PhotoSizeOrientation;
    customPhotoWidthMm?: number;
    customPhotoHeightMm?: number;
    orientation?: Orientation;
    photoFitMode?: PhotoFitMode;
    hideTitle?: boolean;
  }
): PageData {
  const inferredPreset: GridPreset =
    options?.gridPreset ||
    (slotsCount === 3 ? 'grid3' : slotsCount === 8 ? 'grid8' : slotsCount === 16 ? 'grid16' : 'custom');
  return {
    id: `page_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    customTitle,
    hideTitle: options?.hideTitle,
    gridPreset: inferredPreset,
    customCols: options?.customCols,
    customRows: options?.customRows,
    photoSizePreset: options?.photoSizePreset,
    photoSizeOrientation: options?.photoSizeOrientation,
    customPhotoWidthMm: options?.customPhotoWidthMm,
    customPhotoHeightMm: options?.customPhotoHeightMm,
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
