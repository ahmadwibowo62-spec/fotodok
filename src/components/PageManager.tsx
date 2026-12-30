import React from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  CornerDownRight,
  FilePlus,
  Trash2,
} from 'lucide-react';
import {
  clampGridDimension,
  getGridDimensions,
  GridPreset,
  Orientation,
  PageData,
  PhotoFitMode,
  PhotoItem,
  PhotoSizeOrientation,
  PhotoSizePreset,
  TitleMode,
} from '../types/document';

interface PageManagerProps {
  pages: PageData[];
  currentPageIndex: number;
  photos: Record<string, PhotoItem>;
  defaultGridPreset: GridPreset;
  defaultCustomCols?: number;
  defaultCustomRows?: number;
  defaultOrientation: Orientation;
  defaultPhotoFitMode: PhotoFitMode;
  titleMode: TitleMode;
  onSelectPage: (index: number) => void;
  onJumpToFillPage: (index: number) => void;
  onAddSheet: () => void;
  onAddUntitledSheet: () => void;
  onAddPageWithPreset: (preset: GridPreset) => void;
  onDuplicatePage: (index: number) => void;
  onDeletePage: (index: number) => void;
  onMovePage: (fromIndex: number, toIndex: number) => void;
  onUpdatePageTitle: (index: number, title: string) => void;
  onUpdatePageConfig: (
    index: number,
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
  ) => void;
}

export const PageManager: React.FC<PageManagerProps> = ({
  pages,
  currentPageIndex,
  photos,
  defaultGridPreset,
  defaultCustomCols = 4,
  defaultCustomRows = 4,
  defaultOrientation,
  defaultPhotoFitMode,
  titleMode,
  onSelectPage,
  onJumpToFillPage,
  onAddSheet,
  onAddUntitledSheet,
  onAddPageWithPreset,
  onDuplicatePage,
  onDeletePage,
  onMovePage,
  onUpdatePageTitle,
  onUpdatePageConfig,
}) => {
  return (
    <div className="space-y-3.5">
      <div className="space-y-2">
        <button
          type="button"
          onClick={onAddSheet}
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#163A63] px-3 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#102A4A]"
        >
          <FilePlus className="h-4 w-4 shrink-0" />
          <span>+ TAMBAH LEMBAR</span>
        </button>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => onAddPageWithPreset('grid16')}
            className="flex min-h-[38px] items-center justify-center rounded-lg border border-slate-300 bg-white px-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
            title="Tambah lembar isi 16 foto (4×4)"
          >
            + 16 Foto (4×4)
          </button>

          <button
            type="button"
            onClick={() => onAddPageWithPreset('grid8')}
            className="flex min-h-[38px] items-center justify-center rounded-lg border border-blue-200 bg-blue-50/70 px-2 text-[11px] font-semibold text-[#163A63] hover:bg-blue-100"
            title="Tambah lembar isi 8 foto Landscape (2×4)"
          >
            + 8 Landscape
          </button>

          <button
            type="button"
            onClick={() => onAddPageWithPreset('grid3')}
            className="flex min-h-[38px] items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50/70 px-2 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-100"
            title="Tambah lembar Auto 3 foto (1×3) rapi pas"
          >
            + 3 Auto (1×3)
          </button>

          <button
            type="button"
            onClick={onAddUntitledSheet}
            className="flex min-h-[38px] items-center justify-center rounded-lg border border-slate-300 bg-white px-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
            title="Tambah lembar baru tanpa judul di bagian atas"
          >
            + Tanpa Judul
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onDuplicatePage(currentPageIndex)}
            className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Copy className="h-3.5 w-3.5 text-[#2563EB]" />
            <span>Duplikat Hal.</span>
          </button>

          <button
            type="button"
            disabled={pages.length <= 1}
            onClick={() => onDeletePage(currentPageIndex)}
            className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-white px-2.5 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-40"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Hapus Hal.</span>
          </button>
        </div>
      </div>

      <p className="text-[11px] text-slate-500">
        Setiap lembar dapat memiliki model grid, orientasi, susunan bingkai, dan judul (atau tanpa judul) yang berbeda.
      </p>

      <div className="space-y-2.5">
        {pages.map((page, idx) => {
          const pagePreset = page.gridPreset || defaultGridPreset;
          const pageCustomCols = page.customCols ?? defaultCustomCols;
          const pageCustomRows = page.customRows ?? defaultCustomRows;
          const pageOrient = page.orientation || defaultOrientation;
          const pageFit = page.photoFitMode;
          const { cols, rows, slotsPerPage } = getGridDimensions(
            pagePreset,
            pageCustomCols,
            pageCustomRows
          );
          const visibleSlots = Array.from({ length: slotsPerPage }, (_, i) => page.slots[i] ?? null);
          const filledCount = visibleSlots.filter((id) => Boolean(id && photos[id])).length;
          const isCurrent = idx === currentPageIndex;
          const isUntitled = Boolean(page.hideTitle) || titleMode === 'none' || (titleMode === 'first' && idx > 0);

          return (
            <div
              key={page.id}
              className={`rounded-xl border p-3 transition ${
                isCurrent
                  ? 'border-[#2563EB] bg-[#2563EB]/5 ring-1 ring-[#2563EB]'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onSelectPage(idx)}
                  className={`grid shrink-0 gap-0.5 rounded border border-slate-300 bg-white p-1 shadow-xs ${
                    pageOrient === 'landscape' ? 'h-11 w-14' : 'h-14 w-11'
                  }`}
                  style={{
                    gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
                    gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
                  }}
                  title={`Pilih Halaman ${idx + 1}`}
                >
                  {visibleSlots.map((pid, sIdx) => (
                    <span
                      key={sIdx}
                      className={`rounded-[1px] ${
                        pid && photos[pid] ? 'bg-[#2563EB]' : 'bg-slate-200'
                      }`}
                    />
                  ))}
                </button>

                <button
                  type="button"
                  onClick={() => onSelectPage(idx)}
                  className="min-w-0 flex-1 text-left"
                >
                  <p className="text-xs font-bold text-[#163A63] tabular-nums">
                    Halaman {idx + 1}
                    {isCurrent && (
                      <span className="ml-1.5 text-[10px] font-semibold text-[#2563EB]">
                        · Aktif
                      </span>
                    )}
                    {isUntitled && (
                      <span className="ml-1.5 text-[10px] font-medium text-slate-400">
                        · Tanpa judul
                      </span>
                    )}
                  </p>
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    {filledCount} / {slotsPerPage} foto · {cols}×{rows}{' '}
                    {pageOrient === 'landscape' ? 'Landscape' : 'Portrait'}
                  </p>
                </button>

                <div className="flex items-center gap-1">
                  {!isCurrent && (
                    <button
                      type="button"
                      onClick={() => onSelectPage(idx)}
                      className="min-h-[34px] rounded-lg border border-slate-200 bg-slate-50 px-2 text-[11px] font-semibold text-[#163A63] hover:border-[#2563EB] hover:bg-white"
                    >
                      Atur
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => onMovePage(idx, idx - 1)}
                    title="Geser halaman ke atas"
                    className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-35"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === pages.length - 1}
                    onClick={() => onMovePage(idx, idx + 1)}
                    title="Geser halaman ke bawah"
                    className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-35"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Per-page Sheet Model, Orientation & Frame Arrangement (Expanded on Active Page) */}
              {isCurrent && (
                <div className="mt-2.5 space-y-2 border-t border-slate-200/80 pt-2.5">
                  <div className="space-y-2">
                    <div>
                      <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                        Jumlah Foto (Grid p × q)
                      </span>
                      <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-0.5">
                        <button
                          type="button"
                          onClick={() => onUpdatePageConfig(idx, { gridPreset: 'grid16' })}
                          className={`min-h-[32px] rounded-md px-1 text-[11px] font-semibold transition ${
                            pagePreset === 'grid16'
                              ? 'bg-white text-[#163A63] shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          16 (4×4)
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdatePageConfig(idx, { gridPreset: 'grid8' })}
                          className={`min-h-[32px] rounded-md px-1 text-[11px] font-semibold transition ${
                            pagePreset === 'grid8'
                              ? 'bg-white text-[#163A63] shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          8 (2×4)
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdatePageConfig(idx, { gridPreset: 'grid3' })}
                          className={`min-h-[32px] rounded-md px-1 text-[11px] font-semibold transition ${
                            pagePreset === 'grid3'
                              ? 'bg-white text-[#163A63] shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          3 Auto (1×3)
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdatePageConfig(idx, {
                              gridPreset: 'custom',
                              customCols: cols,
                              customRows: rows,
                            })
                          }
                          className={`min-h-[32px] rounded-md px-1 text-[11px] font-semibold transition ${
                            pagePreset === 'custom'
                              ? 'bg-white text-[#163A63] shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Custom
                        </button>
                      </div>
                      {pagePreset === 'custom' && (
                        <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                          <label className="flex items-center justify-between gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px]">
                            <span className="text-slate-500">Kolom</span>
                            <input
                              type="number"
                              min={1}
                              max={10}
                              value={pageCustomCols}
                              onChange={(e) =>
                                onUpdatePageConfig(idx, {
                                  gridPreset: 'custom',
                                  customCols: clampGridDimension(Number(e.target.value), 1),
                                  customRows: pageCustomRows,
                                })
                              }
                              className="w-11 text-right font-bold text-[#163A63] tabular-nums focus:outline-none"
                            />
                          </label>
                          <label className="flex items-center justify-between gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px]">
                            <span className="text-slate-500">Baris</span>
                            <input
                              type="number"
                              min={1}
                              max={10}
                              value={pageCustomRows}
                              onChange={(e) =>
                                onUpdatePageConfig(idx, {
                                  gridPreset: 'custom',
                                  customCols: pageCustomCols,
                                  customRows: clampGridDimension(Number(e.target.value), 1),
                                })
                              }
                              className="w-11 text-right font-bold text-[#163A63] tabular-nums focus:outline-none"
                            />
                          </label>
                        </div>
                      )}
                    </div>

                    <div>
                      <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                        Orientasi
                      </span>
                      <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-0.5">
                        <button
                          type="button"
                          onClick={() => onUpdatePageConfig(idx, { orientation: 'portrait' })}
                          className={`min-h-[32px] rounded-md px-1.5 text-[11px] font-semibold transition ${
                            pageOrient === 'portrait'
                              ? 'bg-white text-[#163A63] shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Portrait
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdatePageConfig(idx, { orientation: 'landscape' })}
                          className={`min-h-[32px] rounded-md px-1.5 text-[11px] font-semibold transition ${
                            pageOrient === 'landscape'
                              ? 'bg-white text-[#163A63] shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Landscape
                        </button>
                      </div>
                    </div>
                  </div>

                  <div>
                    <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                      Susunan Frame Foto
                    </span>
                    <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-0.5">
                      <button
                        type="button"
                        onClick={() => onUpdatePageConfig(idx, { photoFitMode: undefined })}
                        className={`min-h-[32px] rounded-md px-1.5 text-[11px] font-semibold transition ${
                          !pageFit
                            ? 'bg-white text-[#163A63] shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Default ({defaultPhotoFitMode === 'fit' ? 'FIT' : 'Full'})
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdatePageConfig(idx, { photoFitMode: 'cover' })}
                        className={`min-h-[32px] rounded-md px-1.5 text-[11px] font-semibold transition ${
                          pageFit === 'cover' || pageFit === 'auto'
                            ? 'bg-white text-[#163A63] shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Full Frame
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdatePageConfig(idx, { photoFitMode: 'fit' })}
                        className={`min-h-[32px] rounded-md px-1.5 text-[11px] font-semibold transition ${
                          pageFit === 'fit'
                            ? 'bg-white text-[#163A63] shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Utuh (FIT)
                      </button>
                    </div>
                  </div>

                  {titleMode !== 'none' && !(titleMode === 'first' && idx > 0) && (
                    <div>
                      <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                        Judul di Lembar Ini
                      </span>
                      <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-0.5">
                        <button
                          type="button"
                          onClick={() => onUpdatePageConfig(idx, { hideTitle: false })}
                          className={`min-h-[32px] rounded-md px-1.5 text-[11px] font-semibold transition ${
                            !page.hideTitle
                              ? 'bg-white text-[#163A63] shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Dengan Judul
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdatePageConfig(idx, { hideTitle: true })}
                          className={`min-h-[32px] rounded-md px-1.5 text-[11px] font-semibold transition ${
                            page.hideTitle
                              ? 'bg-white text-[#163A63] shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Tanpa Judul
                        </button>
                      </div>
                    </div>
                  )}

                  {titleMode === 'per-page' && !page.hideTitle && (
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-600">
                        Judul Halaman {idx + 1}
                      </label>
                      <input
                        type="text"
                        value={page.customTitle}
                        onChange={(e) => onUpdatePageTitle(idx, e.target.value)}
                        placeholder={`Judul Dokumentasi Halaman ${idx + 1}`}
                        className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-[#2563EB] focus:outline-none"
                      />
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => onJumpToFillPage(idx)}
                    className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/70 px-3 text-[11px] font-bold text-[#163A63] hover:bg-blue-100"
                  >
                    <CornerDownRight className="h-3.5 w-3.5 text-[#2563EB]" />
                    <span>Loncat & Isi Foto Halaman {idx + 1}</span>
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
