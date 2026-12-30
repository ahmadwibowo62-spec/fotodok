import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Columns2,
  FilePlus,
  ImagePlus,
  Maximize2,
  Square,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { DocumentSettings, PageData, PhotoItem } from '../types/document';
import { computeCanvaFrameImgStyle, computePageLayout, mixHexWithWhite, MM_TO_PX } from '../utils/layoutEngine';

interface DocumentPreviewProps {
  settings: DocumentSettings;
  pages: PageData[];
  photos: Record<string, PhotoItem>;
  currentPageIndex: number;
  onSelectPage: (index: number) => void;
  onAddSheet?: () => void;
  onSelectPhoto?: (photoId: string) => void;
  onGoToUpload?: (pageIndex?: number) => void;
}

interface SinglePageSheetProps {
  settings: DocumentSettings;
  page: PageData;
  pageIndex: number;
  totalPages: number;
  photos: Record<string, PhotoItem>;
  scale: number;
  isPrint?: boolean;
  onSelectPhoto?: (photoId: string) => void;
  onEmptySlotClick?: () => void;
}

const SinglePageSheet: React.FC<SinglePageSheetProps> = ({
  settings,
  page,
  pageIndex,
  totalPages,
  photos,
  scale,
  isPrint = false,
  onSelectPhoto,
  onEmptySlotClick,
}) => {
  const layout = computePageLayout(settings, page, pageIndex);

  const pageWidthPx = layout.pageWidthMm * MM_TO_PX;
  const pageHeightPx = layout.pageHeightMm * MM_TO_PX;

  const borderCss =
    settings.borderEnabled && settings.borderThicknessMm > 0
      ? `${settings.borderThicknessMm}mm solid ${settings.borderColor}`
      : 'none';

  const visibleSlots = Array.from({ length: layout.slotsPerPage }, (_, i) => page.slots[i] ?? null);

  return (
    <div
      style={
        isPrint
          ? {
              width: `${layout.pageWidthMm}mm`,
              height: `${layout.pageHeightMm}mm`,
            }
          : {
              width: `${pageWidthPx * scale}px`,
              height: `${pageHeightPx * scale}px`,
            }
      }
      className={
        isPrint
          ? `print-page print-page-${layout.orientation} relative bg-white overflow-hidden`
          : 'relative shrink-0'
      }
    >
      <div
        className={
          isPrint
            ? 'bg-white'
            : 'origin-top-left bg-white shadow-[0_10px_35px_-5px_rgba(15,23,42,0.16)] ring-1 ring-slate-200'
        }
        style={{
          width: `${layout.pageWidthMm}mm`,
          height: `${layout.pageHeightMm}mm`,
          paddingTop: `${layout.margins.top}mm`,
          paddingBottom: `${layout.margins.bottom}mm`,
          paddingLeft: `${layout.effectiveLeftMm}mm`,
          paddingRight: `${layout.margins.right}mm`,
          transform: isPrint ? undefined : `scale(${scale})`,
          boxSizing: 'border-box',
          display: 'flex',
          flexDirection: 'column',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        {/* Visual Left Binding / Jilid Indicator (Screen Preview Only) */}
        {!isPrint && layout.bindingGutterMm > 0 && (
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              top: 0,
              bottom: 0,
              left: 0,
              width: `${layout.bindingGutterMm}mm`,
              backgroundColor: 'rgba(37, 99, 235, 0.045)',
              borderRight: '0.35mm dashed rgba(37, 99, 235, 0.35)',
              pointerEvents: 'none',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <span
              style={{
                writingMode: 'vertical-rl',
                transform: 'rotate(180deg)',
                fontSize: '7.5pt',
                letterSpacing: '0.12em',
                color: 'rgba(22, 58, 99, 0.45)',
                fontWeight: 600,
              }}
            >
              AREA JILID ({layout.bindingGutterMm} mm)
            </span>
          </div>
        )}

        {/* Document Title */}
        {layout.hasTitle && (() => {
          const softBorder = mixHexWithWhite(layout.titleBorderColor, 0.72);
          const isModern = layout.titleFrameStyle === 'modern';
          const isDouble = layout.titleFrameStyle === 'double';
          const isTopBottom = layout.titleFrameStyle === 'top-bottom';
          const isAccentLeft = layout.titleFrameStyle === 'accent-left';
          const isUnderline = layout.titleFrameStyle === 'underline';

          const commonTextStyle: React.CSSProperties = {
            fontFamily: `"${settings.titleFont}", Arial, sans-serif`,
            fontSize: `${settings.titleFontSizePt}pt`,
            fontWeight: settings.titleBold ? 700 : 400,
            fontStyle: settings.titleItalic ? 'italic' : 'normal',
            color: settings.titleColor,
            textAlign: settings.titleAlign,
            lineHeight: 1.32,
            letterSpacing: settings.titleBold ? '0.015em' : undefined,
            whiteSpace: 'pre-line',
            wordBreak: 'break-word',
          };

          if (isDouble) {
            return (
              <div
                style={{
                  marginBottom: `${layout.titleSpacingMm}mm`,
                  flexShrink: 0,
                  boxSizing: 'border-box',
                  minHeight: `${layout.titleHeightMm}mm`,
                  backgroundColor: layout.titleBgColor || 'transparent',
                  border: `0.55mm solid ${layout.titleBorderColor}`,
                  borderRadius: '0.8mm',
                  padding: '0.95mm',
                  display: 'flex',
                  flexDirection: 'column',
                }}
              >
                <div
                  style={{
                    ...commonTextStyle,
                    flex: 1,
                    border: `0.24mm solid ${layout.titleBorderColor}`,
                    borderRadius: '0.3mm',
                    padding: `${Math.max(2, layout.titlePaddingYmm - 1.2)}mm ${Math.max(3, layout.titlePaddingXmm - 1.2)}mm`,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'center',
                  }}
                >
                  {layout.resolvedTitle}
                </div>
              </div>
            );
          }

          return (
            <div
              style={{
                ...commonTextStyle,
                marginBottom: `${layout.titleSpacingMm}mm`,
                flexShrink: 0,
                boxSizing: 'border-box',
                minHeight: layout.hasTitleBox ? `${layout.titleHeightMm}mm` : undefined,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                backgroundColor: layout.titleBgColor || 'transparent',
                padding: layout.hasTitleBox
                  ? `${layout.titlePaddingYmm}mm ${layout.titlePaddingXmm}mm`
                  : '0',
                borderRadius: isModern
                  ? '2mm'
                  : isAccentLeft
                  ? '1.5mm'
                  : isUnderline
                  ? layout.titleBgColor
                    ? '1.6mm 1.6mm 0 0'
                    : undefined
                  : isTopBottom
                  ? undefined
                  : layout.titleBgColor
                  ? '2mm'
                  : undefined,
                border: isModern
                  ? `0.3mm solid ${softBorder}`
                  : isAccentLeft
                  ? `0.28mm solid ${softBorder}`
                  : undefined,
                borderTop: isModern
                  ? `1.4mm solid ${layout.titleBorderColor}`
                  : isTopBottom
                  ? `0.9mm solid ${layout.titleBorderColor}`
                  : isUnderline && layout.titleBgColor
                  ? `0.25mm solid ${softBorder}`
                  : undefined,
                borderRight: isUnderline && layout.titleBgColor ? `0.25mm solid ${softBorder}` : undefined,
                borderLeft: isAccentLeft
                  ? `1.8mm solid ${layout.titleBorderColor}`
                  : isUnderline && layout.titleBgColor
                  ? `0.25mm solid ${softBorder}`
                  : undefined,
                borderBottom: isUnderline
                  ? `1.0mm solid ${layout.titleBorderColor}`
                  : isTopBottom
                  ? `0.9mm solid ${layout.titleBorderColor}`
                  : undefined,
                boxShadow:
                  !isPrint && isModern
                    ? '0 2px 8px rgba(15, 23, 42, 0.06)'
                    : undefined,
              }}
            >
              {layout.resolvedTitle}
            </div>
          );
        })()}

        {/* Dynamic CSS Grid (auto-fit or exact fixed print size p × q) */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: layout.isFixedPhotoSize
              ? `repeat(${layout.cols}, ${layout.cellWidthMm}mm)`
              : `repeat(${layout.cols}, minmax(0, 1fr))`,
            gridTemplateRows: layout.isFixedPhotoSize
              ? `repeat(${layout.rows}, ${layout.cellHeightMm}mm)`
              : `repeat(${layout.rows}, minmax(0, 1fr))`,
            gap: `${layout.gapMm}mm`,
            width: `${layout.gridWidthMm}mm`,
            height: `${layout.gridHeightMm}mm`,
            marginLeft: layout.gridOffsetXmm > 0 ? `${layout.gridOffsetXmm}mm` : undefined,
            marginTop: layout.gridOffsetYmm > 0 ? `${layout.gridOffsetYmm}mm` : undefined,
            flexShrink: 0,
          }}
        >
          {visibleSlots.map((photoId, idx) => {
            const photo = photoId ? photos[photoId] : null;
            const effectiveFit = photo
              ? photo.fitMode === 'inherit'
                ? layout.photoFitMode
                : photo.fitMode
              : layout.photoFitMode;

            if (!photo) {
              const showEmpty = isPrint ? settings.showEmptySlotsOnExport : true;
              return (
                <div
                  key={idx}
                  onClick={() => !isPrint && onEmptySlotClick?.()}
                  title={!isPrint && onEmptySlotClick ? 'Klik untuk upload foto ke halaman ini' : undefined}
                  className={!isPrint && onEmptySlotClick ? 'transition hover:bg-blue-50/50 cursor-pointer' : undefined}
                  style={{
                    width: '100%',
                    height: '100%',
                    border:
                      isPrint && settings.showEmptySlotsOnExport
                        ? `0.3mm dashed ${settings.borderColor}`
                        : !isPrint
                        ? '1px dashed rgba(148,163,184,0.4)'
                        : 'none',
                    display: showEmpty ? 'flex' : 'block',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxSizing: 'border-box',
                  }}
                >
                  {!isPrint && (
                    <span className="text-[10pt] font-medium text-slate-300 select-none">
                      {idx + 1}
                    </span>
                  )}
                </div>
              );
            }

            const cellAspect = layout.cellWidthMm / Math.max(1, layout.cellHeightMm);
            const imgStyle = computeCanvaFrameImgStyle(photo, cellAspect, effectiveFit);
            const hasBorder = settings.borderEnabled && settings.borderThicknessMm > 0;
            const isQuarterTurn = photo.rotation === 90 || photo.rotation === 270;
            const rotW = isQuarterTurn ? photo.height : photo.width;
            const rotH = isQuarterTurn ? photo.width : photo.height;
            const imgAspect = rotW / Math.max(1, rotH);

            // In 'fit' mode, compute the snug box matching the displayed photo so border wraps all 4 photo edges
            let fitBoxW = 100;
            let fitBoxH = 100;
            if (effectiveFit === 'fit') {
              if (imgAspect > cellAspect) {
                fitBoxW = 100;
                fitBoxH = (cellAspect / imgAspect) * 100;
              } else {
                fitBoxH = 100;
                fitBoxW = (imgAspect / cellAspect) * 100;
              }
              fitBoxW = Math.min(100, fitBoxW * photo.zoom);
              fitBoxH = Math.min(100, fitBoxH * photo.zoom);
            }

            return (
              <div
                key={idx}
                onClick={() => !isPrint && onSelectPhoto?.(photo.id)}
                title={!isPrint ? `Klik untuk edit ${photo.name}` : undefined}
                style={{
                  position: 'relative',
                  width: '100%',
                  height: '100%',
                  backgroundColor: '#FFFFFF',
                  overflow: 'hidden',
                  cursor: isPrint ? 'default' : 'pointer',
                  boxSizing: 'border-box',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <img
                  src={photo.dataUrl}
                  alt={photo.name}
                  style={imgStyle as React.CSSProperties}
                />
                {hasBorder && (
                  <div
                    style={
                      effectiveFit === 'fit'
                        ? {
                            position: 'absolute',
                            width: `${fitBoxW}%`,
                            height: `${fitBoxH}%`,
                            border: borderCss,
                            boxSizing: 'border-box',
                            pointerEvents: 'none',
                            zIndex: 2,
                            transform: `translate(${photo.panX * 0.5}%, ${photo.panY * 0.5}%)`,
                          }
                        : {
                            position: 'absolute',
                            inset: 0,
                            border: borderCss,
                            boxSizing: 'border-box',
                            pointerEvents: 'none',
                            zIndex: 2,
                          }
                    }
                  />
                )}
              </div>
            );
          })}
        </div>

        {/* Optional Page Number Footer */}
        {settings.showPageNumbers && (
          <div
            style={{
              position: 'absolute',
              left: `${layout.effectiveLeftMm}mm`,
              right: `${layout.margins.right}mm`,
              bottom: `${Math.max(3, layout.margins.bottom * 0.35)}mm`,
              textAlign: 'center',
              fontFamily: `"${settings.titleFont}", Arial, sans-serif`,
              fontSize: '9pt',
              color: '#64748B',
            }}
          >
            Halaman {pageIndex + 1} dari {totalPages}
          </div>
        )}
      </div>
    </div>
  );
};

export const DocumentPreview: React.FC<DocumentPreviewProps> = ({
  settings,
  pages,
  photos,
  currentPageIndex,
  onSelectPage,
  onAddSheet,
  onSelectPhoto,
  onGoToUpload,
}) => {
  const viewportRef = useRef<HTMLDivElement>(null);
  const [viewMode, setViewMode] = useState<'single' | 'all'>('single');
  const [zoomMode, setZoomMode] = useState<'fit' | 'manual'>('fit');
  const [manualScale, setManualScale] = useState<number>(0.65);
  const [fitScale, setFitScale] = useState<number>(0.62);

  const totalUploadedPhotos = Object.keys(photos).length;
  const activePage = pages[currentPageIndex] || pages[0];
  const sampleLayout = computePageLayout(settings, activePage, currentPageIndex);

  useEffect(() => {
    const updateFit = () => {
      const el = viewportRef.current;
      if (!el) return;
      const availW = Math.max(240, el.clientWidth - 32);
      const availH = Math.max(260, el.clientHeight - 32);
      const pageWpx = sampleLayout.pageWidthMm * MM_TO_PX;
      const pageHpx = sampleLayout.pageHeightMm * MM_TO_PX;

      const scaleW = availW / pageWpx;
      const scaleH = availH / pageHpx;
      const best = viewMode === 'single' ? Math.min(scaleW, scaleH, 1.1) : Math.min(scaleW, 0.9);
      setFitScale(Math.max(0.22, Number(best.toFixed(3))));
    };

    updateFit();
    const ro = new ResizeObserver(updateFit);
    if (viewportRef.current) ro.observe(viewportRef.current);
    return () => ro.disconnect();
  }, [sampleLayout.pageWidthMm, sampleLayout.pageHeightMm, viewMode]);

  const effectiveScale = zoomMode === 'fit' ? fitScale : manualScale;

  const handleZoomOut = () => {
    const base = effectiveScale;
    setZoomMode('manual');
    setManualScale(Math.max(0.25, Number((base - 0.1).toFixed(2))));
  };

  const handleZoomIn = () => {
    const base = effectiveScale;
    setZoomMode('manual');
    setManualScale(Math.min(1.6, Number((base + 0.1).toFixed(2))));
  };

  return (
    <div className="flex h-full flex-col">
      {/* Preview Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={currentPageIndex <= 0}
            onClick={() => onSelectPage(currentPageIndex - 1)}
            title="Halaman Sebelumnya"
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-35"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="px-2 text-xs font-semibold text-slate-700 tabular-nums">
            Hal. {currentPageIndex + 1} / {pages.length}
            <span className="hidden sm:inline text-slate-400 font-normal">
              {' '}· {sampleLayout.cols}×{sampleLayout.rows}
              {sampleLayout.isFixedPhotoSize || sampleLayout.gridPreset === 'grid3'
                ? ` · ${sampleLayout.photoSizeLabel}`
                : ''}
              {' '}· {sampleLayout.orientation === 'landscape' ? 'Landscape' : 'Portrait'}
            </span>
          </span>
          <button
            type="button"
            disabled={currentPageIndex >= pages.length - 1}
            onClick={() => onSelectPage(currentPageIndex + 1)}
            title="Halaman Berikutnya"
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-35"
          >
            <ChevronRight className="h-4 w-4" />
          </button>

          {onAddSheet && (
            <button
              type="button"
              onClick={onAddSheet}
              title="Tambah Lembar Halaman Baru"
              className="ml-1 flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#163A63] px-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#102A4A]"
            >
              <FilePlus className="h-3.5 w-3.5" />
              <span>+ Tambah Lembar</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <div className="flex items-center rounded-lg bg-slate-100 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('single')}
              title="Lihat satu halaman"
              className={`flex min-h-[34px] items-center gap-1 rounded-md px-2.5 text-xs font-semibold transition ${
                viewMode === 'single' ? 'bg-white text-[#163A63] shadow-xs' : 'text-slate-600'
              }`}
            >
              <Square className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">1 Halaman</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('all')}
              title="Lihat semua halaman"
              className={`flex min-h-[34px] items-center gap-1 rounded-md px-2.5 text-xs font-semibold transition ${
                viewMode === 'all' ? 'bg-white text-[#163A63] shadow-xs' : 'text-slate-600'
              }`}
            >
              <Columns2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Semua</span>
            </button>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleZoomOut}
              title="Zoom Out"
              className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setZoomMode('fit')}
              title="Fit to Screen"
              className={`flex min-h-[38px] items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold tabular-nums transition ${
                zoomMode === 'fit'
                  ? 'border-[#2563EB] bg-[#2563EB]/10 text-[#163A63]'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Maximize2 className="h-3.5 w-3.5" />
              <span>{Math.round(effectiveScale * 100)}%</span>
            </button>
            <button
              type="button"
              onClick={handleZoomIn}
              title="Zoom In"
              className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      <div ref={viewportRef} className="flex-1 overflow-auto bg-[#E5E7EB] p-4 sm:p-6">
        <div className="mx-auto flex min-h-full w-fit flex-col items-center justify-start gap-5">
          {(sampleLayout.gridOverflowsWidth || sampleLayout.gridOverflowsHeight) && (
            <div className="flex w-full max-w-xl items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900 shadow-xs">
              <span>
                Ukuran foto <strong>{sampleLayout.photoSizeLabel}</strong> ({sampleLayout.cols}×{sampleLayout.rows}) melebihi area kertas saat ini. Kurangi jumlah foto, ganti orientasi/kertas, atau tekan <strong>Pas-kan Grid ke Kertas</strong> di pengaturan.
              </span>
            </div>
          )}
          {totalUploadedPhotos === 0 && (
            <div className="flex w-full max-w-xl flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-white px-4 py-3 shadow-xs">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-[#163A63]">
                  Mulai Cepat dalam 3 Langkah
                </p>
                <p className="mt-0.5 text-[11px] text-slate-600">
                  1. Upload Foto · 2. Atur Judul & Model Lembar · 3. Download Word / PDF
                </p>
              </div>
              {onGoToUpload && (
                <button
                  type="button"
                  onClick={() => onGoToUpload(currentPageIndex)}
                  className="flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#1D4ED8]"
                >
                  <ImagePlus className="h-3.5 w-3.5" />
                  <span>+ Upload Foto</span>
                </button>
              )}
            </div>
          )}

          {viewMode === 'single' ? (
            <SinglePageSheet
              settings={settings}
              page={activePage}
              pageIndex={currentPageIndex}
              totalPages={pages.length}
              photos={photos}
              scale={effectiveScale}
              onSelectPhoto={onSelectPhoto}
              onEmptySlotClick={onGoToUpload ? () => onGoToUpload(currentPageIndex) : undefined}
            />
          ) : (
            pages.map((p, idx) => (
              <div key={p.id} className="flex flex-col items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onSelectPage(idx);
                    setViewMode('single');
                  }}
                  className="text-xs font-semibold text-slate-600 hover:text-[#2563EB] tabular-nums"
                >
                  Halaman {idx + 1}
                </button>
                <SinglePageSheet
                  settings={settings}
                  page={p}
                  pageIndex={idx}
                  totalPages={pages.length}
                  photos={photos}
                  scale={effectiveScale}
                  onSelectPhoto={onSelectPhoto}
                  onEmptySlotClick={onGoToUpload ? () => onGoToUpload(idx) : undefined}
                />
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

export const PrintPagesRoot: React.FC<{
  settings: DocumentSettings;
  pages: PageData[];
  photos: Record<string, PhotoItem>;
  printPageIndices?: number[];
}> = ({ settings, pages, photos, printPageIndices }) => {
  const allowedSet = printPageIndices ? new Set(printPageIndices) : null;
  return (
    <div className="print-only-root">
      {pages.map((page, idx) => {
        if (allowedSet && !allowedSet.has(idx)) return null;
        return (
          <SinglePageSheet
            key={page.id}
            settings={settings}
            page={page}
            pageIndex={idx}
            totalPages={pages.length}
            photos={photos}
            scale={1}
            isPrint
          />
        );
      })}
    </div>
  );
};
