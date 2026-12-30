import React, { useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  AlertTriangle,
  Bold,
  BookOpen,
  ChevronDown,
  ChevronUp,
  FileText,
  Grid,
  Italic,
  Layout,
  Sliders,
  Type,
} from 'lucide-react';
import {
  BorderPreset,
  clampGridDimension,
  clampPhotoDimensionMm,
  DocumentSettings as DocumentSettingsType,
  getGridShortLabel,
  GRID_PRESETS,
  GridPreset,
  MarginPreset,
  Orientation,
  PAPER_DIMENSIONS_MM,
  PageData,
  PaperSizeId,
  PHOTO_SIZE_PRESETS,
  PhotoFitMode,
  PhotoSizeOrientation,
  PhotoSizePreset,
  QUICK_CUSTOM_GRIDS,
  TextAlign,
  TitleFontFamily,
  TitleFrameStyle,
  TitleMode,
} from '../types/document';
import {
  computePageLayout,
  resolvePageConfig,
  sanitizeFileName,
  validateMargins,
} from '../utils/layoutEngine';

interface DocumentSettingsProps {
  settings: DocumentSettingsType;
  activePage?: PageData;
  activePageIndex: number;
  totalPages: number;
  onChange: (patch: Partial<DocumentSettingsType>) => void;
  onChangeGridPreset: (preset: GridPreset) => void;
  onChangeCustomGrid: (cols: number, rows: number) => void;
  onChangePhotoSize: (patch: {
    photoSizePreset?: PhotoSizePreset;
    photoSizeOrientation?: PhotoSizeOrientation;
    customPhotoWidthMm?: number;
    customPhotoHeightMm?: number;
  }) => void;
  onChangeOrientation: (orientation: Orientation) => void;
  onChangePhotoFitMode: (mode: PhotoFitMode) => void;
  onApplyLayoutToAllPages: () => void;
}

type SectionKey = 'title' | 'sheet' | 'paper' | 'frame' | 'filename';

const FONT_OPTIONS: TitleFontFamily[] = ['Arial', 'Times New Roman', 'Calibri', 'Georgia', 'Verdana'];
const COLOR_SWATCHES = ['#000000', '#163A63', '#14532D', '#FFFFFF', '#2563EB', '#16A34A', '#B91C1C'];
const TITLE_BG_SWATCHES = ['#FFFFFF', '#EFF6FF', '#F0FDF4', '#FEFCE8', '#F1F5F9', '#163A63', '#14532D', '#2563EB'];
const TITLE_BORDER_SWATCHES = ['#2563EB', '#163A63', '#16A34A', '#64748B', '#D97706', '#0F172A'];
const DARK_BG_COLORS = new Set(['#163A63', '#14532D', '#2563EB', '#16A34A', '#0F172A', '#1E293B']);
const DARK_TEXT_COLORS = new Set(['#000000', '#163A63', '#14532D', '#1E293B']);

const TITLE_THEME_PRESETS: {
  label: string;
  frame: TitleFrameStyle;
  bg: string;
  border: string;
  text: string;
}[] = [
  { label: 'Biru Instansi', frame: 'modern', bg: '#EFF6FF', border: '#2563EB', text: '#163A63' },
  { label: 'Resmi Klasik', frame: 'double', bg: '#FFFFFF', border: '#163A63', text: '#163A63' },
  { label: 'Hijau Sekolah', frame: 'modern', bg: '#F0FDF4', border: '#16A34A', text: '#14532D' },
  { label: 'Elegan Gelap', frame: 'top-bottom', bg: '#163A63', border: '#D97706', text: '#FFFFFF' },
  { label: 'Minimalis', frame: 'underline', bg: '', border: '#2563EB', text: '#163A63' },
];

const TITLE_FRAME_OPTIONS: { id: TitleFrameStyle; label: string }[] = [
  { id: 'none', label: 'Polos' },
  { id: 'modern', label: 'Banner Modern' },
  { id: 'double', label: 'Bingkai Resmi' },
  { id: 'top-bottom', label: 'Atas & Bawah' },
  { id: 'accent-left', label: 'Aksen Samping' },
  { id: 'underline', label: 'Garis Bawah' },
];

export const DocumentSettings: React.FC<DocumentSettingsProps> = ({
  settings,
  activePage,
  activePageIndex,
  totalPages,
  onChange,
  onChangeGridPreset,
  onChangeCustomGrid,
  onChangePhotoSize,
  onChangeOrientation,
  onChangePhotoFitMode,
  onApplyLayoutToAllPages,
}) => {
  const [sizeUnit, setSizeUnit] = useState<'cm' | 'mm'>('cm');
  const [openSections, setOpenSections] = useState<Record<SectionKey, boolean>>({
    title: true,
    sheet: true,
    paper: false,
    frame: false,
    filename: false,
  });

  const toggleSection = (key: SectionKey) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const activeConfig = resolvePageConfig(settings, activePage);
  const marginValidation = validateMargins(settings, activePage);
  const totalLeftMm = (settings.margins.left || 0) + (settings.bindingGutterMm || 0);

  const handleMarginPreset = (preset: MarginPreset) => {
    if (preset === 'normal') {
      onChange({
        marginPreset: 'normal',
        margins: { top: 15, bottom: 15, left: 15, right: 15 },
      });
    } else if (preset === 'narrow') {
      onChange({
        marginPreset: 'narrow',
        margins: { top: 8, bottom: 8, left: 8, right: 8 },
      });
    } else {
      onChange({ marginPreset: 'custom' });
    }
  };

  const handleManualMargin = (side: 'top' | 'bottom' | 'left' | 'right', value: string) => {
    const num = Math.max(0, Math.min(80, Number(value) || 0));
    onChange({
      marginPreset: 'custom',
      margins: {
        ...settings.margins,
        [side]: num,
      },
    });
  };

  const handleBorderPreset = (preset: BorderPreset) => {
    if (preset === 'none') {
      onChange({
        borderPreset: 'none',
        borderEnabled: false,
        borderThicknessMm: 0,
      });
    } else if (preset === 'thin') {
      onChange({
        borderPreset: 'thin',
        borderEnabled: true,
        borderThicknessMm: 0.3,
      });
    } else if (preset === 'medium') {
      onChange({
        borderPreset: 'medium',
        borderEnabled: true,
        borderThicknessMm: 0.7,
      });
    } else {
      onChange({
        borderPreset: 'full',
        borderEnabled: true,
        borderThicknessMm: 1.4,
        borderColor: settings.borderColor === '#9CA3AF' ? '#163A63' : settings.borderColor,
      });
    }
  };

  const titleSummary =
    settings.titleMode === 'none'
      ? 'Tanpa judul'
      : settings.titleMode === 'per-page'
      ? 'Judul berbeda tiap halaman'
      : settings.titleText.trim() || 'Judul belum diisi';

  const activeLayout = computePageLayout(
    settings,
    activePage || {
      id: 'tmp',
      customTitle: '',
      slots: [],
    },
    activePageIndex
  );

  const sheetSummary = `${getGridShortLabel(
    activeConfig.gridPreset,
    activeConfig.cols,
    activeConfig.rows
  )}${
    activeConfig.photoSizePreset !== 'auto'
      ? ` · ${PHOTO_SIZE_PRESETS[activeConfig.photoSizePreset].shortLabel}`
      : ''
  } · ${activeConfig.orientation === 'landscape' ? 'Landscape' : 'Portrait'}`;

  const marginLabel =
    settings.marginPreset === 'normal'
      ? 'Normal'
      : settings.marginPreset === 'narrow'
      ? 'Sempit'
      : 'Kustom';

  const paperSummary = `${PAPER_DIMENSIONS_MM[settings.paperSize].label} · Margin ${marginLabel}${
    settings.bindingGutterMm > 0 ? ` · Jilid ${settings.bindingGutterMm} mm` : ''
  }`;

  const borderLabel =
    !settings.borderEnabled || settings.borderPreset === 'none'
      ? 'Tanpa Bingkai'
      : settings.borderPreset === 'full'
      ? `Bingkai Full ${settings.borderThicknessMm} mm`
      : `Bingkai ${settings.borderThicknessMm} mm`;

  const frameSummary = `${
    activeConfig.photoFitMode === 'fit' ? 'Utuh (FIT)' : 'Full Frame'
  } · ${borderLabel}`;

  const fileSummary = `${sanitizeFileName(settings.fileName)}.docx / .pdf`;

  return (
    <div className="space-y-2.5">
      {/* 1. Judul Dokumen */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <button
          type="button"
          onClick={() => toggleSection('title')}
          className="flex min-h-[52px] w-full items-center justify-between gap-2.5 px-3.5 py-2.5 text-left transition hover:bg-slate-50"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#163A63]/10 text-[#163A63]">
              <Type className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#163A63]">1. Judul Dokumen</p>
              <p className="truncate text-[11px] text-slate-500">{titleSummary}</p>
            </div>
          </div>
          {openSections.title ? (
            <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" />
          ) : (
            <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
          )}
        </button>

        {openSections.title && (
          <div className="space-y-3 border-t border-slate-100 p-3.5">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Tampilan Judul per Halaman
              </label>
              <select
                value={settings.titleMode}
                onChange={(e) => onChange({ titleMode: e.target.value as TitleMode })}
                className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-[#2563EB] focus:outline-none focus:ring-1 focus:ring-[#2563EB]"
              >
                <option value="all">Judul di semua halaman</option>
                <option value="first">Judul hanya halaman pertama</option>
                <option value="per-page">Judul berbeda setiap halaman</option>
                <option value="none">Tanpa judul</option>
              </select>
            </div>

            {settings.titleMode !== 'none' && settings.titleMode !== 'per-page' && (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Masukkan Judul Dokumentasi
                </label>
                <textarea
                  rows={2}
                  value={settings.titleText}
                  onChange={(e) => onChange({ titleText: e.target.value })}
                  placeholder="Contoh: DOKUMENTASI KEGIATAN PEMBELAJARAN"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-[#2563EB] focus:outline-none focus:ring-1 focus:ring-[#2563EB]"
                />
                {!settings.titleText.trim() && (
                  <p className="mt-1 text-[11px] text-amber-700">
                    Judul masih kosong. Isi judul atau pilih "Tanpa judul".
                  </p>
                )}
              </div>
            )}

            {settings.titleMode === 'per-page' && (
              <p className="rounded-lg bg-blue-50 p-2.5 text-[11px] text-[#163A63]">
                Mode judul berbeda aktif. Edit judul masing-masing halaman di tab <strong>Halaman</strong>.
              </p>
            )}

            {settings.titleMode !== 'none' && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] text-slate-500">Jenis Font</label>
                    <select
                      value={settings.titleFont}
                      onChange={(e) => onChange({ titleFont: e.target.value as TitleFontFamily })}
                      className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800"
                    >
                      {FONT_OPTIONS.map((f) => (
                        <option key={f} value={f}>
                          {f}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-slate-500">
                      Ukuran ({settings.titleFontSizePt} pt)
                    </label>
                    <input
                      type="number"
                      min={10}
                      max={32}
                      value={settings.titleFontSizePt}
                      onChange={(e) =>
                        onChange({ titleFontSizePt: Math.min(32, Math.max(10, Number(e.target.value) || 16)) })
                      }
                      className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800 tabular-nums"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onChange({ titleBold: !settings.titleBold })}
                      title="Tebal (Bold)"
                      className={`flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border text-xs font-bold transition ${
                        settings.titleBold
                          ? 'border-[#2563EB] bg-[#2563EB] text-white'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <Bold className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onChange({ titleItalic: !settings.titleItalic })}
                      title="Miring (Italic)"
                      className={`flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border text-xs transition ${
                        settings.titleItalic
                          ? 'border-[#2563EB] bg-[#2563EB] text-white'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <Italic className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                    {([
                      { align: 'left', Icon: AlignLeft, label: 'Kiri' },
                      { align: 'center', Icon: AlignCenter, label: 'Tengah' },
                      { align: 'right', Icon: AlignRight, label: 'Kanan' },
                    ] as { align: TextAlign; Icon: React.FC<{ className?: string }>; label: string }[]).map(
                      ({ align, Icon, label }) => (
                        <button
                          key={align}
                          type="button"
                          onClick={() => onChange({ titleAlign: align })}
                          title={`Rata ${label}`}
                          className={`flex min-h-[34px] min-w-[36px] items-center justify-center rounded-md transition ${
                            settings.titleAlign === align
                              ? 'bg-white text-[#163A63] shadow-sm'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <Icon className="h-4 w-4" />
                        </button>
                      )
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-slate-600">Warna Teks</span>
                  <div className="flex flex-wrap items-center justify-end gap-1.5">
                    {COLOR_SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => onChange({ titleColor: hex })}
                        aria-label={`Warna teks ${hex}`}
                        className={`h-7 w-7 rounded-full border transition ${
                          settings.titleColor.toLowerCase() === hex.toLowerCase()
                            ? 'scale-110 ring-2 ring-[#2563EB] ring-offset-1'
                            : 'border-slate-300'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                    <input
                      type="color"
                      value={settings.titleColor}
                      onChange={(e) => onChange({ titleColor: e.target.value })}
                      className="h-7 w-8 cursor-pointer rounded border border-slate-300 bg-white p-0.5"
                      title="Pilih warna teks kustom"
                    />
                  </div>
                </div>

                {/* Bingkai Modern & Background Judul */}
                <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
                  <div>
                    <label className="mb-1.5 block text-[11px] font-semibold text-slate-600">
                      Tema Cepat (1 Klik)
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {TITLE_THEME_PRESETS.map((preset) => {
                        const isActive =
                          (settings.titleFrameStyle || 'none') === preset.frame &&
                          (settings.titleBgColor || '').toUpperCase() === preset.bg.toUpperCase() &&
                          (settings.titleBorderColor || '').toUpperCase() === preset.border.toUpperCase();
                        return (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() =>
                              onChange({
                                titleFrameStyle: preset.frame,
                                titleBgColor: preset.bg,
                                titleBorderColor: preset.border,
                                titleColor: preset.text,
                              })
                            }
                            className={`flex min-h-[30px] items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                              isActive
                                ? 'border-[#2563EB] bg-white text-[#163A63] ring-1 ring-[#2563EB]'
                                : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                            }`}
                          >
                            <span
                              aria-hidden="true"
                              className="h-3 w-3 shrink-0 rounded-full border border-slate-300"
                              style={{
                                backgroundColor: preset.bg || '#FFFFFF',
                                boxShadow: `inset 0 0 0 2px ${preset.border}`,
                              }}
                            />
                            <span>{preset.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-[11px] font-semibold text-slate-600">
                      Model Bingkai Judul
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {TITLE_FRAME_OPTIONS.map((opt) => {
                        const frameStyle = settings.titleFrameStyle || 'none';
                        const borderCol = settings.titleBorderColor || '#2563EB';
                        const active = frameStyle === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => onChange({ titleFrameStyle: opt.id })}
                            className={`flex min-h-[40px] items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs font-semibold transition ${
                              active
                                ? 'border-[#2563EB] bg-white text-[#163A63] ring-1 ring-[#2563EB]'
                                : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                            }`}
                          >
                            <span
                              aria-hidden="true"
                              className="relative flex h-5 w-7 shrink-0 items-center justify-center rounded-[3px]"
                              style={{
                                backgroundColor: settings.titleBgColor || '#F8FAFC',
                                border:
                                  opt.id === 'modern'
                                    ? '1px solid #CBD5E1'
                                    : opt.id === 'double'
                                    ? `2px solid ${borderCol}`
                                    : opt.id === 'accent-left'
                                    ? '1px solid #CBD5E1'
                                    : opt.id === 'none'
                                    ? '1px dashed #CBD5E1'
                                    : 'none',
                                borderTop:
                                  opt.id === 'modern'
                                    ? `3px solid ${borderCol}`
                                    : opt.id === 'top-bottom'
                                    ? `2px solid ${borderCol}`
                                    : undefined,
                                borderLeft:
                                  opt.id === 'accent-left'
                                    ? `3.5px solid ${borderCol}`
                                    : undefined,
                                borderBottom:
                                  opt.id === 'underline' || opt.id === 'top-bottom'
                                    ? `2px solid ${borderCol}`
                                    : undefined,
                              }}
                            >
                              {opt.id === 'double' && (
                                <span
                                  className="h-3 w-5 rounded-[1px]"
                                  style={{ border: `1px solid ${borderCol}` }}
                                />
                              )}
                            </span>
                            <span className="truncate">{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-slate-600">Warna Background Judul</span>
                      {settings.titleBgColor && (
                        <button
                          type="button"
                          onClick={() => {
                            const nextText =
                              (settings.titleColor || '').toUpperCase() === '#FFFFFF' ? '#163A63' : settings.titleColor;
                            onChange({ titleBgColor: '', titleColor: nextText });
                          }}
                          className="text-[11px] font-semibold text-slate-500 hover:text-slate-800"
                        >
                          Hapus warna
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const nextText =
                            (settings.titleColor || '').toUpperCase() === '#FFFFFF' ? '#163A63' : settings.titleColor;
                          onChange({ titleBgColor: '', titleColor: nextText });
                        }}
                        title="Tanpa Background"
                        aria-label="Tanpa Background"
                        className={`relative flex h-7 w-7 items-center justify-center rounded-full border bg-white text-[10px] font-bold text-slate-400 transition ${
                          !settings.titleBgColor
                            ? 'scale-110 border-[#2563EB] text-[#2563EB] ring-2 ring-[#2563EB] ring-offset-1'
                            : 'border-slate-300'
                        }`}
                      >
                        ✕
                      </button>
                      {TITLE_BG_SWATCHES.map((hex) => {
                        const active = (settings.titleBgColor || '').toUpperCase() === hex.toUpperCase();
                        return (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => {
                              const isDarkBg = DARK_BG_COLORS.has(hex.toUpperCase());
                              const isDarkText = DARK_TEXT_COLORS.has((settings.titleColor || '').toUpperCase());
                              const nextTextColor = isDarkBg
                                ? isDarkText
                                  ? '#FFFFFF'
                                  : settings.titleColor
                                : (settings.titleColor || '').toUpperCase() === '#FFFFFF'
                                ? '#163A63'
                                : settings.titleColor;
                              onChange({ titleBgColor: hex, titleColor: nextTextColor });
                            }}
                            aria-label={`Background ${hex}`}
                            className={`h-7 w-7 rounded-full border transition ${
                              active ? 'scale-110 ring-2 ring-[#2563EB] ring-offset-1' : 'border-slate-300'
                            }`}
                            style={{ backgroundColor: hex }}
                          />
                        );
                      })}
                      <input
                        type="color"
                        value={settings.titleBgColor || '#EFF6FF'}
                        onChange={(e) => onChange({ titleBgColor: e.target.value.toUpperCase() })}
                        className="h-7 w-8 cursor-pointer rounded border border-slate-300 bg-white p-0.5"
                        title="Pilih warna background kustom"
                      />
                    </div>
                  </div>

                  {(settings.titleFrameStyle || 'none') !== 'none' && (
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="text-[11px] font-semibold text-slate-600">Warna Bingkai</span>
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        {TITLE_BORDER_SWATCHES.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => onChange({ titleBorderColor: hex })}
                            aria-label={`Warna bingkai ${hex}`}
                            className={`h-6 w-6 rounded-full border transition ${
                              (settings.titleBorderColor || '#2563EB').toUpperCase() === hex.toUpperCase()
                                ? 'scale-110 ring-2 ring-[#2563EB] ring-offset-1'
                                : 'border-slate-300'
                            }`}
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                        <input
                          type="color"
                          value={settings.titleBorderColor || '#2563EB'}
                          onChange={(e) => onChange({ titleBorderColor: e.target.value.toUpperCase() })}
                          className="h-6 w-7 cursor-pointer rounded border border-slate-300 bg-white p-0.5"
                          title="Pilih warna bingkai kustom"
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500">
                    <span>Jarak Judul dengan Foto</span>
                    <span className="font-semibold text-slate-700 tabular-nums">
                      {settings.titleSpacingMm} mm
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={20}
                    step={1}
                    value={settings.titleSpacingMm}
                    onChange={(e) => onChange({ titleSpacingMm: Number(e.target.value) })}
                    className="w-full accent-[#2563EB]"
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* 2. Model Lembar & Orientasi */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <button
          type="button"
          onClick={() => toggleSection('sheet')}
          className="flex min-h-[52px] w-full items-center justify-between gap-2.5 px-3.5 py-2.5 text-left transition hover:bg-slate-50"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#2563EB]/10 text-[#2563EB]">
              <Grid className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#163A63]">
                2. Jumlah, Ukuran Foto & Orientasi
                {totalPages > 1 ? ` (Hal. ${activePageIndex + 1})` : ''}
              </p>
              <p className="truncate text-[11px] text-slate-500 tabular-nums">{sheetSummary}</p>
            </div>
          </div>
          {openSections.sheet ? (
            <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" />
          ) : (
            <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
          )}
        </button>

        {openSections.sheet && (
          <div className="space-y-3 border-t border-slate-100 p-3.5">
            {/* Grid Preset Cards */}
            <div className="grid grid-cols-1 gap-2">
              {(['grid16', 'grid8', 'grid3'] as const).map((presetKey) => {
                const info = GRID_PRESETS[presetKey];
                const active = activeConfig.gridPreset === presetKey;
                return (
                  <button
                    key={presetKey}
                    type="button"
                    onClick={() => onChangeGridPreset(presetKey)}
                    className={`flex min-h-[50px] items-center gap-3 rounded-xl border px-3 py-2 text-left transition ${
                      active
                        ? 'border-[#2563EB] bg-[#2563EB]/5 text-[#163A63] ring-1 ring-[#2563EB]'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <div
                      className={`grid shrink-0 gap-0.5 rounded border p-1 ${
                        presetKey === 'grid8'
                          ? 'h-8 w-10 grid-cols-2'
                          : presetKey === 'grid3'
                          ? 'h-9 w-8 grid-cols-1'
                          : 'h-9 w-8 grid-cols-4'
                      } ${active ? 'border-[#2563EB] bg-white' : 'border-slate-300 bg-slate-50'}`}
                    >
                      {Array.from({ length: info.slotsPerPage }).map((_, i) => (
                        <span
                          key={i}
                          className={`rounded-[1px] ${active ? 'bg-[#2563EB]' : 'bg-slate-400'}`}
                        />
                      ))}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold">{info.label}</p>
                      <p className="text-[11px] text-slate-500">{info.description}</p>
                    </div>
                  </button>
                );
              })}

              {/* Custom p x q card */}
              <button
                type="button"
                onClick={() => {
                  if (activeConfig.gridPreset !== 'custom') {
                    onChangeCustomGrid(activeConfig.cols, activeConfig.rows);
                  }
                }}
                className={`flex min-h-[50px] items-center gap-3 rounded-xl border px-3 py-2 text-left transition ${
                  activeConfig.gridPreset === 'custom'
                    ? 'border-[#2563EB] bg-[#2563EB]/5 text-[#163A63] ring-1 ring-[#2563EB]'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                }`}
              >
                <div
                  className={`grid h-9 w-9 shrink-0 gap-0.5 rounded border p-1 ${
                    activeConfig.gridPreset === 'custom'
                      ? 'border-[#2563EB] bg-white'
                      : 'border-slate-300 bg-slate-50'
                  }`}
                  style={{
                    gridTemplateColumns: `repeat(${Math.min(4, activeConfig.cols)}, minmax(0, 1fr))`,
                    gridTemplateRows: `repeat(${Math.min(4, activeConfig.rows)}, minmax(0, 1fr))`,
                  }}
                >
                  {Array.from({
                    length: Math.min(4, activeConfig.cols) * Math.min(4, activeConfig.rows),
                  }).map((_, i) => (
                    <span
                      key={i}
                      className={`rounded-[1px] ${
                        activeConfig.gridPreset === 'custom' ? 'bg-[#2563EB]' : 'bg-slate-400'
                      }`}
                    />
                  ))}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold">
                    Atur Sendiri / Custom ({activeConfig.cols * activeConfig.rows} Foto ·{' '}
                    {activeConfig.cols}×{activeConfig.rows})
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Bebas pilih 1×2, 1×3, 3×3 hingga p×q (maks. 10×10)
                  </p>
                </div>
              </button>
            </div>

            {/* Custom p × q Controls */}
            {activeConfig.gridPreset === 'custom' && (
              <div className="space-y-2.5 rounded-xl border border-blue-200/80 bg-blue-50/40 p-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                      Kolom (p)
                    </label>
                    <div className="flex items-center rounded-lg border border-slate-300 bg-white overflow-hidden">
                      <button
                        type="button"
                        onClick={() =>
                          onChangeCustomGrid(
                            clampGridDimension(activeConfig.cols - 1, 1),
                            activeConfig.rows
                          )
                        }
                        className="flex h-9 w-8 items-center justify-center text-sm font-bold text-slate-600 hover:bg-slate-100"
                        aria-label="Kurangi kolom"
                      >
                        −
                      </button>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        value={activeConfig.cols}
                        onChange={(e) =>
                          onChangeCustomGrid(
                            clampGridDimension(Number(e.target.value), 1),
                            activeConfig.rows
                          )
                        }
                        className="h-9 w-full border-x border-slate-200 text-center text-xs font-bold text-[#163A63] tabular-nums focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onChangeCustomGrid(
                            clampGridDimension(activeConfig.cols + 1, 1),
                            activeConfig.rows
                          )
                        }
                        className="flex h-9 w-8 items-center justify-center text-sm font-bold text-slate-600 hover:bg-slate-100"
                        aria-label="Tambah kolom"
                      >
                        +
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                      Baris (q)
                    </label>
                    <div className="flex items-center rounded-lg border border-slate-300 bg-white overflow-hidden">
                      <button
                        type="button"
                        onClick={() =>
                          onChangeCustomGrid(
                            activeConfig.cols,
                            clampGridDimension(activeConfig.rows - 1, 1)
                          )
                        }
                        className="flex h-9 w-8 items-center justify-center text-sm font-bold text-slate-600 hover:bg-slate-100"
                        aria-label="Kurangi baris"
                      >
                        −
                      </button>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        value={activeConfig.rows}
                        onChange={(e) =>
                          onChangeCustomGrid(
                            activeConfig.cols,
                            clampGridDimension(Number(e.target.value), 1)
                          )
                        }
                        className="h-9 w-full border-x border-slate-200 text-center text-xs font-bold text-[#163A63] tabular-nums focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onChangeCustomGrid(
                            activeConfig.cols,
                            clampGridDimension(activeConfig.rows + 1, 1)
                          )
                        }
                        className="flex h-9 w-8 items-center justify-center text-sm font-bold text-slate-600 hover:bg-slate-100"
                        aria-label="Tambah baris"
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>

                <div>
                  <span className="mb-1 block text-[11px] font-semibold text-slate-600">
                    Pilihan Cepat Jumlah Foto ({activeConfig.cols * activeConfig.rows} slot)
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_CUSTOM_GRIDS.map((item) => {
                      const isMatch =
                        activeConfig.cols === item.cols && activeConfig.rows === item.rows;
                      return (
                        <button
                          key={item.label}
                          type="button"
                          onClick={() => onChangeCustomGrid(item.cols, item.rows)}
                          className={`min-h-[30px] rounded-md border px-2 text-[11px] font-semibold tabular-nums transition ${
                            isMatch
                              ? 'border-[#2563EB] bg-[#2563EB] text-white'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-[#2563EB]'
                          }`}
                        >
                          {item.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* Ukuran Foto Cetak (3R, 4R, 5R, Pas Foto, Custom) */}
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-bold text-[#163A63]">
                  Ukuran Cetak Foto
                </label>
                {activeConfig.photoSizePreset !== 'auto' && (
                  <span className="text-[11px] font-semibold text-[#2563EB] tabular-nums">
                    {(activeLayout.cellWidthMm / 10).toFixed(1).replace(/\.0$/, '')}×
                    {(activeLayout.cellHeightMm / 10).toFixed(1).replace(/\.0$/, '')} cm
                  </span>
                )}
              </div>

              <select
                value={activeConfig.photoSizePreset}
                onChange={(e) =>
                  onChangePhotoSize({ photoSizePreset: e.target.value as PhotoSizePreset })
                }
                className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800 focus:border-[#2563EB] focus:outline-none focus:ring-1 focus:ring-[#2563EB]"
              >
                <option value="auto">Otomatis (Penuhi area kertas)</option>
                <optgroup label="Pas Foto">
                  <option value="pas2x3">Pas Foto 2×3 cm (20 × 30 mm)</option>
                  <option value="pas3x4">Pas Foto 3×4 cm (30 × 40 mm)</option>
                  <option value="pas4x6">Pas Foto 4×6 cm (40 × 60 mm)</option>
                </optgroup>
                <optgroup label="Ukuran Standar Cetak (R)">
                  <option value="2R">2R — 6 × 9 cm (60 × 90 mm)</option>
                  <option value="3R">3R — 8,9 × 12,7 cm (89 × 127 mm)</option>
                  <option value="4R">4R — 10,2 × 15,2 cm (102 × 152 mm)</option>
                  <option value="5R">5R — 12,7 × 17,8 cm (127 × 178 mm)</option>
                  <option value="6R">6R — 15,2 × 20,3 cm (152 × 203 mm)</option>
                  <option value="8R">8R — 20,3 × 25,4 cm (203 × 254 mm)</option>
                </optgroup>
                <optgroup label="Bebas">
                  <option value="custom">Ukuran Sendiri (Custom)</option>
                </optgroup>
              </select>

              {activeConfig.photoSizePreset !== 'auto' &&
                activeConfig.photoSizePreset !== 'custom' && (
                  <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-200/70 p-0.5">
                    {(['portrait', 'landscape'] as PhotoSizeOrientation[]).map((ori) => (
                      <button
                        key={ori}
                        type="button"
                        onClick={() => onChangePhotoSize({ photoSizeOrientation: ori })}
                        className={`min-h-[32px] rounded-md px-2 text-[11px] font-semibold transition ${
                          activeConfig.photoSizeOrientation === ori
                            ? 'bg-white text-[#163A63] shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {ori === 'portrait' ? 'Foto Tegak' : 'Foto Mendatar'}
                      </button>
                    ))}
                  </div>
                )}

              {activeConfig.photoSizePreset === 'custom' && (
                <div className="space-y-2 pt-0.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-slate-600">Satuan Ukuran</span>
                    <div className="flex rounded-md bg-slate-200/70 p-0.5">
                      {(['cm', 'mm'] as const).map((unit) => (
                        <button
                          key={unit}
                          type="button"
                          onClick={() => setSizeUnit(unit)}
                          className={`rounded px-2 py-0.5 text-[11px] font-bold uppercase transition ${
                            sizeUnit === unit
                              ? 'bg-white text-[#163A63] shadow-xs'
                              : 'text-slate-600'
                          }`}
                        >
                          {unit}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="mb-1 block text-[11px] text-slate-500">
                        Lebar ({sizeUnit})
                      </span>
                      <input
                        type="number"
                        min={sizeUnit === 'cm' ? 1 : 10}
                        max={sizeUnit === 'cm' ? 35 : 350}
                        step={sizeUnit === 'cm' ? 0.1 : 1}
                        value={
                          sizeUnit === 'cm'
                            ? Number((activeConfig.customPhotoWidthMm / 10).toFixed(1))
                            : activeConfig.customPhotoWidthMm
                        }
                        onChange={(e) => {
                          const raw = Number(e.target.value) || 0;
                          const mm = sizeUnit === 'cm' ? raw * 10 : raw;
                          onChangePhotoSize({
                            photoSizePreset: 'custom',
                            customPhotoWidthMm: clampPhotoDimensionMm(mm, 89),
                          });
                        }}
                        className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-800 tabular-nums"
                      />
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-[11px] text-slate-500">
                        Tinggi ({sizeUnit})
                      </span>
                      <input
                        type="number"
                        min={sizeUnit === 'cm' ? 1 : 10}
                        max={sizeUnit === 'cm' ? 35 : 350}
                        step={sizeUnit === 'cm' ? 0.1 : 1}
                        value={
                          sizeUnit === 'cm'
                            ? Number((activeConfig.customPhotoHeightMm / 10).toFixed(1))
                            : activeConfig.customPhotoHeightMm
                        }
                        onChange={(e) => {
                          const raw = Number(e.target.value) || 0;
                          const mm = sizeUnit === 'cm' ? raw * 10 : raw;
                          onChangePhotoSize({
                            photoSizePreset: 'custom',
                            customPhotoHeightMm: clampPhotoDimensionMm(mm, 127),
                          });
                        }}
                        className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-800 tabular-nums"
                      />
                    </label>
                  </div>
                  <p className="text-[10px] text-slate-500 tabular-nums">
                    Ukuran cetak: {activeConfig.customPhotoWidthMm} ×{' '}
                    {activeConfig.customPhotoHeightMm} mm
                  </p>
                </div>
              )}

              {activeLayout.isFixedPhotoSize && (
                <div className="space-y-1.5 border-t border-slate-200 pt-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-600">Kapasitas kertas ini</span>
                    <span className="font-bold text-[#163A63] tabular-nums">
                      Maks {activeLayout.maxFitCols}×{activeLayout.maxFitRows} (
                      {activeLayout.maxFitCols * activeLayout.maxFitRows} foto)
                    </span>
                  </div>
                  {(activeLayout.gridOverflowsWidth || activeLayout.gridOverflowsHeight) && (
                    <div className="flex items-start gap-1.5 rounded-lg border border-amber-300 bg-amber-50 p-2 text-[11px] text-amber-800">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>
                        Susunan {activeConfig.cols}×{activeConfig.rows} melebihi kertas. Klik tombol di bawah atau ganti ke Landscape / F4.
                      </span>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      onChangeCustomGrid(activeLayout.maxFitCols, activeLayout.maxFitRows)
                    }
                    className="flex min-h-[34px] w-full items-center justify-center rounded-lg border border-blue-200 bg-white px-2.5 text-[11px] font-bold text-[#2563EB] hover:bg-blue-50"
                  >
                    Pas-kan Grid ke Kertas ({activeLayout.maxFitCols}×{activeLayout.maxFitRows})
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-600">Orientasi Kertas</label>
              <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-slate-100 p-1">
                {(['portrait', 'landscape'] as Orientation[]).map((orient) => {
                  const active = activeConfig.orientation === orient;
                  return (
                    <button
                      key={orient}
                      type="button"
                      onClick={() => onChangeOrientation(orient)}
                      className={`min-h-[38px] rounded-md px-3 py-1.5 text-xs font-semibold capitalize transition ${
                        active ? 'bg-white text-[#163A63] shadow-sm' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {orient === 'portrait' ? 'Portrait (Tegak)' : 'Landscape (Mendatar)'}
                    </button>
                  );
                })}
              </div>
            </div>

            {totalPages > 1 && (
              <button
                type="button"
                onClick={onApplyLayoutToAllPages}
                className="flex min-h-[38px] w-full items-center justify-center rounded-lg border border-blue-200 bg-blue-50/70 px-3 text-[11px] font-semibold text-[#163A63] hover:bg-blue-100/70"
              >
                Samakan Jumlah, Ukuran & Orientasi ke Semua Halaman
              </button>
            )}
          </div>
        )}
      </section>

      {/* 3. Kertas, Margin & Tempat Jilid */}
      <section
        className={`overflow-hidden rounded-xl border bg-white ${
          !marginValidation.valid ? 'border-red-300 ring-1 ring-red-200' : 'border-slate-200'
        }`}
      >
        <button
          type="button"
          onClick={() => toggleSection('paper')}
          className="flex min-h-[52px] w-full items-center justify-between gap-2.5 px-3.5 py-2.5 text-left transition hover:bg-slate-50"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-[#163A63]">
              <Layout className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#163A63]">
                3. Kertas, Margin & Tempat Jilid
              </p>
              <p
                className={`truncate text-[11px] tabular-nums ${
                  !marginValidation.valid ? 'font-semibold text-red-600' : 'text-slate-500'
                }`}
              >
                {!marginValidation.valid ? 'Perlu penyesuaian margin' : paperSummary}
              </p>
            </div>
          </div>
          {openSections.paper ? (
            <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" />
          ) : (
            <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
          )}
        </button>

        {openSections.paper && (
          <div className="space-y-3 border-t border-slate-100 p-3.5">
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-600">Ukuran Kertas</label>
              <div className="grid grid-cols-2 gap-2">
                {([
                  { id: 'A4', title: 'A4', desc: '210 × 297 mm' },
                  { id: 'F4', title: 'Folio / F4', desc: '210 × 330 mm' },
                ] as { id: PaperSizeId; title: string; desc: string }[]).map((paper) => {
                  const active = settings.paperSize === paper.id;
                  return (
                    <button
                      key={paper.id}
                      type="button"
                      onClick={() => onChange({ paperSize: paper.id })}
                      className={`flex min-h-[48px] flex-col items-start justify-center rounded-xl border px-3 py-2 text-left transition ${
                        active
                          ? 'border-[#2563EB] bg-[#2563EB]/5 text-[#163A63] ring-1 ring-[#2563EB]'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      <span className="text-xs font-bold">{paper.title}</span>
                      <span className="text-[11px] text-slate-500 tabular-nums">{paper.desc}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-blue-200 bg-blue-50/60 p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#163A63]">
                  <BookOpen className="h-3.5 w-3.5 text-[#2563EB]" />
                  <span>Tempat Jilid Sisi Kiri</span>
                </div>
                <span className="text-[11px] font-semibold text-[#2563EB] tabular-nums">
                  +{settings.bindingGutterMm} mm (Total kiri {totalLeftMm} mm)
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {[0, 10, 15, 20].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => onChange({ bindingGutterMm: val })}
                    className={`min-h-[36px] rounded-lg border text-xs font-semibold tabular-nums transition ${
                      settings.bindingGutterMm === val
                        ? 'border-[#2563EB] bg-[#2563EB] text-white'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {val === 0 ? '0 mm' : `${val} mm`}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2 pt-0.5">
                <input
                  type="range"
                  min={0}
                  max={40}
                  step={1}
                  value={settings.bindingGutterMm}
                  onChange={(e) => onChange({ bindingGutterMm: Number(e.target.value) })}
                  className="flex-1 accent-[#2563EB]"
                />
                <input
                  type="number"
                  min={0}
                  max={40}
                  step={1}
                  value={settings.bindingGutterMm}
                  onChange={(e) =>
                    onChange({ bindingGutterMm: Math.min(40, Math.max(0, Number(e.target.value) || 0)) })
                  }
                  className="min-h-[34px] w-14 rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold tabular-nums"
                  aria-label="Lebar tempat jilid kiri (mm)"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-600">Margin Halaman (mm)</label>
              <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-slate-100 p-1">
                {([
                  { id: 'normal', label: 'Normal' },
                  { id: 'narrow', label: 'Sempit' },
                  { id: 'custom', label: 'Kustom' },
                ] as { id: MarginPreset; label: string }[]).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleMarginPreset(m.id)}
                    className={`min-h-[38px] rounded-md px-2 py-1 text-xs font-semibold transition ${
                      settings.marginPreset === m.id
                        ? 'bg-white text-[#163A63] shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                {([
                  { key: 'top', label: 'Atas' },
                  { key: 'bottom', label: 'Bawah' },
                  { key: 'left', label: 'Kiri' },
                  { key: 'right', label: 'Kanan' },
                ] as const).map((side) => (
                  <label key={side.key} className="block">
                    <span className="mb-1 block text-[11px] text-slate-500">{side.label} (mm)</span>
                    <input
                      type="number"
                      min={0}
                      max={80}
                      step={1}
                      value={settings.margins[side.key]}
                      onChange={(e) => handleManualMargin(side.key, e.target.value)}
                      className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 tabular-nums focus:border-[#2563EB] focus:outline-none focus:ring-1 focus:ring-[#2563EB]"
                    />
                  </label>
                ))}
              </div>

              {!marginValidation.valid && (
                <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-700">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{marginValidation.error}</span>
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* 4. Bingkai, Jarak & Nomor Halaman */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <button
          type="button"
          onClick={() => toggleSection('frame')}
          className="flex min-h-[52px] w-full items-center justify-between gap-2.5 px-3.5 py-2.5 text-left transition hover:bg-slate-50"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-[#163A63]">
              <Sliders className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#163A63]">4. Bingkai & Kerapian Foto</p>
              <p className="truncate text-[11px] text-slate-500 tabular-nums">{frameSummary}</p>
            </div>
          </div>
          {openSections.frame ? (
            <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" />
          ) : (
            <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
          )}
        </button>

        {openSections.frame && (
          <div className="space-y-3 border-t border-slate-100 p-3.5">
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="block text-xs font-medium text-slate-600">Mode Frame Foto</label>
                {totalPages > 1 && (
                  <span className="text-[11px] text-slate-500 tabular-nums">Hal. {activePageIndex + 1}</span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-slate-100 p-1">
                {([
                  { id: 'cover', label: 'Full Frame (Canva)' },
                  { id: 'fit', label: 'Utuh (FIT)' },
                ] as { id: PhotoFitMode; label: string }[]).map((mode) => {
                  const isSelected =
                    mode.id === 'cover'
                      ? activeConfig.photoFitMode === 'cover' || activeConfig.photoFitMode === 'auto'
                      : activeConfig.photoFitMode === 'fit';
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => onChangePhotoFitMode(mode.id)}
                      className={`min-h-[38px] rounded-md px-2 py-1.5 text-xs font-semibold transition ${
                        isSelected
                          ? 'bg-white text-[#163A63] shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {mode.label}
                    </button>
                  );
                })}
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                {activeConfig.photoFitMode === 'fit'
                  ? 'Seluruh foto tampil utuh di dalam kotak bingkai.'
                  : 'Seperti frame Canva: setiap foto otomatis mengisi penuh 100% bingkai tanpa ruang kosong.'}
              </p>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between text-xs text-slate-600">
                <span>Jarak Antar Foto</span>
                <span className="font-semibold text-slate-800 tabular-nums">{settings.gapMm} mm</span>
              </div>
              <input
                type="range"
                min={0}
                max={10}
                step={0.5}
                value={settings.gapMm}
                onChange={(e) => onChange({ gapMm: Number(e.target.value) })}
                className="w-full accent-[#2563EB]"
              />
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-600">
                Bingkai Mengelilingi Foto
              </label>
              <div className="grid grid-cols-4 gap-1 rounded-lg bg-slate-100 p-1">
                {([
                  { id: 'none', label: 'Tanpa' },
                  { id: 'thin', label: 'Tipis' },
                  { id: 'medium', label: 'Sedang' },
                  { id: 'full', label: 'Full' },
                ] as { id: BorderPreset; label: string }[]).map((bp) => (
                  <button
                    key={bp.id}
                    type="button"
                    onClick={() => handleBorderPreset(bp.id)}
                    className={`min-h-[38px] rounded-md px-1.5 py-1 text-xs font-semibold transition ${
                      settings.borderPreset === bp.id
                        ? 'bg-white text-[#163A63] shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {bp.label}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-slate-500">
                {!settings.borderEnabled || settings.borderPreset === 'none'
                  ? 'Foto tampil tanpa garis tepi.'
                  : settings.borderPreset === 'full'
                  ? 'Bingkai penuh tegas mengelilingi seluruh 4 sisi foto di pratinjau, PDF, cetak, dan Word.'
                  : 'Garis bingkai rapi mengelilingi 4 sisi setiap foto.'}
              </p>

              {settings.borderEnabled && (
                <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs text-slate-600">Warna:</span>
                      <input
                        type="color"
                        value={settings.borderColor}
                        onChange={(e) => onChange({ borderColor: e.target.value })}
                        className="h-7 w-8 cursor-pointer rounded border border-slate-300 bg-white p-0.5"
                      />
                      <div className="flex items-center gap-1">
                        {[
                          { hex: '#111827', title: 'Hitam' },
                          { hex: '#163A63', title: 'Biru Instansi' },
                          { hex: '#64748B', title: 'Abu Elegan' },
                          { hex: '#15803D', title: 'Hijau Sekolah' },
                          { hex: '#92400E', title: 'Cokelat / Emas' },
                        ].map((sw) => (
                          <button
                            key={sw.hex}
                            type="button"
                            onClick={() => onChange({ borderColor: sw.hex })}
                            title={sw.title}
                            className={`h-5 w-5 rounded-full border transition ${
                              settings.borderColor.toLowerCase() === sw.hex.toLowerCase()
                                ? 'scale-110 border-[#2563EB] ring-2 ring-[#2563EB]/30'
                                : 'border-white shadow-xs'
                            }`}
                            style={{ backgroundColor: sw.hex }}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-slate-600">Ketebalan Garis</span>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="range"
                        min={0.2}
                        max={3}
                        step={0.1}
                        value={settings.borderThicknessMm}
                        onChange={(e) =>
                          onChange({
                            borderThicknessMm: Math.min(3, Math.max(0.1, Number(e.target.value) || 0.3)),
                          })
                        }
                        className="w-24 accent-[#2563EB]"
                      />
                      <input
                        type="number"
                        min={0.1}
                        max={3}
                        step={0.1}
                        value={settings.borderThicknessMm}
                        onChange={(e) =>
                          onChange({
                            borderThicknessMm: Math.min(3, Math.max(0.1, Number(e.target.value) || 0.3)),
                          })
                        }
                        className="min-h-[34px] w-14 rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold tabular-nums"
                      />
                      <span className="text-[11px] text-slate-500">mm</span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-2 pt-1">
              <label className="flex min-h-[40px] cursor-pointer items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
                <span className="text-xs font-medium text-slate-700">Tampilkan nomor halaman</span>
                <input
                  type="checkbox"
                  checked={settings.showPageNumbers}
                  onChange={(e) => onChange({ showPageNumbers: e.target.checked })}
                  className="h-4 w-4 rounded accent-[#2563EB]"
                />
              </label>
              <label className="flex min-h-[40px] cursor-pointer items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
                <span className="text-xs font-medium text-slate-700">
                  Tampilkan kotak kosong saat ekspor
                </span>
                <input
                  type="checkbox"
                  checked={settings.showEmptySlotsOnExport}
                  onChange={(e) => onChange({ showEmptySlotsOnExport: e.target.checked })}
                  className="h-4 w-4 rounded accent-[#2563EB]"
                />
              </label>
            </div>
          </div>
        )}
      </section>

      {/* 5. Nama File Dokumen */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <button
          type="button"
          onClick={() => toggleSection('filename')}
          className="flex min-h-[52px] w-full items-center justify-between gap-2.5 px-3.5 py-2.5 text-left transition hover:bg-slate-50"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-[#163A63]">
              <FileText className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#163A63]">5. Nama File Unduhan</p>
              <p className="truncate font-mono text-[11px] text-slate-500">{fileSummary}</p>
            </div>
          </div>
          {openSections.filename ? (
            <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" />
          ) : (
            <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
          )}
        </button>

        {openSections.filename && (
          <div className="space-y-2 border-t border-slate-100 p-3.5">
            <div className="flex gap-1.5">
              <input
                type="text"
                value={settings.fileName}
                onChange={(e) => onChange({ fileName: e.target.value })}
                placeholder={settings.titleText.trim() || 'DOKUMENTASI KEGIATAN'}
                className="min-h-[42px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-[#2563EB] focus:outline-none focus:ring-1 focus:ring-[#2563EB]"
              />
              {settings.titleText.trim() &&
                sanitizeFileName(settings.fileName) !== sanitizeFileName(settings.titleText) && (
                  <button
                    type="button"
                    onClick={() => onChange({ fileName: sanitizeFileName(settings.titleText) })}
                    className="min-h-[42px] shrink-0 rounded-lg border border-blue-200 bg-blue-50 px-2.5 text-[11px] font-semibold text-[#163A63] hover:bg-blue-100"
                    title="Samakan nama file dengan judul dokumen"
                  >
                    Ikuti Judul
                  </button>
                )}
            </div>
            <p className="truncate text-[11px] text-slate-500">
              Hasil: <span className="font-mono text-slate-700">{fileSummary}</span>
            </p>
          </div>
        )}
      </section>
    </div>
  );
};
