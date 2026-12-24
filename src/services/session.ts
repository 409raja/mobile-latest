import { File, Paths } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const TOKEN_KEY = 'mobile_token';
const USER_KEY = 'mobile_user';
const COMPANY_KEY = 'mobile_company_key';
const DEVICE_KEY = 'mobile_device_id';

export type StoredUser = {
  company_id?: string;
  company_name?: string;
  profile_image?: string | null;
  id?: string;
  employee_id?: string;
  name?: string;
  email?: string;
  phone?: string;
  mobile?: string;
  role?: string;
  employee?: { phone?: string; mobile?: string };
  employee_name?: string;
};

export async function getAccessToken() {
  if (Platform.OS === 'web') {
    return globalThis.localStorage?.getItem(TOKEN_KEY) || globalThis.localStorage?.getItem('token') || null;
  }

  return SecureStore.getItemAsync(TOKEN_KEY);
}

export async function saveAccessToken(token: string) {
  if (Platform.OS === 'web') {
    globalThis.localStorage?.setItem(TOKEN_KEY, token);
    return;
  }

  await SecureStore.setItemAsync(TOKEN_KEY, token);
}

export async function clearAccessToken() {
  if (Platform.OS === 'web') {
    globalThis.localStorage?.removeItem(TOKEN_KEY);
    globalThis.localStorage?.removeItem('token');
    return;
  }

  await SecureStore.deleteItemAsync(TOKEN_KEY);
}

export async function getStoredUser(): Promise<StoredUser | null> {
  const raw = Platform.OS === 'web'
    ? globalThis.localStorage?.getItem(USER_KEY) || globalThis.localStorage?.getItem('user')
    : await SecureStore.getItemAsync(USER_KEY);

  if (!raw) return null;
  try {
    return JSON.parse(raw) as StoredUser;
  } catch {
    return null;
  }
}

export async function saveStoredUser(user: StoredUser) {
  let stored = user;
  if (Platform.OS !== 'web' && user.profile_image?.startsWith('data:image/')) {
    const match = user.profile_image.match(/^data:image\/(jpeg|png|webp);base64,(.+)$/s);
    if (match) {
      const file = new File(Paths.document, 'profile-avatar.' + (match[1] === 'jpeg' ? 'jpg' : match[1]));
      file.write(match[2], { encoding: 'base64' });
      stored = { ...user, profile_image: file.uri };
    }
  }
  const value = JSON.stringify(stored);
  if (Platform.OS === 'web') {
    globalThis.localStorage?.setItem(USER_KEY, value);
    return;
  }
  await SecureStore.setItemAsync(USER_KEY, value);
}

async function readValue(key: string) {
  return Platform.OS === 'web' ? globalThis.localStorage?.getItem(key) || null : SecureStore.getItemAsync(key);
}

async function writeValue(key: string, value: string) {
  if (Platform.OS === 'web') { globalThis.localStorage?.setItem(key, value); return; }
  await SecureStore.setItemAsync(key, value);
}

export function getStoredCompanyKey() { return readValue(COMPANY_KEY); }
export function saveStoredCompanyKey(value: string) { return writeValue(COMPANY_KEY, value); }
export async function clearStoredCompanyKey() {
  if (Platform.OS === 'web') { globalThis.localStorage?.removeItem(COMPANY_KEY); return; }
  await SecureStore.deleteItemAsync(COMPANY_KEY);
}

export async function getOrCreateDeviceId() {
  const existing = await readValue(DEVICE_KEY);
  if (existing) return existing;
  const value = `rn-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
  await writeValue(DEVICE_KEY, value);
  return value;
}

export async function clearSession() {
  await clearAccessToken();
  if (Platform.OS === 'web') {
    [USER_KEY, 'user', 'user_id', 'role', 'name'].forEach((key) => globalThis.localStorage?.removeItem(key));
    return;
  }
  await SecureStore.deleteItemAsync(USER_KEY);
}
