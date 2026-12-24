import { Platform } from 'react-native';
import { File as NativeFile } from 'expo-file-system';
const types = ['image/jpeg', 'image/png', 'image/webp'];
export function validateProfileImage(type: string, size: number) {
  if (!types.includes(type) || size > 2 * 1024 * 1024 || size <= 0) throw new Error('Choose a JPG, PNG, or WEBP image up to 2 MB.');
}
export async function chooseProfileImage(): Promise<string | null> {
  if (Platform.OS !== 'web') {
    const result = await NativeFile.pickFileAsync({ mimeTypes: types });
    if (result.canceled) return null;
    const file = result.result;
    const type = file.type || (file.name.toLowerCase().endsWith('.webp') ? 'image/webp' : file.name.toLowerCase().endsWith('.png') ? 'image/png' : /\.jpe?g$/i.test(file.name) ? 'image/jpeg' : '');
    validateProfileImage(type, file.size);
    return 'data:' + type + ';base64,' + await file.base64();
  }
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = types.join(',');
    input.addEventListener('cancel', () => resolve(null));
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      if (!file) { resolve(null); return; }
      try { validateProfileImage(file.type, file.size); } catch (error) { reject(error); return; }
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Unable to read the image.'));
      reader.readAsDataURL(file);
    });
    input.click();
  });
}
