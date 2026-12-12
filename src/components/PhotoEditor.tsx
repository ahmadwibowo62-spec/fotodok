import React, { useRef, useState } from 'react';
import {
  RotateCw,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Trash2,
  RefreshCw,
  X,
  Move,
  Check,
} from 'lucide-react';
import { PhotoFitMode, PhotoItem } from '../types/document';
import { computeCanvaFrameImgStyle } from '../utils/layoutEngine';

interface PhotoEditorProps {
  photo: PhotoItem;
  globalFitMode: PhotoFitMode;
  cellAspectRatio: number;
  onUpdate: (photoId: string, patch: Partial<PhotoItem>) => void;
  onReplace: (photoId: string, file: File) => void;
  onDelete: (photoId: string) => void;
  onClose: () => void;
}

export const PhotoEditor: React.FC<PhotoEditorProps> = ({
  photo,
  globalFitMode,
  cellAspectRatio,
  onUpdate,
  onReplace,
  onDelete,
  onClose,
}) => {
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const dragStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const [isDraggingPan, setIsDraggingPan] = useState(false);

  const effectiveFit = photo.fitMode === 'inherit' ? globalFitMode : photo.fitMode;

  const rotateBy = (deg: 90 | 180 | 270) => {
    const next = ((photo.rotation + deg) % 360) as 0 | 90 | 180 | 270;
    onUpdate(photo.id, { rotation: next });
  };

  const resetAll = () => {
    onUpdate(photo.id, {
      rotation: 0,
      zoom: 1,
      panX: 0,
      panY: 0,
      fitMode: 'inherit',
    });
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDraggingPan(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: photo.panX,
      panY: photo.panY,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    const nextX = Math.max(-50, Math.min(50, Math.round(dragStartRef.current.panX + dx * 0.35)));
    const nextY = Math.max(-50, Math.min(50, Math.round(dragStartRef.current.panY + dy * 0.35)));
    onUpdate(photo.id, { panX: nextX, panY: nextY });
  };

  const handlePointerUp = () => {
    dragStartRef.current = null;
    setIsDraggingPan(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 backdrop-blur-xs sm:items-center sm:p-4">
      <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="min-w-0">
            <h3 className="truncate text-base font-bold text-[#163A63]">Edit Foto</h3>
            <p className="truncate text-xs text-slate-500">{photo.name}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Tutup editor foto"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          <input
            ref={replaceInputRef}
            type="file"
            accept="image/jpeg,image/jpg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onReplace(photo.id, f);
              e.target.value = '';
            }}
          />

          {/* Interactive Frame Preview */}
          <div className="flex flex-col items-center rounded-xl bg-slate-100 p-4">
            <div
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className={`relative w-full max-w-[260px] touch-none overflow-hidden rounded-lg border-2 border-slate-300 bg-white shadow-sm ${
                isDraggingPan ? 'cursor-grabbing' : 'cursor-grab'
              }`}
              style={{
                aspectRatio: `${cellAspectRatio}`,
              }}
            >
              <img
                src={photo.dataUrl}
                alt={photo.name}
                draggable={false}
                className="select-none"
                style={computeCanvaFrameImgStyle(photo, cellAspectRatio, effectiveFit) as React.CSSProperties}
              />
            </div>
            <div className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-500">
              <Move className="h-3.5 w-3.5" />
              <span>Seret foto di dalam frame untuk menggeser posisi</span>
            </div>
          </div>

          {/* Mode Foto */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">Mode Bingkai Foto</label>
            <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-slate-100 p-1">
              {([
                { id: 'inherit', label: 'Default' },
                { id: 'cover', label: 'Full Frame' },
                { id: 'fit', label: 'Utuh (FIT)' },
              ] as const).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onUpdate(photo.id, { fitMode: item.id })}
                  className={`min-h-[40px] rounded-md px-2 py-1.5 text-xs font-semibold transition ${
                    photo.fitMode === item.id
                      ? 'bg-white text-[#163A63] shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-slate-500">
              Default mengikuti pengaturan global ({globalFitMode === 'fit' ? 'Utuh' : 'Full Frame'}).
            </p>
          </div>

          {/* Rotation Controls */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700">Putar Foto</label>
              <span className="text-xs font-semibold text-[#2563EB] tabular-nums">
                {photo.rotation}°
              </span>
            </div>
            <div className="grid grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => rotateBy(90)}
                className="flex min-h-[44px] items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <RotateCw className="h-3.5 w-3.5" />
                90°
              </button>
              <button
                type="button"
                onClick={() => rotateBy(180)}
                className="flex min-h-[44px] items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                180°
              </button>
              <button
                type="button"
                onClick={() => rotateBy(270)}
                className="flex min-h-[44px] items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                270°
              </button>
              <button
                type="button"
                onClick={() => onUpdate(photo.id, { rotation: 0 })}
                className="flex min-h-[44px] items-center justify-center rounded-lg border border-slate-300 bg-slate-50 px-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Reset 0°
              </button>
            </div>
          </div>

          {/* Zoom Controls */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700">Zoom Foto</label>
              <span className="text-xs font-semibold text-[#2563EB] tabular-nums">
                {photo.zoom.toFixed(2)}×
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  onUpdate(photo.id, { zoom: Math.max(1, Number((photo.zoom - 0.15).toFixed(2))) })
                }
                aria-label="Perkecil"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <input
                type="range"
                min={1}
                max={3}
                step={0.05}
                value={photo.zoom}
                onChange={(e) => onUpdate(photo.id, { zoom: Number(e.target.value) })}
                className="flex-1 accent-[#2563EB]"
              />
              <button
                type="button"
                onClick={() =>
                  onUpdate(photo.id, { zoom: Math.min(3, Number((photo.zoom + 0.15).toFixed(2))) })
                }
                aria-label="Perbesar"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onUpdate(photo.id, { zoom: 1, panX: 0, panY: 0 })}
                className="min-h-[44px] rounded-lg border border-slate-300 bg-slate-50 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Reset
              </button>
            </div>
          </div>

          {/* Pan Sliders for fine control */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="mb-1 flex justify-between text-[11px] text-slate-500">
                <span>Geser Kiri/Kanan</span>
                <span className="tabular-nums">{photo.panX}%</span>
              </div>
              <input
                type="range"
                min={-50}
                max={50}
                value={photo.panX}
                onChange={(e) => onUpdate(photo.id, { panX: Number(e.target.value) })}
                className="w-full accent-[#2563EB]"
              />
            </div>
            <div>
              <div className="mb-1 flex justify-between text-[11px] text-slate-500">
                <span>Geser Atas/Bawah</span>
                <span className="tabular-nums">{photo.panY}%</span>
              </div>
              <input
                type="range"
                min={-50}
                max={50}
                value={photo.panY}
                onChange={(e) => onUpdate(photo.id, { panY: Number(e.target.value) })}
                className="w-full accent-[#2563EB]"
              />
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => replaceInputRef.current?.click()}
              className="flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Ganti
            </button>
            <button
              type="button"
              onClick={resetAll}
              className="flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
            <button
              type="button"
              onClick={() => {
                onDelete(photo.id);
                onClose();
              }}
              className="flex min-h-[44px] items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 text-xs font-semibold text-red-600 hover:bg-red-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Hapus
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#16A34A] px-5 text-xs font-bold text-white shadow-sm hover:bg-[#15803D]"
          >
            <Check className="h-4 w-4" />
            Selesai
          </button>
        </div>
      </div>
    </div>
  );
};
