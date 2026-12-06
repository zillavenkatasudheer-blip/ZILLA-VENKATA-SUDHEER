import { ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import { storage } from '../firebase';

export const MAX_UPLOAD_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB (when Firebase Storage is enabled)
export const MAX_FIRESTORE_DOC_FILE_BYTES = 600 * 1024; // 600 KB raw (~800 KB base64, safely under Firestore 1 MiB limit)
const MAX_INLINE_IMAGE_DATA_URL_BYTES = 680 * 1024; // ~664 KB UTF-8 data URL
const STORAGE_CONNECT_TIMEOUT_MS = 4500;

export const SUPPORTED_DOCUMENT_ACCEPT =
  '.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,image/*';

export interface UploadedFileResult {
  downloadUrl: string;
  storagePath: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  fileType: string;
  storageMode: 'firebase-storage' | 'firestore-inline';
}

// Remember if the Firebase Storage bucket is unavailable/unprovisioned during this session
// so subsequent uploads do not stall waiting for retries.
let firebaseStorageUnavailable = false;

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const val = bytes / Math.pow(1024, i);
  return `${val.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

export function inferFileType(fileName: string, mimeType: string): string {
  if (mimeType.startsWith('image/')) return 'image';
  if (mimeType.startsWith('video/')) return 'video';
  if (mimeType.startsWith('audio/')) return 'audio';
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.pdf')) return 'pdf';
  if (lower.endsWith('.docx')) return 'docx';
  if (lower.endsWith('.doc')) return 'doc';
  if (lower.endsWith('.pptx') || lower.endsWith('.ppt')) return 'ppt';
  if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) return 'xls';
  if (lower.endsWith('.txt')) return 'txt';
  return 'file';
}

export function mapStorageError(err: any): string {
  const code = err?.code || '';
  if (code === 'storage/unauthorized') {
    return 'Firebase Storage permission denied (storage/unauthorized). Please verify your Firebase Storage security rules allow authenticated uploads.';
  }
  if (code === 'storage/bucket-not-found' || code === 'storage/project-not-found') {
    return 'Firebase Storage bucket is not enabled yet. Please enable Storage in the Firebase Console for project zilla-campus.';
  }
  if (code === 'storage/quota-exceeded') {
    return 'Firebase Storage quota exceeded. Please check your Firebase project storage quota.';
  }
  if (code === 'storage/canceled') {
    return 'File upload was canceled.';
  }
  if (code === 'storage/retry-limit-exceeded') {
    return 'Firebase Storage upload timed out (the Storage bucket may not be enabled in Firebase Console yet, or the connection dropped).';
  }
  return err?.message || 'File upload to Firebase Storage failed.';
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read file data.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read selected file from device.'));
    reader.readAsDataURL(file);
  });
}

async function compressImageForFirestore(
  file: File,
  onProgress?: (percent: number) => void
): Promise<{ dataUrl: string; mimeType: string; approxBytes: number }> {
  onProgress?.(35);
  const rawDataUrl = await readFileAsDataUrl(file);
  onProgress?.(55);

  if (rawDataUrl.length <= MAX_INLINE_IMAGE_DATA_URL_BYTES) {
    onProgress?.(100);
    return {
      dataUrl: rawDataUrl,
      mimeType: file.type || 'image/jpeg',
      approxBytes: file.size,
    };
  }

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      try {
        const attempts: Array<{ maxDim: number; quality: number }> = [
          { maxDim: 1600, quality: 0.82 },
          { maxDim: 1400, quality: 0.72 },
          { maxDim: 1200, quality: 0.62 },
          { maxDim: 1000, quality: 0.52 },
          { maxDim: 800, quality: 0.45 },
        ];

        for (const attempt of attempts) {
          const scale = Math.min(1, attempt.maxDim / Math.max(img.width, img.height));
          const targetW = Math.max(1, Math.round(img.width * scale));
          const targetH = Math.max(1, Math.round(img.height * scale));

          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Canvas context unavailable for image compression.'));
            return;
          }
          ctx.drawImage(img, 0, 0, targetW, targetH);
          const candidateUrl = canvas.toDataURL('image/jpeg', attempt.quality);
          if (candidateUrl.length <= MAX_INLINE_IMAGE_DATA_URL_BYTES) {
            onProgress?.(100);
            resolve({
              dataUrl: candidateUrl,
              mimeType: 'image/jpeg',
              approxBytes: Math.round((candidateUrl.length * 3) / 4),
            });
            return;
          }
        }

        reject(
          new Error(
            'Image is too large to store inline in Firestore. Please choose a smaller image or enable Firebase Storage in Firebase Console.'
          )
        );
      } catch (err: any) {
        reject(new Error(err?.message || 'Image compression failed.'));
      }
    };
    img.onerror = () => reject(new Error('Selected file could not be decoded as a valid image.'));
    img.src = rawDataUrl;
  });
}

async function prepareFirestoreInlineUpload(
  file: File,
  folderPath: string,
  onProgress?: (percent: number) => void
): Promise<UploadedFileResult> {
  const sanitizedName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = `firestore-inline/${folderPath}/${Date.now()}_${sanitizedName}`;

  if (file.type.startsWith('image/')) {
    const compressed = await compressImageForFirestore(file, onProgress);
    return {
      downloadUrl: compressed.dataUrl,
      storagePath,
      fileName: file.name,
      fileSize: compressed.approxBytes,
      mimeType: compressed.mimeType,
      fileType: 'image',
      storageMode: 'firestore-inline',
    };
  }

  if (file.size <= MAX_FIRESTORE_DOC_FILE_BYTES) {
    onProgress?.(40);
    const dataUrl = await readFileAsDataUrl(file);
    onProgress?.(100);
    return {
      downloadUrl: dataUrl,
      storagePath,
      fileName: file.name,
      fileSize: file.size,
      mimeType: file.type || 'application/octet-stream',
      fileType: inferFileType(file.name, file.type || ''),
      storageMode: 'firestore-inline',
    };
  }

  throw new Error(
    `Firebase Storage is not enabled on project zilla-campus yet. Images and documents up to ${formatFileSize(
      MAX_FIRESTORE_DOC_FILE_BYTES
    )} upload automatically via Firestore; for larger files (${formatFileSize(
      file.size
    )}), enable Firebase Storage in the Firebase Console.`
  );
}

function tryFirebaseStorageUpload(
  file: File,
  folderPath: string,
  onProgress?: (percent: number) => void
): Promise<UploadedFileResult> {
  return new Promise((resolve, reject) => {
    const sanitizedName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `${folderPath}/${Date.now()}_${sanitizedName}`;
    const storageRef = ref(storage, storagePath);

    const uploadTask = uploadBytesResumable(storageRef, file, {
      contentType: file.type || 'application/octet-stream',
    });

    let settled = false;
    let receivedTransferProgress = false;

    // Fast fail-over if Firebase Storage bucket is unprovisioned (returns 404/CORS)
    // instead of letting the SDK hang for 2+ minutes before retry-limit-exceeded.
    const connectTimer = setTimeout(() => {
      if (!settled && !receivedTransferProgress) {
        settled = true;
        try {
          uploadTask.cancel();
        } catch {
          // Ignore cancel error
        }
        const timeoutErr: any = new Error('Firebase Storage bucket did not respond.');
        timeoutErr.code = 'storage/bucket-unavailable';
        reject(timeoutErr);
      }
    }, STORAGE_CONNECT_TIMEOUT_MS);

    const clearTimer = () => clearTimeout(connectTimer);

    uploadTask.on(
      'state_changed',
      (snapshot) => {
        if (snapshot.bytesTransferred > 0) {
          receivedTransferProgress = true;
          clearTimer();
        }
        if (snapshot.totalBytes > 0) {
          const pct = Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100);
          onProgress?.(pct);
        }
      },
      (error) => {
        clearTimer();
        if (settled) return;
        settled = true;
        reject(error);
      },
      async () => {
        clearTimer();
        if (settled) return;
        settled = true;
        try {
          const downloadUrl = await getDownloadURL(uploadTask.snapshot.ref);
          resolve({
            downloadUrl,
            storagePath,
            fileName: file.name,
            fileSize: file.size,
            mimeType: file.type || 'application/octet-stream',
            fileType: inferFileType(file.name, file.type || ''),
            storageMode: 'firebase-storage',
          });
        } catch (err) {
          reject(err);
        }
      }
    );
  });
}

export async function uploadFileToStorage(
  file: File,
  folderPath: string,
  onProgress?: (percent: number) => void
): Promise<UploadedFileResult> {
  if (file.size > MAX_UPLOAD_SIZE_BYTES) {
    throw new Error(`File exceeds maximum allowed size of ${formatFileSize(MAX_UPLOAD_SIZE_BYTES)}.`);
  }

  if (!firebaseStorageUnavailable) {
    try {
      return await tryFirebaseStorageUpload(file, folderPath, onProgress);
    } catch (err: any) {
      const code = err?.code || '';
      const isBucketUnavailable =
        code === 'storage/bucket-unavailable' ||
        code === 'storage/bucket-not-found' ||
        code === 'storage/project-not-found' ||
        code === 'storage/retry-limit-exceeded' ||
        code === 'storage/unauthorized' ||
        code === 'storage/unknown';

      if (!isBucketUnavailable) {
        throw new Error(mapStorageError(err));
      }

      firebaseStorageUnavailable = true;
    }
  }

  // Fallback to real Firestore-synced upload (compressed HD images or documents <= 600 KB)
  return prepareFirestoreInlineUpload(file, folderPath, onProgress);
}
