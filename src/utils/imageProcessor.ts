import { COMPRESSION_PRESETS, CompressionQuality, PhotoFitMode, PhotoItem } from '../types/document';

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const ALLOWED_EXTENSIONS = /\.(jpe?g|png|webp)$/i;
const MAX_INPUT_FILE_BYTES = 35 * 1024 * 1024; // 35 MB safety limit per image

export interface CompressionResult {
  photo: PhotoItem;
  savedPercent: number;
}

export function isSupportedImageFile(file: File): boolean {
  if (file.type && ALLOWED_MIME_TYPES.has(file.type.toLowerCase())) {
    return true;
  }
  return ALLOWED_EXTENSIONS.test(file.name);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return 0;
  const base64 = dataUrl.slice(commaIdx + 1);
  return Math.floor((base64.length * 3) / 4);
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('File foto rusak atau tidak dapat didekode oleh browser.'));
    img.src = src;
  });
}

async function decodeImageSource(file: File): Promise<{
  width: number;
  height: number;
  drawToCanvas: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return {
        width: bitmap.width,
        height: bitmap.height,
        drawToCanvas: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fallback to HTMLImageElement if createImageBitmap with options fails
    }
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    return {
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      drawToCanvas: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

export async function processAndCompressPhoto(
  file: File,
  presetKey: CompressionQuality
): Promise<CompressionResult> {
  if (!isSupportedImageFile(file)) {
    throw new Error(`Format file "${file.name}" tidak didukung. Gunakan JPG, JPEG, PNG, atau WEBP.`);
  }
  if (file.size === 0) {
    throw new Error(`File "${file.name}" kosong atau rusak.`);
  }
  if (file.size > MAX_INPUT_FILE_BYTES) {
    throw new Error(`Ukuran foto "${file.name}" terlalu besar (${formatBytes(file.size)}). Maksimal 35 MB.`);
  }

  const preset = COMPRESSION_PRESETS[presetKey];
  const decoded = await decodeImageSource(file);

  try {
    const srcW = decoded.width;
    const srcH = decoded.height;
    if (!srcW || !srcH) {
      throw new Error(`Dimensi foto "${file.name}" tidak valid.`);
    }

    // Do not upscale small photos!
    const longestSide = Math.max(srcW, srcH);
    const scale = longestSide > preset.maxDimension ? preset.maxDimension / longestSide : 1;
    const targetW = Math.max(1, Math.round(srcW * scale));
    const targetH = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Perangkat tidak mendukung pemrosesan Canvas.');

    // White background in case of transparent PNG/WEBP
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    decoded.drawToCanvas(ctx, targetW, targetH);

    const compressedDataUrl = canvas.toDataURL('image/jpeg', preset.quality);
    const compressedBytes = estimateDataUrlBytes(compressedDataUrl);

    let finalDataUrl = compressedDataUrl;
    let finalWidth = targetW;
    let finalHeight = targetH;
    let finalBytes = compressedBytes;

    // If original is already JPEG/PNG and smaller than re-encoded (without needing downscale), use original
    if (
      scale === 1 &&
      (file.type === 'image/jpeg' || file.type === 'image/png') &&
      file.size < compressedBytes
    ) {
      finalDataUrl = await readFileAsDataUrl(file);
      finalWidth = srcW;
      finalHeight = srcH;
      finalBytes = file.size;
    }

    // Generate lightweight thumbnail (max 320px) for fast list rendering on mobile
    const thumbScale = Math.min(1, 320 / longestSide);
    const thumbW = Math.max(1, Math.round(srcW * thumbScale));
    const thumbH = Math.max(1, Math.round(srcH * thumbScale));
    const thumbCanvas = document.createElement('canvas');
    thumbCanvas.width = thumbW;
    thumbCanvas.height = thumbH;
    const thumbCtx = thumbCanvas.getContext('2d');
    let thumbnailUrl = finalDataUrl;
    if (thumbCtx) {
      thumbCtx.fillStyle = '#FFFFFF';
      thumbCtx.fillRect(0, 0, thumbW, thumbH);
      thumbCtx.drawImage(canvas, 0, 0, thumbW, thumbH);
      thumbnailUrl = thumbCanvas.toDataURL('image/jpeg', 0.72);
    }

    const savedPercent =
      file.size > 0 ? Math.max(0, Math.round(((file.size - finalBytes) / file.size) * 100)) : 0;

    const photo: PhotoItem = {
      id: `photo_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      name: file.name,
      dataUrl: finalDataUrl,
      thumbnailUrl,
      width: finalWidth,
      height: finalHeight,
      originalSize: file.size,
      compressedSize: finalBytes,
      rotation: 0,
      zoom: 1,
      panX: 0,
      panY: 0,
      fitMode: 'inherit',
      createdAt: Date.now(),
    };

    return { photo, savedPercent };
  } finally {
    decoded.cleanup();
  }
}

export async function renderEditedPhotoForExport(
  photo: PhotoItem,
  cellWidthMm: number,
  cellHeightMm: number,
  globalFitMode: PhotoFitMode,
  border?: { enabled: boolean; color: string; thicknessMm: number }
): Promise<{
  dataUrl: string;
  renderWidthMm: number;
  renderHeightMm: number;
  pixelWidth: number;
  pixelHeight: number;
  contentRectMm: { xMm: number; yMm: number; wMm: number; hMm: number };
}> {
  const effectiveFit = photo.fitMode === 'inherit' ? globalFitMode : photo.fitMode;
  const img = await loadImageElement(photo.dataUrl);

  const isQuarterTurn = photo.rotation === 90 || photo.rotation === 270;
  const rotatedW = isQuarterTurn ? img.naturalHeight : img.naturalWidth;
  const rotatedH = isQuarterTurn ? img.naturalWidth : img.naturalHeight;

  const cellAspect = cellWidthMm / cellHeightMm;
  const imgAspect = rotatedW / rotatedH;

  // Target ~240 DPI for crisp print quality and uniform cell framing
  const PX_PER_MM = 9.45;
  const targetPxW = Math.max(120, Math.min(1400, Math.round(cellWidthMm * PX_PER_MM)));
  const targetPxH = Math.max(120, Math.min(1400, Math.round(cellHeightMm * PX_PER_MM)));

  const canvas = document.createElement('canvas');
  canvas.width = targetPxW;
  canvas.height = targetPxH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Gagal merender transformasi foto untuk ekspor.');
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetPxW, targetPxH);

  // 'cover' and 'auto' both act as Canva-style full frames: 100% edge-to-edge fill with zero empty space
  const useCover = effectiveFit !== 'fit';

  let baseDrawW: number;
  let baseDrawH: number;
  if (useCover) {
    if (imgAspect > cellAspect) {
      baseDrawH = targetPxH;
      baseDrawW = targetPxH * imgAspect;
    } else {
      baseDrawW = targetPxW;
      baseDrawH = targetPxW / imgAspect;
    }
  } else {
    if (imgAspect > cellAspect) {
      baseDrawW = targetPxW;
      baseDrawH = targetPxW / imgAspect;
    } else {
      baseDrawH = targetPxH;
      baseDrawW = targetPxH * imgAspect;
    }
  }

  const drawW = baseDrawW * photo.zoom;
  const drawH = baseDrawH * photo.zoom;

  // Clamp pan strictly within available overflow so Canva frame never exposes blank gaps
  const shiftX = useCover
    ? (photo.panX / 50) * (Math.max(0, drawW - targetPxW) / 2)
    : (photo.panX / 100) * targetPxW * 0.5;
  const shiftY = useCover
    ? (photo.panY / 50) * (Math.max(0, drawH - targetPxH) / 2)
    : (photo.panY / 100) * targetPxH * 0.5;

  // Actual visible photo bounding box clamped to canvas bounds (for crisp 4-sided border hugging photo)
  const visLeftPx = Math.max(0, targetPxW / 2 + shiftX - drawW / 2);
  const visTopPx = Math.max(0, targetPxH / 2 + shiftY - drawH / 2);
  const visRightPx = Math.min(targetPxW, targetPxW / 2 + shiftX + drawW / 2);
  const visBottomPx = Math.min(targetPxH, targetPxH / 2 + shiftY + drawH / 2);
  const visWPx = Math.max(1, visRightPx - visLeftPx);
  const visHPx = Math.max(1, visBottomPx - visTopPx);

  ctx.save();
  ctx.translate(targetPxW / 2 + shiftX, targetPxH / 2 + shiftY);
  ctx.rotate((photo.rotation * Math.PI) / 180);

  const unrotatedDrawW = isQuarterTurn ? drawH : drawW;
  const unrotatedDrawH = isQuarterTurn ? drawW : drawH;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, -unrotatedDrawW / 2, -unrotatedDrawH / 2, unrotatedDrawW, unrotatedDrawH);
  ctx.restore();

  // Optional baked 4-sided full border (used for DOCX so MS Word, Google Docs, WPS, LibreOffice never clip any side)
  if (border?.enabled && border.thicknessMm > 0) {
    const pxPerMmX = targetPxW / Math.max(1, cellWidthMm);
    const strokePx = Math.max(1.5, border.thicknessMm * pxPerMmX);
    const halfStroke = strokePx / 2;
    ctx.save();
    ctx.strokeStyle = border.color || '#111827';
    ctx.lineWidth = strokePx;
    ctx.lineJoin = 'miter';
    ctx.strokeRect(
      visLeftPx + halfStroke,
      visTopPx + halfStroke,
      Math.max(1, visWPx - strokePx),
      Math.max(1, visHPx - strokePx)
    );
    ctx.restore();
  }

  const contentRectMm = {
    xMm: (visLeftPx / targetPxW) * cellWidthMm,
    yMm: (visTopPx / targetPxH) * cellHeightMm,
    wMm: (visWPx / targetPxW) * cellWidthMm,
    hMm: (visHPx / targetPxH) * cellHeightMm,
  };

  const exportedDataUrl = canvas.toDataURL('image/jpeg', 0.9);
  return {
    dataUrl: exportedDataUrl,
    renderWidthMm: cellWidthMm,
    renderHeightMm: cellHeightMm,
    pixelWidth: targetPxW,
    pixelHeight: targetPxH,
    contentRectMm,
  };
}
