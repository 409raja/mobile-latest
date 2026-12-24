import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

export type DailyWorkDisplay = { order: string[]; hidden: string[] };
export const emptyDailyWorkDisplay = (): DailyWorkDisplay => ({ order: [], hidden: [] });

export function dailyWorkDisplayKey(companyId?: string, userId?: string): string | null {
  if (!companyId || !userId) return null;
  return `daily_work_${companyId}_${userId}`.replace(/[^a-zA-Z0-9._-]/g, '_');
}

export async function readDailyWorkDisplay(key: string): Promise<DailyWorkDisplay> {
  const raw = Platform.OS === 'web' ? globalThis.localStorage?.getItem(key) : await SecureStore.getItemAsync(key);
  if (!raw) return emptyDailyWorkDisplay();
  const parsed = JSON.parse(raw);
  return {
    order: Array.isArray(parsed.order) ? [...new Set<string>(parsed.order.filter((value: unknown): value is string => typeof value === 'string'))] : [],
    hidden: Array.isArray(parsed.hidden) ? [...new Set<string>(parsed.hidden.filter((value: unknown): value is string => typeof value === 'string'))] : [],
  };
}

export async function saveDailyWorkDisplay(key: string, value: DailyWorkDisplay): Promise<void> {
  const raw = JSON.stringify(value);
  if (Platform.OS === 'web') { globalThis.localStorage.setItem(key, raw); return; }
  await SecureStore.setItemAsync(key, raw);
}

export function orderDailyWorkRows<T extends { employeeKey?: string }>(rows: T[], preferences: DailyWorkDisplay): T[] {
  const positions = new Map(preferences.order.map((key, index) => [key, index]));
  return [...rows].sort((a, b) => (positions.get(String(a.employeeKey || '')) ?? Number.MAX_SAFE_INTEGER) - (positions.get(String(b.employeeKey || '')) ?? Number.MAX_SAFE_INTEGER));
}
