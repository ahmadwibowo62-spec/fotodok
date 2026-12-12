import React, { useCallback, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  Cloud,
  ExternalLink,
  FileDown,
  FileJson,
  FileText,
  FolderCheck,
  FolderOpen,
  Loader2,
  LogOut,
  RefreshCw,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { generateDOCXBlob } from '../services/exportDOCX';
import { generatePDFBlob } from '../services/exportPDF';
import {
  DEFAULT_DRIVE_FOLDER_URL,
  deleteDriveFile,
  downloadDriveFileText,
  DriveAuthExpiredError,
  DriveFileItem,
  DriveFolderInfo,
  extractDriveFolderId,
  getDriveAccessToken,
  getSavedDriveFolderUrl,
  initDriveAuth,
  listDriveFolderFiles,
  saveDriveFolderUrl,
  signInWithGoogleDrive,
  signOutGoogleDrive,
  uploadFileToDriveFolder,
  verifyDriveFolder,
} from '../services/googleDrive';
import { parseAndValidateProjectFile, saveProjectToDB } from '../services/projectStorage';
import { ProjectDocument } from '../types/document';
import { getDocumentBaseTitle, sanitizeFileName } from '../utils/layoutEngine';
import { GoogleSignInButton } from './GoogleSignInButton';

interface GoogleDriveModalProps {
  currentProject: ProjectDocument;
  photoCount: number;
  onLoadProject: (project: ProjectDocument) => void;
  onProjectSaved: () => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
  onClose: () => void;
}

interface PendingConfirm {
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => Promise<void>;
}

function formatFileSize(sizeStr?: string): string {
  const bytes = Number(sizeStr || 0);
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const GoogleDriveModal: React.FC<GoogleDriveModalProps> = ({
  currentProject,
  photoCount,
  onLoadProject,
  onProjectSaved,
  onNotify,
  onClose,
}) => {
  const [folderUrlInput, setFolderUrlInput] = useState<string>(() => getSavedDriveFolderUrl());
  const [activeFolderUrl, setActiveFolderUrl] = useState<string>(() => getSavedDriveFolderUrl());
  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(() => getDriveAccessToken());
  const [needsAuth, setNeedsAuth] = useState<boolean>(() => !getDriveAccessToken());
  const [authLoading, setAuthLoading] = useState(false);

  const [folderInfo, setFolderInfo] = useState<DriveFolderInfo | null>(null);
  const [files, setFiles] = useState<DriveFileItem[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [driveError, setDriveError] = useState<string | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);

  const folderId = extractDriveFolderId(activeFolderUrl);
  const activeTitle = getDocumentBaseTitle(currentProject.settings, currentProject.pages);
  const baseName = sanitizeFileName(currentProject.settings.fileName.trim() || activeTitle);

  useEffect(() => {
    const unsubscribe = initDriveAuth(
      (signedUser, token) => {
        setUser(signedUser);
        setAccessToken(token);
        setNeedsAuth(false);
      },
      (firebaseUser) => {
        setUser(firebaseUser);
        setAccessToken(null);
        setNeedsAuth(true);
      }
    );
    return () => unsubscribe();
  }, []);

  const loadFolderContents = useCallback(
    async (tokenOverride?: string, targetFolderIdOverride?: string) => {
      const token = tokenOverride || accessToken || getDriveAccessToken();
      const targetId = targetFolderIdOverride || folderId;
      if (!token || !targetId) return;

      setLoadingFiles(true);
      setDriveError(null);
      try {
        const [info, fileList] = await Promise.all([
          verifyDriveFolder(token, targetId),
          listDriveFolderFiles(token, targetId),
        ]);
        setFolderInfo(info);
        setFiles(fileList);
      } catch (err) {
        if (err instanceof DriveAuthExpiredError) {
          setAccessToken(null);
          setNeedsAuth(true);
        }
        setFolderInfo(null);
        setFiles([]);
        setDriveError(
          err instanceof Error ? err.message : 'Gagal mengakses folder Google Drive.'
        );
      } finally {
        setLoadingFiles(false);
      }
    },
    [accessToken, folderId]
  );

  useEffect(() => {
    if (accessToken && folderId) {
      void loadFolderContents(accessToken, folderId);
    }
  }, [accessToken, folderId, loadFolderContents]);

  const handleSignIn = async () => {
    setAuthLoading(true);
    setDriveError(null);
    try {
      const res = await signInWithGoogleDrive();
      setUser(res.user);
      setAccessToken(res.accessToken);
      setNeedsAuth(false);
      onNotify('success', `Terhubung ke Google Drive (${res.user.email || 'Akun Google'}).`);
      if (folderId) {
        await loadFolderContents(res.accessToken, folderId);
      }
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Gagal masuk ke Google Drive. Pastikan pop-up diizinkan.';
      setDriveError(message);
      onNotify('error', message);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await signOutGoogleDrive();
    setAccessToken(null);
    setUser(null);
    setNeedsAuth(true);
    setFolderInfo(null);
    setFiles([]);
    onNotify('info', 'Koneksi Google Drive diputus.');
  };

  const handleApplyFolderUrl = () => {
    const parsed = extractDriveFolderId(folderUrlInput);
    if (!parsed) {
      setDriveError('Link atau ID folder Google Drive tidak valid.');
      return;
    }
    const normalized = saveDriveFolderUrl(parsed);
    setFolderUrlInput(normalized);
    setActiveFolderUrl(normalized);
    setDriveError(null);
    onNotify('info', 'Link folder Google Drive diperbarui.');
  };

  const executeUpload = async (
    fileName: string,
    content: Blob | string,
    mimeType: string,
    existingFileId?: string
  ) => {
    const token = accessToken || getDriveAccessToken();
    if (!token || !folderId) {
      setNeedsAuth(true);
      return;
    }

    setBusyAction(`Menyimpan ${fileName}...`);
    setDriveError(null);
    try {
      await uploadFileToDriveFolder(token, folderId, fileName, content, mimeType, existingFileId);
      onProjectSaved();
      onNotify('success', `"${fileName}" berhasil tersimpan ke folder Google Drive Anda.`);
      await loadFolderContents(token, folderId);
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        setAccessToken(null);
        setNeedsAuth(true);
      }
      const msg = err instanceof Error ? err.message : `Gagal menyimpan ${fileName} ke Drive.`;
      setDriveError(msg);
      onNotify('error', msg);
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveProjectToDrive = async () => {
    const token = accessToken || getDriveAccessToken();
    if (!token || !folderId) {
      setNeedsAuth(true);
      return;
    }

    const fileName = `${baseName}.fdp.json`;
    const jsonText = JSON.stringify(
      {
        ...currentProject,
        updatedAt: Date.now(),
      },
      null,
      2
    );

    const existing = files.find((f) => f.name.toLowerCase() === fileName.toLowerCase());
    if (existing) {
      setPendingConfirm({
        title: 'Perbarui File Proyek di Google Drive?',
        message: `File "${fileName}" sudah ada di folder Google Drive Anda. Apakah Anda ingin menimpa file tersebut dengan versi terbaru?`,
        confirmLabel: 'Ya, Timpa File',
        onConfirm: async () => {
          setPendingConfirm(null);
          await executeUpload(fileName, jsonText, 'application/json', existing.id);
        },
      });
      return;
    }

    await executeUpload(fileName, jsonText, 'application/json');
  };

  const handleSaveDocxToDrive = async () => {
    if (photoCount === 0) {
      onNotify('error', 'Unggah minimal 1 foto terlebih dahulu sebelum menyimpan Word ke Drive.');
      return;
    }
    const token = accessToken || getDriveAccessToken();
    if (!token || !folderId) {
      setNeedsAuth(true);
      return;
    }

    const fileName = `${baseName}.docx`;
    const existing = files.find((f) => f.name.toLowerCase() === fileName.toLowerCase());

    const run = async (overwriteId?: string) => {
      setBusyAction(`Membuat & mengunggah ${fileName}...`);
      try {
        const blob = await generateDOCXBlob(currentProject);
        await executeUpload(
          fileName,
          blob,
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          overwriteId
        );
      } catch (err) {
        setBusyAction(null);
        onNotify('error', err instanceof Error ? err.message : 'Gagal membuat file Word.');
      }
    };

    if (existing) {
      setPendingConfirm({
        title: 'Timpa File Word di Google Drive?',
        message: `File "${fileName}" sudah ada di folder Google Drive Anda. Perbarui file tersebut dengan dokumen Word terbaru?`,
        confirmLabel: 'Ya, Perbarui Word',
        onConfirm: async () => {
          setPendingConfirm(null);
          await run(existing.id);
        },
      });
      return;
    }

    await run();
  };

  const handleSavePdfToDrive = async () => {
    if (photoCount === 0) {
      onNotify('error', 'Unggah minimal 1 foto terlebih dahulu sebelum menyimpan PDF ke Drive.');
      return;
    }
    const token = accessToken || getDriveAccessToken();
    if (!token || !folderId) {
      setNeedsAuth(true);
      return;
    }

    const fileName = `${baseName}.pdf`;
    const existing = files.find((f) => f.name.toLowerCase() === fileName.toLowerCase());

    const run = async (overwriteId?: string) => {
      setBusyAction(`Membuat & mengunggah ${fileName}...`);
      try {
        const blob = await generatePDFBlob(currentProject);
        await executeUpload(fileName, blob, 'application/pdf', overwriteId);
      } catch (err) {
        setBusyAction(null);
        onNotify('error', err instanceof Error ? err.message : 'Gagal membuat file PDF.');
      }
    };

    if (existing) {
      setPendingConfirm({
        title: 'Timpa File PDF di Google Drive?',
        message: `File "${fileName}" sudah ada di folder Google Drive Anda. Perbarui file tersebut dengan PDF terbaru?`,
        confirmLabel: 'Ya, Perbarui PDF',
        onConfirm: async () => {
          setPendingConfirm(null);
          await run(existing.id);
        },
      });
      return;
    }

    await run();
  };

  const handleSaveAllToDrive = async () => {
    const token = accessToken || getDriveAccessToken();
    if (!token || !folderId) {
      setNeedsAuth(true);
      return;
    }

    const projectName = `${baseName}.fdp.json`;
    const docxName = `${baseName}.docx`;
    const pdfName = `${baseName}.pdf`;

    const existingProject = files.find((f) => f.name.toLowerCase() === projectName.toLowerCase());
    const existingDocx = files.find((f) => f.name.toLowerCase() === docxName.toLowerCase());
    const existingPdf = files.find((f) => f.name.toLowerCase() === pdfName.toLowerCase());

    const existingNames = [existingProject, existingDocx, existingPdf]
      .filter((f): f is DriveFileItem => Boolean(f))
      .map((f) => f.name);

    const runSyncAll = async () => {
      setPendingConfirm(null);
      setBusyAction('Menyimpan semua data ke Google Drive...');
      setDriveError(null);
      try {
        const jsonText = JSON.stringify({ ...currentProject, updatedAt: Date.now() }, null, 2);
        await uploadFileToDriveFolder(
          token,
          folderId,
          projectName,
          jsonText,
          'application/json',
          existingProject?.id
        );

        if (photoCount > 0) {
          setBusyAction('Menyimpan Word (.docx) ke Google Drive...');
          const docxBlob = await generateDOCXBlob(currentProject);
          await uploadFileToDriveFolder(
            token,
            folderId,
            docxName,
            docxBlob,
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            existingDocx?.id
          );

          setBusyAction('Menyimpan PDF ke Google Drive...');
          const pdfBlob = await generatePDFBlob(currentProject);
          await uploadFileToDriveFolder(
            token,
            folderId,
            pdfName,
            pdfBlob,
            'application/pdf',
            existingPdf?.id
          );
        }

        onProjectSaved();
        onNotify(
          'success',
          photoCount > 0
            ? 'Semua data (Proyek, Word, dan PDF) tersimpan ke folder Google Drive Anda.'
            : 'Data proyek tersimpan ke folder Google Drive Anda.'
        );
        await loadFolderContents(token, folderId);
      } catch (err) {
        if (err instanceof DriveAuthExpiredError) {
          setAccessToken(null);
          setNeedsAuth(true);
        }
        const msg = err instanceof Error ? err.message : 'Gagal menyinkronkan ke Google Drive.';
        setDriveError(msg);
        onNotify('error', msg);
      } finally {
        setBusyAction(null);
      }
    };

    if (existingNames.length > 0) {
      setPendingConfirm({
        title: 'Perbarui Data di Google Drive?',
        message: `File berikut sudah ada di folder Drive Anda dan akan diperbarui: ${existingNames.join(', ')}. Lanjutkan?`,
        confirmLabel: 'Ya, Simpan & Perbarui',
        onConfirm: runSyncAll,
      });
      return;
    }

    await runSyncAll();
  };

  const handleOpenProjectFromDrive = async (file: DriveFileItem) => {
    const token = accessToken || getDriveAccessToken();
    if (!token) {
      setNeedsAuth(true);
      return;
    }

    setBusyAction(`Membuka ${file.name}...`);
    setDriveError(null);
    try {
      const text = await downloadDriveFileText(token, file.id);
      const parsed = parseAndValidateProjectFile(text);
      await saveProjectToDB(parsed, 'active_project');
      onLoadProject(parsed);
      onNotify('success', `Proyek "${file.name}" berhasil dimuat dari Google Drive.`);
      onClose();
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        setAccessToken(null);
        setNeedsAuth(true);
      }
      const msg = err instanceof Error ? err.message : 'Gagal membuka file proyek dari Google Drive.';
      setDriveError(msg);
      onNotify('error', msg);
    } finally {
      setBusyAction(null);
    }
  };

  const requestDeleteDriveFile = (file: DriveFileItem) => {
    setPendingConfirm({
      title: 'Hapus File dari Google Drive?',
      message: `Anda yakin ingin menghapus "${file.name}" dari folder Google Drive Anda? Tindakan ini tidak dapat dibatalkan.`,
      confirmLabel: 'Ya, Hapus File',
      danger: true,
      onConfirm: async () => {
        setPendingConfirm(null);
        const token = accessToken || getDriveAccessToken();
        if (!token) {
          setNeedsAuth(true);
          return;
        }
        setBusyAction(`Menghapus ${file.name}...`);
        try {
          await deleteDriveFile(token, file.id);
          onNotify('info', `"${file.name}" dihapus dari Google Drive.`);
          await loadFolderContents(token, folderId || undefined);
        } catch (err) {
          if (err instanceof DriveAuthExpiredError) {
            setAccessToken(null);
            setNeedsAuth(true);
          }
          const msg = err instanceof Error ? err.message : 'Gagal menghapus file di Drive.';
          setDriveError(msg);
          onNotify('error', msg);
        } finally {
          setBusyAction(null);
        }
      },
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 backdrop-blur-xs sm:items-center sm:p-4">
      <div className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#2563EB]/10 text-[#2563EB]">
              <Cloud className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="truncate text-base font-bold text-[#163A63]">
                Penyimpanan Google Drive
              </h3>
              <p className="truncate text-[11px] text-slate-500">
                Semua data proyek, Word, dan PDF tersimpan langsung ke folder Drive Anda
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* Folder Link Configuration */}
          <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-bold text-[#163A63]">
                <FolderCheck className="h-4 w-4 text-[#16A34A]" />
                Link Folder Google Drive Tujuan
              </span>
              <a
                href={activeFolderUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB] hover:underline"
              >
                <span>Buka Folder</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="url"
                value={folderUrlInput}
                onChange={(e) => setFolderUrlInput(e.target.value)}
                placeholder={DEFAULT_DRIVE_FOLDER_URL}
                className="min-h-[40px] flex-1 rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-700 focus:border-[#2563EB] focus:outline-none"
              />
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={handleApplyFolderUrl}
                  className="min-h-[40px] rounded-lg bg-[#163A63] px-3 text-xs font-semibold text-white hover:bg-[#102A4A] whitespace-nowrap"
                >
                  Terapkan
                </button>
                {folderUrlInput !== DEFAULT_DRIVE_FOLDER_URL && (
                  <button
                    type="button"
                    onClick={() => {
                      saveDriveFolderUrl(DEFAULT_DRIVE_FOLDER_URL);
                      setFolderUrlInput(DEFAULT_DRIVE_FOLDER_URL);
                      setActiveFolderUrl(DEFAULT_DRIVE_FOLDER_URL);
                    }}
                    className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>
            {folderInfo && (
              <p className="flex items-center gap-1.5 text-[11px] font-medium text-[#16A34A]">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>Terhubung ke folder: <strong>{folderInfo.name}</strong></span>
              </p>
            )}
          </div>

          {/* Sign in with Google or Connected Account Bar */}
          {needsAuth || !accessToken ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-blue-200 bg-blue-50/70 p-5 text-center">
              <p className="text-xs leading-relaxed text-[#163A63]">
                Masuk dengan akun Google yang memiliki akses ke folder Drive di atas agar data proyek, dokumen Word, dan PDF dapat disimpan dan dibuka langsung.
              </p>
              <GoogleSignInButton onClick={() => void handleSignIn()} loading={authLoading} />
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#163A63] truncate">
                    {user?.displayName || 'Akun Google Terhubung'}
                  </p>
                  <p className="text-[11px] text-slate-500 truncate">{user?.email}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void loadFolderContents()}
                    disabled={loadingFiles || Boolean(busyAction)}
                    className="flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${loadingFiles ? 'animate-spin' : ''}`} />
                    <span>Muat Ulang</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSignOut()}
                    className="flex min-h-[36px] items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 text-xs font-semibold text-red-600 hover:bg-red-50"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Keluar</span>
                  </button>
                </div>
              </div>

              {driveError && (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <span>{driveError}</span>
                </div>
              )}

              {busyAction && (
                <div className="flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs font-semibold text-[#2563EB]">
                  <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                  <span>{busyAction}</span>
                </div>
              )}

              {/* Save Actions to Drive Folder */}
              <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-4">
                <h4 className="text-xs font-bold text-[#163A63]">
                  Simpan ke Folder Google Drive
                </h4>
                <button
                  type="button"
                  disabled={Boolean(busyAction) || !folderInfo}
                  onClick={() => void handleSaveAllToDrive()}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#163A63] px-4 text-xs font-bold text-white shadow-xs transition hover:bg-[#102A4A] disabled:opacity-50"
                >
                  <UploadCloud className="h-4 w-4" />
                  <span>
                    {photoCount > 0
                      ? 'SIMPAN SEMUA DATA KE DRIVE (Proyek + Word + PDF)'
                      : 'SIMPAN DATA PROYEK KE DRIVE'}
                  </span>
                </button>

                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    disabled={Boolean(busyAction) || !folderInfo}
                    onClick={() => void handleSaveProjectToDrive()}
                    className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    <FileJson className="h-3.5 w-3.5 text-[#163A63]" />
                    <span>Proyek</span>
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(busyAction) || !folderInfo}
                    onClick={() => void handleSaveDocxToDrive()}
                    className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/70 px-2 text-xs font-semibold text-[#2563EB] hover:bg-blue-100 disabled:opacity-50"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    <span>Word</span>
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(busyAction) || !folderInfo}
                    onClick={() => void handleSavePdfToDrive()}
                    className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/70 px-2 text-xs font-semibold text-[#16A34A] hover:bg-emerald-100 disabled:opacity-50"
                  >
                    <FileDown className="h-3.5 w-3.5" />
                    <span>PDF</span>
                  </button>
                </div>
              </div>

              {/* Files in Drive Folder */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-slate-700">
                  Data Tersimpan di Folder Drive ({files.length})
                </h4>
                {loadingFiles ? (
                  <div className="flex items-center justify-center gap-2 py-6 text-xs text-slate-500">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Memuat isi folder Drive...</span>
                  </div>
                ) : files.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 py-5 text-center text-xs text-slate-500">
                    Folder Google Drive masih kosong. Simpan proyek atau dokumen Anda ke sini.
                  </p>
                ) : (
                  <div className="max-h-[240px] space-y-2 overflow-y-auto pr-1">
                    {files.map((file) => {
                      const isProjectFile =
                        file.name.toLowerCase().endsWith('.fdp.json') ||
                        file.name.toLowerCase().endsWith('.json');
                      return (
                        <div
                          key={file.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-bold text-[#163A63]">
                              {file.name}
                            </p>
                            <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                              {formatFileSize(file.size)}
                              {file.size && file.modifiedTime ? ' · ' : ''}
                              {file.modifiedTime
                                ? new Date(file.modifiedTime).toLocaleString('id-ID', {
                                    dateStyle: 'short',
                                    timeStyle: 'short',
                                  })
                                : ''}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5">
                            {isProjectFile && (
                              <button
                                type="button"
                                disabled={Boolean(busyAction)}
                                onClick={() => void handleOpenProjectFromDrive(file)}
                                className="flex min-h-[36px] items-center gap-1 rounded-lg bg-[#2563EB] px-2.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50"
                              >
                                <FolderOpen className="h-3.5 w-3.5" />
                                <span>Buka</span>
                              </button>
                            )}
                            {file.webViewLink && (
                              <a
                                href={file.webViewLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Lihat di Google Drive"
                                className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                            )}
                            <button
                              type="button"
                              disabled={Boolean(busyAction)}
                              onClick={() => requestDeleteDriveFile(file)}
                              title="Hapus file dari Google Drive"
                              className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Mandatory Confirmation Dialog before updating/overwriting or deleting in Google Drive */}
      {pendingConfirm && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-slate-900/70 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl">
            <h4 className="text-base font-bold text-[#163A63]">{pendingConfirm.title}</h4>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">{pendingConfirm.message}</p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingConfirm(null)}
                className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => void pendingConfirm.onConfirm()}
                className={`min-h-[42px] rounded-xl px-4 text-xs font-semibold text-white ${
                  pendingConfirm.danger
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-[#2563EB] hover:bg-[#1D4ED8]'
                }`}
              >
                {pendingConfirm.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
