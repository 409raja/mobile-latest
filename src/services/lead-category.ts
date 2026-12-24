import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { LeadMetric } from '../types/lead';

const KEY = 'mobile_new_lead_category';
const METRICS: LeadMetric[] = ['new', 'newPending', 'pending', 'today', 'future', 'dump', 'success', 'getNewNumber'];

export async function readLeadCategory(userId?: string): Promise<LeadMetric> {
  try {
    const raw = Platform.OS === 'web' ? globalThis.sessionStorage?.getItem(KEY) : await SecureStore.getItemAsync(KEY);
    const saved = raw ? JSON.parse(raw) : null;
    return saved?.userId === (userId || '') && METRICS.includes(saved.metric) ? saved.metric : 'new';
  } catch { return 'new'; }
}

export async function saveLeadCategory(metric: LeadMetric, userId?: string) {
  try {
    const raw = JSON.stringify({ metric, userId: userId || '' });
    if (Platform.OS === 'web') globalThis.sessionStorage?.setItem(KEY, raw);
    else await SecureStore.setItemAsync(KEY, raw);
  } catch { /* Navigation remains usable when storage is unavailable. */ }
}

export async function clearLeadCategory() {
  try {
    if (Platform.OS === 'web') globalThis.sessionStorage?.removeItem(KEY);
    else await SecureStore.deleteItemAsync(KEY);
  } catch { /* Logging out must still work when storage is unavailable. */ }
}
