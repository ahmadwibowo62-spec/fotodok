import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const DRIVE_SCOPES = ['https://www.googleapis.com/auth/drive'];

export const DEFAULT_DRIVE_FOLDER_ID = '1r4mZA6XrLml0QCc72-d0Cc5pnlKCR3h2';
export const DEFAULT_DRIVE_FOLDER_URL =
  'https://drive.google.com/drive/folders/1r4mZA6XrLml0QCc72-d0Cc5pnlKCR3h2?usp=sharing';

const FOLDER_STORAGE_KEY = 'fdp_drive_folder_url';

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of DRIVE_SCOPES) {
  provider.addScope(scope);
}
provider.setCustomParameters({
  prompt: 'select_account',
});

let isSigningIn = false;
// Cache the OAuth access token strictly in memory (never localStorage/sessionStorage).
let cachedAccessToken: string | null = null;

export interface DriveFolderInfo {
  id: string;
  name: string;
  webViewLink?: string;
}

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export class DriveAuthExpiredError extends Error {
  constructor(message = 'Sesi Google Drive berakhir. Silakan masuk kembali dengan Google.') {
    super(message);
    this.name = 'DriveAuthExpiredError';
  }
}

export function extractDriveFolderId(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  const foldersMatch = trimmed.match(/\/folders\/([a-zA-Z0-9_-]{10,})/);
  if (foldersMatch?.[1]) return foldersMatch[1];

  const idParamMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
  if (idParamMatch?.[1]) return idParamMatch[1];

  if (/^[a-zA-Z0-9_-]{10,}$/.test(trimmed)) return trimmed;

  return null;
}

export function getSavedDriveFolderUrl(): string {
  try {
    const saved = localStorage.getItem(FOLDER_STORAGE_KEY);
    if (saved && extractDriveFolderId(saved)) {
      return saved;
    }
  } catch {
    // Ignore storage read errors
  }
  return DEFAULT_DRIVE_FOLDER_URL;
}

export function saveDriveFolderUrl(urlOrId: string): string {
  const folderId = extractDriveFolderId(urlOrId);
  const value = folderId
    ? `https://drive.google.com/drive/folders/${folderId}?usp=sharing`
    : DEFAULT_DRIVE_FOLDER_URL;
  try {
    localStorage.setItem(FOLDER_STORAGE_KEY, value);
  } catch {
    // Ignore storage write errors
  }
  return value;
}

export const initDriveAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthCleared?: (user: User | null) => void
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthCleared?.(user);
      }
    } else {
      cachedAccessToken = null;
      onAuthCleared?.(null);
    }
  });
};

export const signInWithGoogleDrive = async (): Promise<{
  user: User;
  accessToken: string;
}> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Gagal mendapatkan akses Google Drive. Silakan coba lagi.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const getDriveAccessToken = (): string | null => {
  return cachedAccessToken;
};

export const signOutGoogleDrive = async (): Promise<void> => {
  cachedAccessToken = null;
  await auth.signOut();
};

async function driveFetch(url: string, accessToken: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(url, {
    ...init,
    headers: {
      ...(init?.headers || {}),
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (res.status === 401) {
    cachedAccessToken = null;
    throw new DriveAuthExpiredError();
  }

  return res;
}

async function parseDriveError(res: Response, fallback: string): Promise<string> {
  try {
    const json = await res.json();
    const msg = json?.error?.message;
    if (typeof msg === 'string' && msg.trim()) {
      return msg;
    }
  } catch {
    // Ignore JSON parse failure
  }
  return fallback;
}

export async function verifyDriveFolder(
  accessToken: string,
  folderId: string
): Promise<DriveFolderInfo> {
  const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
    folderId
  )}?fields=id,name,mimeType,webViewLink&supportsAllDrives=true`;
  const res = await driveFetch(url, accessToken);
  if (!res.ok) {
    const errText = await parseDriveError(
      res,
      'Folder Google Drive tidak ditemukan atau akun Anda belum memiliki izin akses ke folder ini.'
    );
    throw new Error(errText);
  }
  const data = (await res.json()) as {
    id: string;
    name: string;
    mimeType: string;
    webViewLink?: string;
  };
  if (data.mimeType !== 'application/vnd.google-apps.folder') {
    throw new Error('Link yang dimasukkan bukan merupakan folder Google Drive.');
  }
  return {
    id: data.id,
    name: data.name,
    webViewLink: data.webViewLink || `https://drive.google.com/drive/folders/${data.id}`,
  };
}

export async function listDriveFolderFiles(
  accessToken: string,
  folderId: string
): Promise<DriveFileItem[]> {
  const query = `'${folderId.replace(/'/g, "\\'")}' in parents and trashed = false`;
  const params = new URLSearchParams({
    q: query,
    fields: 'files(id,name,mimeType,size,modifiedTime,webViewLink)',
    orderBy: 'modifiedTime desc',
    pageSize: '100',
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
  });

  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
    accessToken
  );

  if (!res.ok) {
    throw new Error(await parseDriveError(res, 'Gagal memuat daftar file dari Google Drive.'));
  }

  const data = (await res.json()) as { files?: DriveFileItem[] };
  return data.files || [];
}

export async function uploadFileToDriveFolder(
  accessToken: string,
  folderId: string,
  fileName: string,
  content: Blob | string,
  mimeType: string,
  existingFileId?: string
): Promise<DriveFileItem> {
  const metadata: Record<string, unknown> = existingFileId
    ? { name: fileName, mimeType }
    : { name: fileName, mimeType, parents: [folderId] };

  const boundary = `fdp_boundary_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const metadataPart =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: ${mimeType}\r\n\r\n`;
  const closingPart = `\r\n--${boundary}--`;

  const bodyBlob =
    typeof content === 'string'
      ? new Blob([metadataPart, content, closingPart], {
          type: `multipart/related; boundary=${boundary}`,
        })
      : new Blob([metadataPart, content, closingPart], {
          type: `multipart/related; boundary=${boundary}`,
        });

  const endpoint = existingFileId
    ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(
        existingFileId
      )}?uploadType=multipart&supportsAllDrives=true&fields=id,name,mimeType,size,modifiedTime,webViewLink`
    : `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,name,mimeType,size,modifiedTime,webViewLink`;

  const res = await driveFetch(endpoint, accessToken, {
    method: existingFileId ? 'PATCH' : 'POST',
    headers: {
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body: bodyBlob,
  });

  if (!res.ok) {
    throw new Error(await parseDriveError(res, `Gagal mengunggah "${fileName}" ke Google Drive.`));
  }

  return (await res.json()) as DriveFileItem;
}

export async function downloadDriveFileText(
  accessToken: string,
  fileId: string
): Promise<string> {
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
      fileId
    )}?alt=media&supportsAllDrives=true`,
    accessToken
  );

  if (!res.ok) {
    throw new Error(await parseDriveError(res, 'Gagal mengunduh file proyek dari Google Drive.'));
  }

  return await res.text();
}

export async function deleteDriveFile(accessToken: string, fileId: string): Promise<void> {
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
      fileId
    )}?supportsAllDrives=true`,
    accessToken,
    { method: 'DELETE' }
  );

  if (!res.ok) {
    throw new Error(await parseDriveError(res, 'Gagal menghapus file dari Google Drive.'));
  }
}
