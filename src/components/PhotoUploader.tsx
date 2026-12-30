import React, { useRef, useState } from 'react';
import {
  Camera,
  ImagePlus,
  Images,
  RefreshCw,
  Trash2,
  Upload,
  X,
  AlertCircle,
  CheckCircle2,
  SlidersHorizontal,
  CornerDownRight,
  Layers,
  Grid2x2,
  Eye,
} from 'lucide-react';
import {
  COMPRESSION_PRESETS,
  CompressionQuality,
  getGridDimensions,
  GridPreset,
  PageData,
  PhotoItem,
} from '../types/document';
import { formatBytes, processAndCompressPhoto } from '../utils/imageProcessor';

interface PhotoUploaderProps {
  photos: PhotoItem[];
  pages: PageData[];
  currentPageIndex: number;
  defaultGridPreset: GridPreset;
  defaultCustomCols?: number;
  defaultCustomRows?: number;
  compressionQuality: CompressionQuality;
  onChangeCompressionQuality: (quality: CompressionQuality) => void;
  onSelectPage: (pageIndex: number) => void;
  onJumpToFillNewPage: () => void;
  onPhotosAdded: (newPhotos: PhotoItem[]) => void;
  onReplacePhoto: (photoId: string, newPhoto: PhotoItem) => void;
  onDeletePhoto: (photoId: string) => void;
  onRequestClearAll: () => void;
  onSelectPhotoForEdit: (photoId: string) => void;
  onGoToGrid?: () => void;
  onGoToPreview?: () => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

export const PhotoUploader: React.FC<PhotoUploaderProps> = ({
  photos,
  pages,
  currentPageIndex,
  defaultGridPreset,
  defaultCustomCols = 4,
  defaultCustomRows = 4,
  compressionQuality,
  onChangeCompressionQuality,
  onSelectPage,
  onJumpToFillNewPage,
  onPhotosAdded,
  onReplacePhoto,
  onDeletePhoto,
  onRequestClearAll,
  onSelectPhotoForEdit,
  onGoToGrid,
  onGoToPreview,
  onNotify,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const cancelFlagRef = useRef(false);

  const [isDragging, setIsDragging] = useState(false);
  const [replacingPhotoId, setReplacingPhotoId] = useState<string | null>(null);
  const [processingState, setProcessingState] = useState<{
    active: boolean;
    current: number;
    total: number;
    currentName: string;
  }>({ active: false, current: 0, total: 0, currentName: '' });

  const totalOriginalBytes = photos.reduce((sum, p) => sum + (p.originalSize || 0), 0);
  const totalCompressedBytes = photos.reduce((sum, p) => sum + (p.compressedSize || 0), 0);
  const totalSavedPercent =
    totalOriginalBytes > 0
      ? Math.max(0, Math.round(((totalOriginalBytes - totalCompressedBytes) / totalOriginalBytes) * 100))
      : 0;

  const handleFilesProcess = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    cancelFlagRef.current = false;
    setProcessingState({
      active: true,
      current: 0,
      total: files.length,
      currentName: files[0].name,
    });

    const processed: PhotoItem[] = [];
    const errors: string[] = [];

    for (let i = 0; i < files.length; i++) {
      if (cancelFlagRef.current) {
        break;
      }
      const file = files[i];
      setProcessingState({
        active: true,
        current: i + 1,
        total: files.length,
        currentName: file.name,
      });

      // Yield briefly to keep mobile UI responsive during large batch processing
      await new Promise((resolve) => setTimeout(resolve, 16));

      try {
        const res = await processAndCompressPhoto(file, compressionQuality);
        processed.push(res.photo);
      } catch (err) {
        errors.push(err instanceof Error ? err.message : `Gagal memproses ${file.name}`);
      }
    }

    const wasCancelled = cancelFlagRef.current;
    setProcessingState({ active: false, current: 0, total: 0, currentName: '' });

    if (processed.length > 0) {
      onPhotosAdded(processed);
      if (wasCancelled) {
        onNotify('info', `Proses dibatalkan. ${processed.length} foto berhasil ditambahkan.`);
      } else if (errors.length === 0) {
        onNotify('success', `${processed.length} foto berhasil diproses dan dikompres otomatis.`);
      }
    }

    if (errors.length > 0) {
      onNotify(
        'error',
        errors.length === 1
          ? errors[0]
          : `${errors.length} foto gagal diproses. Pastikan format JPG, PNG, atau WEBP.`
      );
    }
  };

  const handleReplaceFile = async (file: File) => {
    if (!replacingPhotoId) return;
    setProcessingState({ active: true, current: 1, total: 1, currentName: file.name });
    try {
      const res = await processAndCompressPhoto(file, compressionQuality);
      onReplacePhoto(replacingPhotoId, res.photo);
      onNotify('success', 'Foto berhasil diganti.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal mengganti foto.');
    } finally {
      setReplacingPhotoId(null);
      setProcessingState({ active: false, current: 0, total: 0, currentName: '' });
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void handleFilesProcess(e.dataTransfer.files);
    }
  };

  return (
    <div className="space-y-4">
      {/* Hidden inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/jpg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files) void handleFilesProcess(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files) void handleFilesProcess(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          if (e.target.files) void handleFilesProcess(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={replaceInputRef}
        type="file"
        accept="image/jpeg,image/jpg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleReplaceFile(f);
          e.target.value = '';
        }}
      />

      {/* Target Page & Jump to Fill Another Page Bar */}
      {(() => {
        const activePg = pages[currentPageIndex] || pages[0];
        const pgPreset = activePg?.gridPreset || defaultGridPreset;
        const { cols, rows, slotsPerPage } = getGridDimensions(
          pgPreset,
          activePg?.customCols ?? defaultCustomCols,
          activePg?.customRows ?? defaultCustomRows
        );
        const filledCount = activePg
          ? activePg.slots.slice(0, slotsPerPage).filter(Boolean).length
          : 0;

        return (
          <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <Layers className="h-3.5 w-3.5 shrink-0 text-[#163A63]" />
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-[#163A63] tabular-nums">
                    Masuk ke Halaman {currentPageIndex + 1}
                  </p>
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    {filledCount} / {slotsPerPage} foto terisi · {cols}×{rows}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onJumpToFillNewPage}
                disabled={processingState.active}
                className="flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg border border-[#2563EB] bg-[#2563EB]/10 px-2.5 py-1.5 text-[11px] font-bold text-[#163A63] transition hover:bg-[#2563EB]/20 disabled:opacity-50"
                title="Buat halaman baru dan langsung loncat mengisi foto ke halaman tersebut"
              >
                <CornerDownRight className="h-3.5 w-3.5 text-[#2563EB]" />
                <span>Loncat Isi Halaman Lain</span>
              </button>
            </div>

            {pages.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2">
                <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 mr-0.5">
                  Pilih Hal:
                </span>
                {pages.map((pg, idx) => {
                  const pgCap = getGridDimensions(
                    pg.gridPreset || defaultGridPreset,
                    pg.customCols ?? defaultCustomCols,
                    pg.customRows ?? defaultCustomRows
                  ).slotsPerPage;
                  const pgFilled = pg.slots.slice(0, pgCap).filter(Boolean).length;
                  const isActive = idx === currentPageIndex;
                  return (
                    <button
                      key={pg.id}
                      type="button"
                      onClick={() => onSelectPage(idx)}
                      className={`min-h-[32px] rounded-md border px-2 text-[11px] font-semibold tabular-nums transition ${
                        isActive
                          ? 'border-[#163A63] bg-[#163A63] text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-[#2563EB] hover:bg-white'
                      }`}
                    >
                      Hal. {idx + 1} ({pgFilled}/{pgCap})
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      {/* Dropzone & Primary Upload CTA */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`rounded-xl border-2 border-dashed p-4 transition-colors ${
          isDragging
            ? 'border-[#2563EB] bg-[#2563EB]/5'
            : 'border-slate-300 bg-slate-50/70 hover:border-[#2563EB]/60'
        }`}
      >
        <div className="flex flex-col items-center text-center">
          <div className="mb-2.5 flex h-11 w-11 items-center justify-center rounded-xl bg-[#163A63]/10 text-[#163A63]">
            <Upload className="h-5 w-5" />
          </div>
          <p className="text-sm font-semibold text-slate-800">
            Seret & lepas banyak foto ke sini
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            Format JPG, JPEG, PNG, WEBP · Diproses & dikompres otomatis di perangkat
          </p>

          <div className="mt-3.5 grid w-full grid-cols-1 gap-2 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-1">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={processingState.active}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1D4ED8] active:scale-[0.99] disabled:opacity-50"
            >
              <ImagePlus className="h-4 w-4 shrink-0" />
              <span className="whitespace-nowrap">+ UPLOAD FOTO</span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                disabled={processingState.active}
                className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 active:scale-[0.99] disabled:opacity-50"
              >
                <Images className="h-4 w-4 shrink-0 text-[#163A63]" />
                <span className="truncate">PILIH GALERI</span>
              </button>

              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                disabled={processingState.active}
                className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 active:scale-[0.99] disabled:opacity-50"
              >
                <Camera className="h-4 w-4 shrink-0 text-[#16A34A]" />
                <span className="truncate">KAMERA HP</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Processing Progress Bar */}
      {processingState.active && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-[#163A63]">
                Mengompres foto {processingState.current} dari {processingState.total}...
              </p>
              <p className="truncate text-[11px] text-slate-600">{processingState.currentName}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                cancelFlagRef.current = true;
              }}
              className="flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-red-600 hover:bg-red-50"
            >
              <X className="h-3.5 w-3.5" />
              Batalkan
            </button>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-blue-100">
            <div
              className="h-full rounded-full bg-[#2563EB] transition-all duration-150"
              style={{
                width: `${Math.round((processingState.current / Math.max(1, processingState.total)) * 100)}%`,
              }}
            />
          </div>
        </div>
      )}

      {/* Compression Quality Selector */}
      <div className="rounded-xl border border-slate-200 bg-white p-3.5">
        <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
          <SlidersHorizontal className="h-3.5 w-3.5 text-[#163A63]" />
          <span>Kualitas Kompresi Otomatis</span>
        </div>
        <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-slate-100 p-1">
          {(['hemat', 'standar', 'tinggi'] as CompressionQuality[]).map((key) => {
            const preset = COMPRESSION_PRESETS[key];
            const active = compressionQuality === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => onChangeCompressionQuality(key)}
                className={`min-h-[38px] rounded-md px-2 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-white text-[#163A63] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
        <p className="mt-1.5 text-[11px] text-slate-500">
          {COMPRESSION_PRESETS[compressionQuality].description}
        </p>

        {photos.length > 0 && (
          <div className="mt-3 grid grid-cols-3 gap-2 border-t border-slate-100 pt-2.5 text-center">
            <div>
              <p className="text-[10px] text-slate-500">Asli</p>
              <p className="text-xs font-semibold text-slate-800 tabular-nums">
                {formatBytes(totalOriginalBytes)}
              </p>
            </div>
            <div>
              <p className="text-[10px] text-slate-500">Terkompres</p>
              <p className="text-xs font-semibold text-[#2563EB] tabular-nums">
                {formatBytes(totalCompressedBytes)}
              </p>
            </div>
            <div>
              <p className="text-[10px] text-slate-500">Hemat</p>
              <p className="text-xs font-semibold text-[#16A34A] tabular-nums">
                {totalSavedPercent}%
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Uploaded Photo Thumbnails List */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
            <CheckCircle2 className="h-3.5 w-3.5 text-[#16A34A]" />
            <span className="tabular-nums">Daftar Foto ({photos.length})</span>
          </div>
          {photos.length > 0 && (
            <button
              type="button"
              onClick={onRequestClearAll}
              className="flex min-h-[36px] items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-red-600 hover:bg-red-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Hapus Semua Foto
            </button>
          )}
        </div>

        {photos.length === 0 ? (
          <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-3.5 text-xs text-slate-500">
            <AlertCircle className="h-4 w-4 shrink-0 text-slate-400" />
            <span>
              {(() => {
                const pg = pages[currentPageIndex] || pages[0];
                const dims = getGridDimensions(
                  pg?.gridPreset || defaultGridPreset,
                  pg?.customCols ?? defaultCustomCols,
                  pg?.customRows ?? defaultCustomRows
                );
                return `Belum ada foto diunggah. Unggah foto untuk menyusun dokumen ${dims.cols} × ${dims.rows} otomatis.`;
              })()}
            </span>
          </div>
        ) : (
          <div className="grid max-h-[300px] grid-cols-3 gap-2 overflow-y-auto pr-1 sm:grid-cols-4 lg:grid-cols-3">
            {photos.map((photo, idx) => {
              const saved =
                photo.originalSize > 0
                  ? Math.max(0, Math.round(((photo.originalSize - photo.compressedSize) / photo.originalSize) * 100))
                  : 0;
              return (
                <div
                  key={photo.id}
                  className="group relative overflow-hidden rounded-lg border border-slate-200 bg-white"
                >
                  <button
                    type="button"
                    onClick={() => onSelectPhotoForEdit(photo.id)}
                    className="relative block aspect-square w-full overflow-hidden bg-slate-100"
                    title={`Edit ${photo.name}`}
                  >
                    <img
                      src={photo.thumbnailUrl}
                      alt={photo.name}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-150"
                      style={{
                        transform: `rotate(${photo.rotation}deg)`,
                      }}
                    />
                    <span className="absolute left-1 top-1 rounded bg-slate-900/75 px-1.5 py-0.5 text-[10px] font-semibold text-white tabular-nums">
                      #{idx + 1}
                    </span>
                    {saved > 0 && (
                      <span className="absolute bottom-1 left-1 rounded bg-[#16A34A]/90 px-1 py-0.5 text-[9px] font-semibold text-white tabular-nums">
                        -{saved}%
                      </span>
                    )}
                  </button>
                  <div className="flex items-center justify-between border-t border-slate-100 bg-white px-1 py-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setReplacingPhotoId(photo.id);
                        replaceInputRef.current?.click();
                      }}
                      title="Ganti foto ini"
                      className="flex min-h-[30px] min-w-[30px] items-center justify-center rounded text-slate-600 hover:bg-slate-100 hover:text-[#2563EB]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeletePhoto(photo.id)}
                      title="Hapus foto ini"
                      className="flex min-h-[30px] min-w-[30px] items-center justify-center rounded text-slate-500 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {photos.length > 0 && (onGoToGrid || onGoToPreview) && (
          <div className="grid grid-cols-2 gap-2 pt-1">
            {onGoToGrid && (
              <button
                type="button"
                onClick={onGoToGrid}
                className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-[#163A63] transition hover:bg-slate-50"
              >
                <Grid2x2 className="h-3.5 w-3.5 text-[#2563EB]" />
                <span>Atur Urutan Foto</span>
              </button>
            )}
            {onGoToPreview && (
              <button
                type="button"
                onClick={onGoToPreview}
                className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-[#16A34A] px-3 text-xs font-semibold text-white shadow-xs transition hover:bg-[#15803D] lg:hidden"
              >
                <Eye className="h-3.5 w-3.5" />
                <span>Lihat Preview</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
