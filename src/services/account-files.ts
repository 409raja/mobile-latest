import { Platform } from 'react-native';
import { File as NativeFile, Paths, UploadType } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { API_BASE_URL } from './api';
import { getAccessToken } from './session';

type SelectedFile = { name: string; size: number; type: string; web?: File; native?: NativeFile };
async function chooseFiles(): Promise<SelectedFile[]> {
  if (Platform.OS !== 'web') {
    const result = await NativeFile.pickFileAsync({ multipleFiles: true });
    return result.canceled ? [] : result.result.map(file => ({ native: file, name: file.name, size: file.size, type: file.type }));
  }
  return new Promise(resolve => {
    const input = document.createElement('input');
    input.type = 'file'; input.multiple = true;
    input.addEventListener('change', () => resolve(Array.from(input.files || []).map(file => ({ web: file, name: file.name, size: file.size, type: file.type }))));
    input.addEventListener('cancel', () => resolve([]));
    input.click();
  });
}

export async function uploadAccountFiles(recordId: string) {
  const files = await chooseFiles();
  if (!files.length) return;
  if (files.length > 20 || files.some(file => file.size > 15 * 1024 * 1024)) throw new Error('Choose up to 20 files, each no larger than 15 MB.');
  const token = await getAccessToken();
  if (!token) throw new Error('Please login to continue.');
  const url = `${API_BASE_URL}/booking-lifecycle/records/${encodeURIComponent(recordId)}/files`;
  for (const file of files) {
    if (file.native) {
      const result = await file.native.upload(url, { uploadType: UploadType.MULTIPART, fieldName: 'files', mimeType: file.type, headers: { Authorization: `Bearer ${token}` } });
      if (result.status < 200 || result.status >= 300) throw new Error(`Could not upload ${file.name}. Refresh the record to check which files were saved.`);
    } else {
      const body = new FormData(); body.append('files', file.web!, file.name);
      const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), 60000);
      try { const result = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body, signal: controller.signal }); if (!result.ok) throw new Error(`Could not upload ${file.name}. Refresh the record to check which files were saved.`); }
      finally { clearTimeout(timer); }
    }
  }
}

export async function uploadBookingKycFile<T>(submissionId: string, metadata: Record<string, string>): Promise<T | null> {
  const files = await chooseFiles();
  if (!files.length) return null;
  if (files.length !== 1 || files[0].size > 10 * 1024 * 1024) throw new Error('Choose one document up to 10 MB.');
  const file = files[0], token = await getAccessToken();
  if (!token) throw new Error('Please login to continue.');
  const url = `${API_BASE_URL}/booking-kyc/submissions/${encodeURIComponent(submissionId)}/files?${new URLSearchParams(metadata)}`;
  let status: number, raw: string;
  if (file.native) {
    const response = await file.native.upload(url, { uploadType: UploadType.MULTIPART, fieldName: 'file', mimeType: file.type, headers: { Authorization: `Bearer ${token}` } });
    status = response.status; raw = response.body;
  } else {
    const body = new FormData(); body.append('file', file.web!, file.name);
    const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), 60000);
    try { const response = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body, signal: controller.signal }); status = response.status; raw = await response.text(); }
    finally { clearTimeout(timer); }
  }
  const data = JSON.parse(raw || '{}');
  if (status < 200 || status >= 300) throw new Error(Array.isArray(data.message) ? data.message.join(', ') : data.message || 'Document upload failed');
  return data as T;
}

export async function downloadAccountFile(path: string, filename: string, mimeType = 'application/octet-stream') {
  const token = await getAccessToken();
  if (!token) throw new Error('Please login to continue.');
  const safeName = filename.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').slice(0, 150) || 'document';
  if (Platform.OS !== 'web') {
    if (!await Sharing.isAvailableAsync()) throw new Error('File sharing is unavailable on this device.');
    const file = await NativeFile.downloadFileAsync(`${API_BASE_URL}${path}`, new NativeFile(Paths.cache, safeName), { headers: { Authorization: `Bearer ${token}` }, idempotent: true });
    await Sharing.shareAsync(file.uri, { mimeType });
  } else {
    const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), 30000);
    try {
      const response = await fetch(`${API_BASE_URL}${path}`, { headers: { Authorization: `Bearer ${token}` }, signal: controller.signal });
      if (!response.ok) throw new Error('Unable to download this document.');
      const url = URL.createObjectURL(await response.blob()); const anchor = document.createElement('a'); anchor.href = url; anchor.download = safeName; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    } finally { clearTimeout(timer); }
  }
}
