import React, { useEffect, useRef, useState } from 'react';
import {
  Cloud,
  Download,
  FolderOpen,
  HardDrive,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  deleteProjectFromDB,
  exportProjectFile,
  listSavedProjects,
  loadProjectFromDB,
  parseAndValidateProjectFile,
  saveProjectToDB,
} from '../services/projectStorage';
import { ProjectDocument, SavedProjectSummary } from '../types/document';
import {
  getDocumentBaseTitle,
  isFileNameSyncedWithTitle,
  sanitizeFileName,
} from '../utils/layoutEngine';

interface ProjectModalProps {
  mode: 'open' | 'save';
  currentProject: ProjectDocument;
  onLoadProject: (project: ProjectDocument) => void;
  onProjectSaved: () => void;
  onOpenDrive?: () => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
  onClose: () => void;
}

export const ProjectModal: React.FC<ProjectModalProps> = ({
  mode,
  currentProject,
  onLoadProject,
  onProjectSaved,
  onOpenDrive,
  onNotify,
  onClose,
}) => {
  const importInputRef = useRef<HTMLInputElement>(null);
  const [savedList, setSavedList] = useState<SavedProjectSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const activeTitle = getDocumentBaseTitle(currentProject.settings, currentProject.pages);
  const [saveName, setSaveName] = useState(
    activeTitle || currentProject.settings.fileName || 'Proyek Dokumentasi'
  );

  const refreshList = async () => {
    setLoading(true);
    const items = await listSavedProjects();
    setSavedList(items);
    setLoading(false);
  };

  useEffect(() => {
    void refreshList();
  }, []);

  const handleSaveToSlot = async () => {
    try {
      const slotId = `saved_${Date.now()}`;
      const nextTitle = saveName.trim() || activeTitle || currentProject.settings.titleText;
      const shouldSyncFile = isFileNameSyncedWithTitle(
        currentProject.settings.fileName,
        activeTitle
      );
      const projectToSave: ProjectDocument = {
        ...currentProject,
        settings: {
          ...currentProject.settings,
          titleText: nextTitle,
          fileName: shouldSyncFile ? sanitizeFileName(nextTitle) : currentProject.settings.fileName,
        },
      };
      await saveProjectToDB(currentProject, 'active_project');
      await saveProjectToDB(projectToSave, slotId);
      onProjectSaved();
      onNotify('success', 'Proyek berhasil disimpan ke penyimpanan lokal perangkat.');
      await refreshList();
      if (mode === 'save') onClose();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menyimpan proyek.');
    }
  };

  const handleExportProjectFile = () => {
    try {
      const blob = exportProjectFile(currentProject);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const baseName = currentProject.settings.fileName.trim() || activeTitle;
      a.download = `${sanitizeFileName(baseName)}.fdp.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onNotify('success', 'File proyek berhasil diekspor untuk dipindahkan ke perangkat lain.');
    } catch {
      onNotify('error', 'Gagal mengekspor file proyek.');
    }
  };

  const handleImportProjectFile = async (file: File) => {
    try {
      const text = await file.text();
      const imported = parseAndValidateProjectFile(text);
      await saveProjectToDB(imported, 'active_project');
      onLoadProject(imported);
      onNotify('success', 'File proyek berhasil diimpor dan dimuat.');
      onClose();
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'File proyek tidak valid atau rusak.'
      );
    }
  };

  const handleOpenSaved = async (id: string) => {
    try {
      const loaded = await loadProjectFromDB(id);
      if (!loaded) {
        onNotify('error', 'Proyek tidak ditemukan.');
        return;
      }
      onLoadProject({ ...loaded, id: 'active_project' });
      onNotify('success', 'Proyek berhasil dibuka.');
      onClose();
    } catch {
      onNotify('error', 'Gagal membuka proyek.');
    }
  };

  const handleDeleteSaved = async (id: string) => {
    try {
      await deleteProjectFromDB(id);
      await refreshList();
      onNotify('info', 'Proyek tersimpan dihapus.');
    } catch {
      onNotify('error', 'Gagal menghapus proyek.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 backdrop-blur-xs sm:items-center sm:p-4">
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            {mode === 'save' ? (
              <Save className="h-5 w-5 text-[#163A63]" />
            ) : (
              <FolderOpen className="h-5 w-5 text-[#163A63]" />
            )}
            <h3 className="text-base font-bold text-[#163A63]">
              {mode === 'save' ? 'Simpan & Ekspor Proyek' : 'Buka & Impor Proyek'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <input
          ref={importInputRef}
          type="file"
          accept=".json,.fdp.json,application/json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleImportProjectFile(f);
            e.target.value = '';
          }}
        />

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* Save Section */}
          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <label className="block text-xs font-bold text-[#163A63]">
              Simpan Proyek di Perangkat Ini (IndexedDB)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={saveName}
                onChange={(e) => setSaveName(e.target.value)}
                placeholder="Nama proyek..."
                className="min-h-[44px] flex-1 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 focus:border-[#2563EB] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => void handleSaveToSlot()}
                className="flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#2563EB] px-4 text-xs font-semibold text-white hover:bg-[#1D4ED8] whitespace-nowrap"
              >
                <Save className="h-4 w-4" />
                Simpan
              </button>
            </div>
          </div>

          {/* Google Drive Folder Sync */}
          {onOpenDrive && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/70 p-4">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#163A63]">
                  <Cloud className="h-4 w-4 text-[#2563EB]" />
                  <span>Folder Google Drive Anda</span>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-600">
                  Simpan & buka proyek, Word, serta PDF langsung di folder Drive yang terhubung.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenDrive();
                }}
                className="flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg bg-[#163A63] px-3.5 text-xs font-bold text-white hover:bg-[#102A4A]"
              >
                <Cloud className="h-4 w-4" />
                <span>Buka Google Drive</span>
              </button>
            </div>
          )}

          {/* Transfer Between Devices */}
          <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-2 text-xs font-bold text-[#163A63]">
              <HardDrive className="h-4 w-4" />
              <span>Pindah Perangkat (HP ↔ Laptop)</span>
            </div>
            <p className="text-[11px] text-slate-500">
              Ekspor file proyek untuk menyimpan seluruh foto dan pengaturan secara utuh ke file portabel.
            </p>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={handleExportProjectFile}
                className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-4 w-4 text-[#163A63]" />
                EKSPOR FILE PROYEK
              </button>
              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-[#2563EB] bg-[#2563EB]/5 px-3 text-xs font-semibold text-[#2563EB] hover:bg-[#2563EB]/10"
              >
                <Upload className="h-4 w-4" />
                IMPOR FILE PROYEK
              </button>
            </div>
          </div>

          {/* Saved Projects List */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold text-slate-700">Proyek Tersimpan di Perangkat</h4>
            {loading ? (
              <p className="py-4 text-center text-xs text-slate-500">Memuat daftar proyek...</p>
            ) : savedList.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 py-5 text-center text-xs text-slate-500">
                Belum ada proyek tersimpan.
              </p>
            ) : (
              <div className="space-y-2">
                {savedList.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3"
                  >
                    <button
                      type="button"
                      onClick={() => void handleOpenSaved(item.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate text-xs font-bold text-[#163A63]">
                        {item.id === 'active_project' ? `[Sesi Terakhir] ${item.title}` : item.title}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                        {item.photoCount} foto · {item.pageCount} halaman · {item.paperSize} ·{' '}
                        {new Date(item.updatedAt).toLocaleString('id-ID', {
                          dateStyle: 'short',
                          timeStyle: 'short',
                        })}
                      </p>
                    </button>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleOpenSaved(item.id)}
                        className="min-h-[38px] rounded-lg bg-[#163A63] px-3 text-xs font-semibold text-white hover:bg-[#102A4A]"
                      >
                        Buka
                      </button>
                      {item.id !== 'active_project' && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteSaved(item.id)}
                          aria-label="Hapus proyek"
                          className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
