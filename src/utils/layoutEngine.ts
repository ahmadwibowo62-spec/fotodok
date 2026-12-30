import {
  clampGridDimension,
  clampPhotoDimensionMm,
  DocumentSettings,
  getGridDimensions,
  getResolvedPhotoSizeMm,
  GridPreset,
  MarginsMm,
  Orientation,
  PageData,
  PAPER_DIMENSIONS_MM,
  PhotoFitMode,
  PhotoSizeOrientation,
  PhotoSizePreset,
  TitleFrameStyle,
} from '../types/document';

export const MM_TO_PX = 96 / 25.4; // 3.779527559
export const PT_TO_MM = 25.4 / 72; // 0.352777778
export const MM_TO_TWIP = 1440 / 25.4; // 56.692913386
export const MM_TO_EMU = 36000; // 1 mm = 36000 EMU

export function mixHexWithWhite(hex: string, whiteRatio = 0.72): string {
  const clean = (hex || '').replace('#', '').trim();
  if (clean.length !== 6) return '#CBD5E1';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return '#CBD5E1';
  const ratio = Math.min(1, Math.max(0, whiteRatio));
  const mr = Math.round(r * (1 - ratio) + 255 * ratio);
  const mg = Math.round(g * (1 - ratio) + 255 * ratio);
  const mb = Math.round(b * (1 - ratio) + 255 * ratio);
  return `#${mr.toString(16).padStart(2, '0')}${mg.toString(16).padStart(2, '0')}${mb.toString(16).padStart(2, '0')}`.toUpperCase();
}

export interface ComputedPageLayout {
  pageWidthMm: number;
  pageHeightMm: number;
  orientation: Orientation;
  gridPreset: GridPreset;
  customCols: number;
  customRows: number;
  photoSizePreset: PhotoSizePreset;
  photoSizeOrientation: PhotoSizeOrientation;
  photoSizeLabel: string;
  isFixedPhotoSize: boolean;
  photoFitMode: PhotoFitMode;
  margins: MarginsMm;
  bindingGutterMm: number;
  effectiveLeftMm: number;
  contentWidthMm: number;
  contentHeightMm: number;
  resolvedTitle: string;
  hasTitle: boolean;
  titleFrameStyle: TitleFrameStyle;
  titleBgColor: string;
  titleBorderColor: string;
  hasTitleBox: boolean;
  titlePaddingXmm: number;
  titlePaddingYmm: number;
  titleLines: string[];
  titleLineHeightMm: number;
  titleHeightMm: number;
  titleSpacingMm: number;
  footerHeightMm: number;
  cols: number;
  rows: number;
  slotsPerPage: number;
  gridWidthMm: number;
  gridHeightMm: number;
  gridOffsetXmm: number;
  gridOffsetYmm: number;
  availGridWidthMm: number;
  availGridHeightMm: number;
  gridOverflowsWidth: boolean;
  gridOverflowsHeight: boolean;
  maxFitCols: number;
  maxFitRows: number;
  gapMm: number;
  cellWidthMm: number;
  cellHeightMm: number;
}

export interface MarginValidationResult {
  valid: boolean;
  error?: string;
}

export function resolvePageConfig(settings: DocumentSettings, page?: PageData) {
  const gridPreset: GridPreset = page?.gridPreset || settings.gridPreset || 'grid16';
  const customCols = clampGridDimension(page?.customCols ?? settings.customCols, 4);
  const customRows = clampGridDimension(page?.customRows ?? settings.customRows, 4);
  const { cols, rows, slotsPerPage } = getGridDimensions(gridPreset, customCols, customRows);
  const orientation: Orientation = page?.orientation || settings.orientation || 'portrait';
  const photoFitMode: PhotoFitMode = page?.photoFitMode || settings.photoFitMode || 'cover';
  const photoSizePreset: PhotoSizePreset = page?.photoSizePreset ?? settings.photoSizePreset ?? 'auto';
  const photoSizeOrientation: PhotoSizeOrientation =
    page?.photoSizeOrientation ?? settings.photoSizeOrientation ?? 'portrait';
  const customPhotoWidthMm = clampPhotoDimensionMm(
    page?.customPhotoWidthMm ?? settings.customPhotoWidthMm,
    89
  );
  const customPhotoHeightMm = clampPhotoDimensionMm(
    page?.customPhotoHeightMm ?? settings.customPhotoHeightMm,
    127
  );

  return {
    gridPreset,
    customCols,
    customRows,
    cols,
    rows,
    slotsPerPage,
    orientation,
    photoFitMode,
    photoSizePreset,
    photoSizeOrientation,
    customPhotoWidthMm,
    customPhotoHeightMm,
  };
}

export function getEffectivePaperDimensions(
  settings: DocumentSettings,
  page?: PageData
): { widthMm: number; heightMm: number } {
  const base = PAPER_DIMENSIONS_MM[settings.paperSize];
  const orient = page?.orientation || settings.orientation;
  if (orient === 'landscape') {
    return { widthMm: base.height, heightMm: base.width };
  }
  return { widthMm: base.width, heightMm: base.height };
}

export function validateMargins(settings: DocumentSettings, page?: PageData): MarginValidationResult {
  const { margins } = settings;
  const binding = Math.max(0, settings.bindingGutterMm || 0);
  const { widthMm, heightMm } = getEffectivePaperDimensions(settings, page);

  if (
    Number.isNaN(margins.top) ||
    Number.isNaN(margins.bottom) ||
    Number.isNaN(margins.left) ||
    Number.isNaN(margins.right) ||
    Number.isNaN(binding)
  ) {
    return { valid: false, error: 'Nilai margin harus berupa angka yang valid.' };
  }

  if (margins.top < 0 || margins.bottom < 0 || margins.left < 0 || margins.right < 0 || binding < 0) {
    return { valid: false, error: 'Margin tidak boleh kurang dari 0 mm.' };
  }

  const totalLeft = margins.left + binding;
  if (totalLeft + margins.right > widthMm - 60) {
    return {
      valid: false,
      error: `Total margin kiri (${totalLeft.toFixed(0)} mm termasuk jilid) + kanan (${margins.right.toFixed(0)} mm) terlalu besar untuk lebar kertas ${widthMm} mm.`,
    };
  }

  if (margins.top + margins.bottom > heightMm - 80) {
    return {
      valid: false,
      error: `Margin atas + bawah (${(margins.top + margins.bottom).toFixed(1)} mm) terlalu besar untuk tinggi kertas ${heightMm} mm.`,
    };
  }

  return { valid: true };
}

let measureCanvas: HTMLCanvasElement | null = null;

function wrapTextLines(
  text: string,
  maxWidthMm: number,
  fontFamily: string,
  fontSizePt: number,
  bold: boolean,
  italic: boolean
): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];

  const maxWidthPx = maxWidthMm * MM_TO_PX;
  const fontSizePx = fontSizePt * (96 / 72);

  if (typeof document === 'undefined') {
    const avgCharWidth = fontSizePx * 0.55;
    const charsPerLine = Math.max(8, Math.floor(maxWidthPx / avgCharWidth));
    const words = trimmed.split(/\s+/);
    const lines: string[] = [];
    let current = '';
    for (const w of words) {
      if (!current) {
        current = w;
      } else if ((current + ' ' + w).length <= charsPerLine) {
        current += ' ' + w;
      } else {
        lines.push(current);
        current = w;
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  if (!measureCanvas) {
    measureCanvas = document.createElement('canvas');
  }
  const ctx = measureCanvas.getContext('2d');
  if (!ctx) return [trimmed];

  ctx.font = `${italic ? 'italic ' : ''}${bold ? '700 ' : '400 '}${fontSizePx}px "${fontFamily}", Arial, sans-serif`;

  const paragraphs = trimmed.split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/);
    if (words.length === 0 || (words.length === 1 && words[0] === '')) {
      continue;
    }
    let currentLine = '';
    for (const word of words) {
      const testLine = currentLine ? `${currentLine} ${word}` : word;
      if (ctx.measureText(testLine).width <= maxWidthPx - 2) {
        currentLine = testLine;
      } else {
        if (currentLine) {
          lines.push(currentLine);
          currentLine = word;
        } else {
          let partial = '';
          for (const ch of word) {
            if (ctx.measureText(partial + ch).width <= maxWidthPx - 2) {
              partial += ch;
            } else {
              if (partial) lines.push(partial);
              partial = ch;
            }
          }
          currentLine = partial;
        }
      }
    }
    if (currentLine) lines.push(currentLine);
  }

  return lines;
}

export function resolvePageTitle(settings: DocumentSettings, page: PageData, pageIndex: number): string {
  if (page?.hideTitle) {
    return '';
  }
  switch (settings.titleMode) {
    case 'none':
      return '';
    case 'first':
      return pageIndex === 0 ? settings.titleText.trim() : '';
    case 'per-page':
      return (page.customTitle || '').trim();
    case 'all':
    default:
      return settings.titleText.trim();
  }
}

export function computePageLayout(
  settings: DocumentSettings,
  page: PageData,
  pageIndex: number
): ComputedPageLayout {
  const {
    gridPreset,
    customCols,
    customRows,
    cols,
    rows,
    slotsPerPage,
    orientation,
    photoFitMode,
    photoSizePreset,
    photoSizeOrientation,
    customPhotoWidthMm,
    customPhotoHeightMm,
  } = resolvePageConfig(settings, page);
  const { widthMm: pageWidthMm, heightMm: pageHeightMm } = getEffectivePaperDimensions(settings, page);
  const margins = settings.margins;
  const bindingGutterMm = Math.max(0, settings.bindingGutterMm || 0);
  const effectiveLeftMm = margins.left + bindingGutterMm;

  const contentWidthMm = Math.max(40, pageWidthMm - effectiveLeftMm - margins.right);
  const contentHeightMm = Math.max(60, pageHeightMm - margins.top - margins.bottom);

  const resolvedTitle = resolvePageTitle(settings, page, pageIndex);
  const hasTitle = resolvedTitle.length > 0;
  const titleFrameStyle: TitleFrameStyle = settings.titleFrameStyle || 'none';
  const titleBgColor = (settings.titleBgColor || '').trim();
  const titleBorderColor = (settings.titleBorderColor || '#2563EB').trim();
  const hasTitleBox = hasTitle && (titleFrameStyle !== 'none' || Boolean(titleBgColor));
  const isUnboxedUnderline = titleFrameStyle === 'underline' && !titleBgColor;
  const titlePaddingXmm = hasTitleBox ? (isUnboxedUnderline ? 1 : 6.5) : 0;
  const titlePaddingYmm = hasTitleBox
    ? isUnboxedUnderline
      ? 2.2
      : titleFrameStyle === 'double'
      ? 4.8
      : 4.2
    : 0;

  const titleLines = hasTitle
    ? wrapTextLines(
        resolvedTitle,
        Math.max(30, contentWidthMm - titlePaddingXmm * 2),
        settings.titleFont,
        settings.titleFontSizePt,
        settings.titleBold,
        settings.titleItalic
      )
    : [];

  const titleLineHeightMm = settings.titleFontSizePt * PT_TO_MM * 1.32;
  const titleHeightMm = hasTitle ? titleLines.length * titleLineHeightMm + titlePaddingYmm * 2 : 0;
  const titleSpacingMm = hasTitle ? Math.max(0, settings.titleSpacingMm) : 0;
  const footerHeightMm = settings.showPageNumbers ? 7 : 0;

  const gapMm = Math.max(0, Math.min(12, settings.gapMm));
  const availGridWidthMm = contentWidthMm;
  const availGridHeightMm = Math.max(40, contentHeightMm - titleHeightMm - titleSpacingMm - footerHeightMm);

  const fixedSize = getResolvedPhotoSizeMm(
    photoSizePreset,
    photoSizeOrientation,
    customPhotoWidthMm,
    customPhotoHeightMm
  );

  let gridWidthMm = availGridWidthMm;
  let gridHeightMm = availGridHeightMm;
  let cellWidthMm = (gridWidthMm - gapMm * (cols - 1)) / cols;
  let cellHeightMm = (gridHeightMm - gapMm * (rows - 1)) / rows;
  let gridOffsetXmm = 0;
  let gridOffsetYmm = 0;
  let gridOverflowsWidth = false;
  let gridOverflowsHeight = false;
  let maxFitCols = cols;
  let maxFitRows = rows;
  let photoSizeLabel = 'Otomatis';
  let isFixedPhotoSize = false;

  if (fixedSize) {
    isFixedPhotoSize = true;
    photoSizeLabel = fixedSize.label;
    cellWidthMm = fixedSize.widthMm;
    cellHeightMm = fixedSize.heightMm;
    gridWidthMm = cols * cellWidthMm + gapMm * Math.max(0, cols - 1);
    gridHeightMm = rows * cellHeightMm + gapMm * Math.max(0, rows - 1);
    gridOffsetXmm = Math.max(0, (availGridWidthMm - gridWidthMm) / 2);
    gridOffsetYmm = Math.max(0, (availGridHeightMm - gridHeightMm) / 2);
    gridOverflowsWidth = gridWidthMm > availGridWidthMm + 0.25;
    gridOverflowsHeight = gridHeightMm > availGridHeightMm + 0.25;
    maxFitCols = Math.max(1, Math.min(10, Math.floor((availGridWidthMm + gapMm) / (cellWidthMm + gapMm))));
    maxFitRows = Math.max(1, Math.min(10, Math.floor((availGridHeightMm + gapMm) / (cellHeightMm + gapMm))));
  } else if (gridPreset === 'grid3' && cols === 1 && rows === 3) {
    // Auto 3 Foto (1×3) Rapi Pas: clamp frame aspect to ~3:2 so photos never stretch into flat panoramic strips
    const maxBalancedWidthMm = cellHeightMm * 1.52;
    if (cellWidthMm > maxBalancedWidthMm) {
      cellWidthMm = Math.round(maxBalancedWidthMm * 10) / 10;
      gridWidthMm = cellWidthMm;
      gridOffsetXmm = Math.max(0, (availGridWidthMm - gridWidthMm) / 2);
    }
    photoSizeLabel = 'Auto Rapi Pas';
  }

  return {
    pageWidthMm,
    pageHeightMm,
    orientation,
    gridPreset,
    customCols,
    customRows,
    photoSizePreset,
    photoSizeOrientation,
    photoSizeLabel,
    isFixedPhotoSize,
    photoFitMode,
    margins,
    bindingGutterMm,
    effectiveLeftMm,
    contentWidthMm,
    contentHeightMm,
    resolvedTitle,
    hasTitle,
    titleFrameStyle,
    titleBgColor,
    titleBorderColor,
    hasTitleBox,
    titlePaddingXmm,
    titlePaddingYmm,
    titleLines,
    titleLineHeightMm,
    titleHeightMm,
    titleSpacingMm,
    footerHeightMm,
    cols,
    rows,
    slotsPerPage,
    gridWidthMm,
    gridHeightMm,
    gridOffsetXmm,
    gridOffsetYmm,
    availGridWidthMm,
    availGridHeightMm,
    gridOverflowsWidth,
    gridOverflowsHeight,
    maxFitCols,
    maxFitRows,
    gapMm,
    cellWidthMm,
    cellHeightMm,
  };
}

export function sanitizeFileName(name: string): string {
  const cleaned = name
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+|\.+$/g, '')
    .slice(0, 120)
    .trim();
  return cleaned || 'Dokumentasi Kegiatan';
}

export function getDocumentBaseTitle(settings: DocumentSettings, pages: PageData[]): string {
  if (settings.titleMode === 'per-page') {
    const firstNonEmpty = pages.find((pg) => !pg.hideTitle && pg.customTitle.trim());
    if (firstNonEmpty) return firstNonEmpty.customTitle.trim();
  }
  return settings.titleText.trim();
}

export function isFileNameSyncedWithTitle(fileName: string, title: string): boolean {
  const trimmedFile = fileName.trim();
  if (!trimmedFile) return true;
  if (trimmedFile === 'Dokumentasi_Kegiatan_Pembelajaran') return true;
  const normalizedFile = sanitizeFileName(trimmedFile).replace(/_/g, ' ').toLowerCase();
  const normalizedTitle = sanitizeFileName(title).replace(/_/g, ' ').toLowerCase();
  return normalizedFile === normalizedTitle;
}

export function computeCanvaFrameImgStyle(
  photo: { width: number; height: number; rotation: 0 | 90 | 180 | 270; zoom: number; panX: number; panY: number },
  cellAspectRatio: number,
  effectiveFit: 'auto' | 'fit' | 'cover'
): Record<string, string | number> {
  if (effectiveFit === 'fit') {
    return {
      width: '100%',
      height: '100%',
      objectFit: 'contain',
      transform: `translate(${photo.panX}%, ${photo.panY}%) scale(${photo.zoom}) rotate(${photo.rotation}deg)`,
      transformOrigin: 'center center',
    };
  }

  // Canva-style Full Frame ('cover' or 'auto'): 100% edge-to-edge fill, zero empty gaps
  const isQuarterTurn = photo.rotation === 90 || photo.rotation === 270;
  const rotW = isQuarterTurn ? photo.height : photo.width;
  const rotH = isQuarterTurn ? photo.width : photo.height;
  const imgAspect = rotW / Math.max(1, rotH);
  const safeCellAspect = Math.max(0.1, cellAspectRatio);

  let coverW: number;
  let coverH: number;
  if (imgAspect > safeCellAspect) {
    coverH = 100 * photo.zoom;
    coverW = 100 * (imgAspect / safeCellAspect) * photo.zoom;
  } else {
    coverW = 100 * photo.zoom;
    coverH = 100 * (safeCellAspect / imgAspect) * photo.zoom;
  }

  const slackW = Math.max(0, coverW - 100);
  const slackH = Math.max(0, coverH - 100);
  const leftPct = 50 + (photo.panX / 50) * (slackW / 2);
  const topPct = 50 + (photo.panY / 50) * (slackH / 2);

  const imgWidthPct = isQuarterTurn ? coverH / safeCellAspect : coverW;
  const imgHeightPct = isQuarterTurn ? coverW * safeCellAspect : coverH;

  return {
    position: 'absolute',
    left: `${leftPct}%`,
    top: `${topPct}%`,
    width: `${imgWidthPct}%`,
    height: `${imgHeightPct}%`,
    maxWidth: 'none',
    maxHeight: 'none',
    objectFit: 'fill',
    transform: `translate(-50%, -50%) rotate(${photo.rotation}deg)`,
    transformOrigin: 'center center',
  };
}
