import React from 'react';
import { Cloud, FileDown, FileText, ImagePlus, Loader2, Printer, Share2 } from 'lucide-react';
import { DocumentSettings } from '../types/document';
import { sanitizeFileName } from '../utils/layoutEngine';

interface ExportPanelProps {
  settings: DocumentSettings;
  photoCount: number;
  pageCount: number;
  layoutSummary?: string;
  exportingType: 'docx' | 'pdf' | 'share' | null;
  exportProgress: string;
  onChangeFileName: (name: string) => void;
  onDownloadDOCX: () => void;
  onDownloadPDF: () => void;
  onSharePDF: () => void;
  onPrint: () => void;
  onGoToUpload?: () => void;
  onOpenDrive?: () => void;
  compact?: boolean;
}

export const ExportPanel: React.FC<ExportPanelProps> = ({
  settings,
  photoCount,
  pageCount,
  layoutSummary,
  exportingType,
  exportProgress,
  onChangeFileName,
  onDownloadDOCX,
  onDownloadPDF,
  onSharePDF,
  onPrint,
  onGoToUpload,
  onOpenDrive,
  compact = false,
}) => {
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const busy = exportingType !== null;
  const cleanName = sanitizeFileName(settings.fileName.trim() || settings.titleText.trim());

  if (compact) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-4 py-2.5">
        <div className="text-xs text-slate-600 tabular-nums">
          <span className="font-semibold text-[#163A63]">{cleanName}</span>
          <span className="mx-1.5 text-slate-300">·</span>
          <span>
            {photoCount} foto / {pageCount} hal.
          </span>
          {photoCount === 0 && (
            <span className="ml-2 text-[11px] text-amber-700">
              (Unggah minimal 1 foto untuk mengunduh)
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {exportProgress && (
            <span className="flex items-center gap-1.5 text-xs font-medium text-[#2563EB]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              {exportProgress}
            </span>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={onDownloadDOCX}
            className="flex min-h-[42px] items-center gap-1.5 rounded-lg bg-[#2563EB] px-4 text-xs font-bold text-white shadow-xs transition hover:bg-[#1D4ED8] disabled:opacity-50 whitespace-nowrap"
          >
            {exportingType === 'docx' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <FileText className="h-4 w-4" />
            )}
            <span>DOWNLOAD WORD</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={onDownloadPDF}
            className="flex min-h-[42px] items-center gap-1.5 rounded-lg bg-[#16A34A] px-4 text-xs font-bold text-white shadow-xs transition hover:bg-[#15803D] disabled:opacity-50 whitespace-nowrap"
          >
            {exportingType === 'pdf' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <FileDown className="h-4 w-4" />
            )}
            <span>DOWNLOAD PDF</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={onPrint}
            className="flex min-h-[42px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 text-xs font-bold text-[#163A63] transition hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
          >
            <Printer className="h-4 w-4" />
            <span>CETAK</span>
          </button>

          {onOpenDrive && (
            <button
              type="button"
              disabled={busy}
              onClick={onOpenDrive}
              className="flex min-h-[42px] items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/80 px-3.5 text-xs font-bold text-[#163A63] transition hover:bg-blue-100 disabled:opacity-50 whitespace-nowrap"
              title="Simpan proyek, Word, atau PDF ke Google Drive"
            >
              <Cloud className="h-4 w-4 text-[#2563EB]" />
              <span>SIMPAN KE DRIVE</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <h3 className="text-sm font-bold text-[#163A63]">Ekspor & Cetak Dokumen</h3>
        <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
          {photoCount} foto tersusun dalam {pageCount} halaman (
          {layoutSummary ||
            `${settings.paperSize} ${settings.orientation === 'portrait' ? 'Portrait' : 'Landscape'}`}
          )
        </p>

        {photoCount === 0 && (
          <div className="mt-3 flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <span>Belum ada foto diunggah. Unggah minimal 1 foto agar dokumen siap diunduh.</span>
            {onGoToUpload && (
              <button
                type="button"
                onClick={onGoToUpload}
                className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-[#2563EB] px-3 text-xs font-bold text-white hover:bg-[#1D4ED8]"
              >
                <ImagePlus className="h-4 w-4" />
                <span>+ Upload Foto Sekarang</span>
              </button>
            )}
          </div>
        )}

        <div className="mt-3">
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            Nama File Dokumen
          </label>
          <div className="flex gap-1.5">
            <input
              type="text"
              value={settings.fileName}
              onChange={(e) => onChangeFileName(e.target.value)}
              placeholder={settings.titleText.trim() || 'DOKUMENTASI KEGIATAN'}
              className="min-h-[44px] flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-[#2563EB] focus:outline-none focus:ring-1 focus:ring-[#2563EB]"
            />
            {settings.titleText.trim() &&
              sanitizeFileName(settings.fileName) !== sanitizeFileName(settings.titleText) && (
                <button
                  type="button"
                  onClick={() => onChangeFileName(sanitizeFileName(settings.titleText))}
                  className="min-h-[44px] shrink-0 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-semibold text-[#163A63] hover:bg-blue-100"
                >
                  Ikuti Judul
                </button>
              )}
          </div>
          <p className="mt-1 truncate text-[11px] text-slate-500">
            Unduhan: <span className="font-mono text-slate-700">{cleanName}.docx / .pdf</span>
          </p>
        </div>

        {exportProgress && (
          <div className="mt-3 flex items-center gap-2 rounded-lg bg-blue-50 px-3 py-2 text-xs font-semibold text-[#2563EB]">
            <Loader2 className="h-4 w-4 animate-spin shrink-0" />
            <span>{exportProgress}</span>
          </div>
        )}

        <div className="mt-4 space-y-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={onDownloadDOCX}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 text-sm font-bold text-white shadow-sm transition hover:bg-[#1D4ED8] active:scale-[0.99] disabled:opacity-50"
          >
            {exportingType === 'docx' ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <FileText className="h-5 w-5" />
            )}
            <span>DOWNLOAD WORD (.DOCX)</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={onDownloadPDF}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#16A34A] px-4 text-sm font-bold text-white shadow-sm transition hover:bg-[#15803D] active:scale-[0.99] disabled:opacity-50"
          >
            {exportingType === 'pdf' ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <FileDown className="h-5 w-5" />
            )}
            <span>DOWNLOAD PDF</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={onPrint}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-[#163A63] transition hover:bg-slate-50 active:scale-[0.99] disabled:opacity-50"
          >
            <Printer className="h-5 w-5" />
            <span>CETAK LANGSUNG</span>
          </button>

          {canShare && (
            <button
              type="button"
              disabled={busy}
              onClick={onSharePDF}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[#2563EB] bg-[#2563EB]/5 px-4 text-sm font-bold text-[#2563EB] transition hover:bg-[#2563EB]/10 active:scale-[0.99] disabled:opacity-50"
            >
              {exportingType === 'share' ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <Share2 className="h-5 w-5" />
              )}
              <span>BAGIKAN PDF</span>
            </button>
          )}

          {onOpenDrive && (
            <button
              type="button"
              disabled={busy}
              onClick={onOpenDrive}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#163A63] px-4 text-sm font-bold text-white shadow-sm transition hover:bg-[#102A4A] active:scale-[0.99] disabled:opacity-50"
            >
              <Cloud className="h-5 w-5" />
              <span>SIMPAN KE GOOGLE DRIVE</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
