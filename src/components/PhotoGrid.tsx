import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowRightLeft,
  ArrowUp,
  CornerDownRight,
  Edit3,
  FolderInput,
  ImagePlus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { getGridDimensions, GridPreset, LayoutMode, PageData, PhotoItem } from '../types/document';

interface PhotoGridProps {
  pages: PageData[];
  currentPageIndex: number;
  photos: Record<string, PhotoItem>;
  gridPreset: GridPreset;
  customCols?: number;
  customRows?: number;
  layoutMode: LayoutMode;
  onChangeLayoutMode: (mode: LayoutMode) => void;
  onSelectPage: (pageIndex: number) => void;
  onJumpToFillOtherPage: () => void;
  onGoToUpload?: () => void;
  onSwapOrMoveSlot: (
    fromPageIdx: number,
    fromSlotIdx: number,
    toPageIdx: number,
    toSlotIdx: number
  ) => void;
  onMovePhotoToPage: (fromPageIdx: number, fromSlotIdx: number, targetPageIdx: number) => void;
  onEditPhoto: (photoId: string) => void;
  onDeletePhoto: (photoId: string) => void;
  onAutoRepack: () => void;
}

export const PhotoGrid: React.FC<PhotoGridProps> = ({
  pages,
  currentPageIndex,
  photos,
  gridPreset,
  customCols = 4,
  customRows = 4,
  layoutMode,
  onChangeLayoutMode,
  onSelectPage,
  onJumpToFillOtherPage,
  onGoToUpload,
  onSwapOrMoveSlot,
  onMovePhotoToPage,
  onEditPhoto,
  onDeletePhoto,
  onAutoRepack,
}) => {
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  const [swapModeSlot, setSwapModeSlot] = useState<number | null>(null);
  const [draggedSlot, setDraggedSlot] = useState<number | null>(null);
  const [targetPageToMove, setTargetPageToMove] = useState<number>(currentPageIndex);

  const page = pages[currentPageIndex] || pages[0];
  if (!page) return null;

  const activePreset = page.gridPreset || gridPreset;
  const { cols, rows, slotsPerPage } = getGridDimensions(
    activePreset,
    page.customCols ?? customCols,
    page.customRows ?? customRows
  );
  const visibleSlots = Array.from({ length: slotsPerPage }, (_, i) => page.slots[i] ?? null);

  const safeSelectedSlot = selectedSlot !== null && selectedSlot < slotsPerPage ? selectedSlot : null;
  const selectedPhotoId = safeSelectedSlot !== null ? visibleSlots[safeSelectedSlot] : null;
  const selectedPhoto = selectedPhotoId ? photos[selectedPhotoId] : null;

  const handleSlotTap = (slotIdx: number) => {
    if (swapModeSlot !== null) {
      if (swapModeSlot !== slotIdx) {
        onSwapOrMoveSlot(currentPageIndex, swapModeSlot, currentPageIndex, slotIdx);
        setSelectedSlot(slotIdx);
      }
      setSwapModeSlot(null);
      return;
    }
    setSelectedSlot(safeSelectedSlot === slotIdx ? null : slotIdx);
    setTargetPageToMove(currentPageIndex);
  };

  const moveDirection = (dx: number, dy: number) => {
    if (safeSelectedSlot === null) return;
    const row = Math.floor(safeSelectedSlot / cols);
    const col = safeSelectedSlot % cols;
    const nextRow = row + dy;
    const nextCol = col + dx;
    if (nextRow < 0 || nextRow >= rows || nextCol < 0 || nextCol >= cols) return;
    const targetIdx = nextRow * cols + nextCol;
    onSwapOrMoveSlot(currentPageIndex, safeSelectedSlot, currentPageIndex, targetIdx);
    setSelectedSlot(targetIdx);
  };

  return (
    <div className="space-y-3.5">
      {/* Page Switcher & Jump to Fill Another Page */}
      <div className="rounded-xl border border-slate-200 bg-white p-2.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold text-[#163A63] tabular-nums">
            Halaman Aktif: {currentPageIndex + 1} / {pages.length}
          </span>
          <button
            type="button"
            onClick={onJumpToFillOtherPage}
            className="flex min-h-[34px] items-center gap-1 rounded-lg border border-[#2563EB] bg-[#2563EB]/10 px-2.5 text-[11px] font-bold text-[#163A63] hover:bg-[#2563EB]/20"
          >
            <CornerDownRight className="h-3.5 w-3.5 text-[#2563EB]" />
            <span>Loncat Isi Halaman Lain</span>
          </button>
        </div>
        {pages.length > 1 && (
          <div className="flex flex-wrap gap-1">
            {pages.map((pg, idx) => (
              <button
                key={pg.id}
                type="button"
                onClick={() => {
                  onSelectPage(idx);
                  setSelectedSlot(null);
                  setSwapModeSlot(null);
                }}
                className={`min-h-[30px] rounded-md border px-2 text-[11px] font-semibold tabular-nums transition ${
                  idx === currentPageIndex
                    ? 'border-[#163A63] bg-[#163A63] text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-[#2563EB]'
                }`}
              >
                Hal. {idx + 1}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Mode Switcher */}
      <div className="rounded-xl border border-slate-200 bg-white p-3">
        <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => {
              onChangeLayoutMode('auto');
              setSwapModeSlot(null);
            }}
            className={`min-h-[40px] rounded-md px-2 py-1.5 text-xs font-semibold transition ${
              layoutMode === 'auto'
                ? 'bg-white text-[#163A63] shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Susun Otomatis
          </button>
          <button
            type="button"
            onClick={() => onChangeLayoutMode('manual')}
            className={`min-h-[40px] rounded-md px-2 py-1.5 text-xs font-semibold transition ${
              layoutMode === 'manual'
                ? 'bg-white text-[#163A63] shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Atur Foto Manual
          </button>
        </div>
        <p className="mt-2 text-[11px] text-slate-500">
          {layoutMode === 'auto'
            ? `Foto otomatis mengisi ${slotsPerPage} slot berurutan tanpa celah kosong.`
            : 'Mode Manual menjaga kotak kosong sesuai posisi yang Anda atur. Ketuk atau seret foto untuk memindah.'}
        </p>
        {layoutMode === 'manual' && (
          <button
            type="button"
            onClick={onAutoRepack}
            className="mt-2 flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-semibold text-[#2563EB] hover:bg-blue-100"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Rapikan & Padatkan Ulang ({cols}×{rows})
          </button>
        )}
      </div>

      {/* Swap Banner */}
      {swapModeSlot !== null && (
        <div className="flex items-center justify-between rounded-xl border border-[#2563EB] bg-[#2563EB]/10 px-3.5 py-2.5 text-xs font-semibold text-[#163A63]">
          <span>Ketuk kotak tujuan di grid untuk menukar/memindah posisi #{swapModeSlot + 1}</span>
          <button
            type="button"
            onClick={() => setSwapModeSlot(null)}
            className="rounded-md bg-white px-2.5 py-1 text-xs font-bold text-slate-700 shadow-xs"
          >
            Batal
          </button>
        </div>
      )}

      {/* Interactive Slot Matrix (4x4 or 2x4) */}
      <div className="rounded-xl border border-slate-200 bg-white p-3">
        <div className="mb-2 flex items-center justify-between text-xs">
          <span className="font-semibold text-[#163A63]">
            Susunan Halaman {currentPageIndex + 1} ({cols} × {rows})
          </span>
          <span className="text-[11px] text-slate-500">Seret atau ketuk kotak</span>
        </div>

        <div
          className="grid gap-1.5"
          style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
        >
          {visibleSlots.map((photoId, idx) => {
            const photo = photoId ? photos[photoId] : null;
            const isSelected = safeSelectedSlot === idx;
            const isSwapSource = swapModeSlot === idx;

            return (
              <div
                key={idx}
                draggable={Boolean(photo)}
                onDragStart={() => setDraggedSlot(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (draggedSlot !== null && draggedSlot !== idx) {
                    onSwapOrMoveSlot(currentPageIndex, draggedSlot, currentPageIndex, idx);
                    setSelectedSlot(idx);
                  }
                  setDraggedSlot(null);
                }}
                onClick={() => handleSlotTap(idx)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleSlotTap(idx);
                  }
                }}
                className={`relative flex cursor-pointer items-center justify-center overflow-hidden rounded-lg border transition select-none ${
                  cols <= 2 ? 'aspect-[16/10]' : 'aspect-square'
                } ${
                  isSwapSource
                    ? 'border-[#16A34A] ring-2 ring-[#16A34A]'
                    : isSelected
                    ? 'border-[#2563EB] ring-2 ring-[#2563EB]'
                    : photo
                    ? 'border-slate-200 bg-slate-100 hover:border-slate-400'
                    : 'border-dashed border-slate-300 bg-slate-50 hover:border-[#2563EB]/50'
                }`}
              >
                {photo ? (
                  <>
                    <img
                      src={photo.thumbnailUrl}
                      alt={photo.name}
                      draggable={false}
                      className="h-full w-full object-cover"
                      style={{ transform: `rotate(${photo.rotation}deg)` }}
                    />
                    <span className="absolute left-1 top-1 rounded bg-slate-900/75 px-1 py-0.5 text-[9px] font-bold text-white tabular-nums">
                      {idx + 1}
                    </span>
                  </>
                ) : (
                  <span className="text-[10px] font-medium text-slate-400 tabular-nums">
                    {idx + 1}
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {visibleSlots.every((id) => !id || !photos[id]) && onGoToUpload && (
          <button
            type="button"
            onClick={onGoToUpload}
            className="mt-2.5 flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg bg-[#2563EB] px-3 text-xs font-semibold text-white transition hover:bg-[#1D4ED8]"
          >
            <ImagePlus className="h-4 w-4" />
            <span>+ Upload Foto ke Halaman {currentPageIndex + 1}</span>
          </button>
        )}
      </div>

      {/* Selected Photo Controls */}
      {safeSelectedSlot !== null && selectedPhoto && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-[#163A63]">
                Kotak #{safeSelectedSlot + 1}: {selectedPhoto.name}
              </p>
              <p className="text-[11px] text-slate-500 tabular-nums">
                Rotasi {selectedPhoto.rotation}° · Zoom {selectedPhoto.zoom.toFixed(1)}×
              </p>
            </div>
            <button
              type="button"
              onClick={() => onEditPhoto(selectedPhoto.id)}
              className="flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg bg-[#2563EB] px-3 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
            >
              <Edit3 className="h-3.5 w-3.5" />
              Putar / Zoom
            </button>
          </div>

          <div>
            <p className="mb-1.5 text-[11px] font-medium text-slate-500">
              Geser posisi foto atau tukar kotak:
            </p>
            <div className="grid grid-cols-5 gap-1.5">
            <button
              type="button"
              disabled={safeSelectedSlot % cols === 0}
              onClick={() => moveDirection(-1, 0)}
              title="Pindah ke kiri"
              className="flex min-h-[44px] items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-35"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={safeSelectedSlot % cols === cols - 1}
              onClick={() => moveDirection(1, 0)}
              title="Pindah ke kanan"
              className="flex min-h-[44px] items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-35"
            >
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={safeSelectedSlot < cols}
              onClick={() => moveDirection(0, -1)}
              title="Pindah ke atas"
              className="flex min-h-[44px] items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-35"
            >
              <ArrowUp className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={safeSelectedSlot >= (rows - 1) * cols}
              onClick={() => moveDirection(0, 1)}
              title="Pindah ke bawah"
              className="flex min-h-[44px] items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-35"
            >
              <ArrowDown className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setSwapModeSlot(safeSelectedSlot)}
              title="Tukar posisi dengan kotak lain"
              className="flex min-h-[44px] items-center justify-center rounded-lg border border-[#2563EB] bg-[#2563EB]/10 text-[#2563EB] hover:bg-[#2563EB]/20"
            >
              <ArrowRightLeft className="h-4 w-4" />
            </button>
          </div>
          </div>

          {pages.length > 1 && (
            <div className="flex items-center gap-2 border-t border-slate-100 pt-2.5">
              <select
                value={targetPageToMove}
                onChange={(e) => setTargetPageToMove(Number(e.target.value))}
                className="min-h-[40px] flex-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800"
              >
                {pages.map((_, pIdx) => (
                  <option key={pIdx} value={pIdx}>
                    Halaman {pIdx + 1} {pIdx === currentPageIndex ? '(Saat ini)' : ''}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={targetPageToMove === currentPageIndex}
                onClick={() => {
                  onMovePhotoToPage(currentPageIndex, safeSelectedSlot, targetPageToMove);
                  setSelectedSlot(null);
                }}
                className="flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#163A63] px-3 text-xs font-semibold text-white hover:bg-[#102A4A] disabled:opacity-40"
              >
                <FolderInput className="h-3.5 w-3.5" />
                Pindah Halaman
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              onDeletePhoto(selectedPhoto.id);
              setSelectedSlot(null);
            }}
            className="flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-red-50/60 text-xs font-semibold text-red-600 hover:bg-red-100"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Hapus Foto Ini
          </button>
        </div>
      )}
    </div>
  );
};
