import { RequestFailure, notifySessionExpired } from './ui-state';
import { Platform } from 'react-native';

import { clearAccessToken, getAccessToken } from './session';

function defaultApiBaseUrl() {
  if (Platform.OS === 'web') {
    const host = globalThis.location?.hostname || '';
    if (!host || host === 'localhost' || host === '127.0.0.1') return 'http://localhost:3000';
    if (host === 'staging.magicghar.com') return 'https://staging-api.magicghar.com';
    if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(host)) return `http://${host}:3000`;
    if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host)) return `http://${host}:3000`;
  }

  return 'https://api.magicghar.com';
}

export const API_BASE_URL = Platform.OS === 'web'
  ? defaultApiBaseUrl()
  : process.env.EXPO_PUBLIC_API_BASE_URL || defaultApiBaseUrl();
const REQUEST_TIMEOUT_MS = 15000;

async function fetchWithTimeout(url: string, options: RequestInit, timeoutMs = REQUEST_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function errorMessage(data: unknown, fallback: string) {
  if (typeof data === 'object' && data && 'message' in data) {
    const message = (data as { message?: unknown }).message;
    if (Array.isArray(message)) return message.join(', ');
    if (typeof message === 'string') return message;
  }
  return fallback;
}

export async function publicApiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetchWithTimeout(`${API_BASE_URL}${path}`, {
      ...options,
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    });
  } catch (failure) {
    if (failure instanceof Error && failure.name === 'AbortError') throw new RequestFailure('The server took too long to respond. Please try again.', 'timeout');
    if (Platform.OS === 'web' && globalThis.navigator?.onLine === false) throw new RequestFailure('No internet connection. Check your connection and try again.', 'offline');
    throw new RequestFailure('Unable to reach the server. Check your connection and try again.', 'error');
  }
  const data: unknown = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(errorMessage(data, 'Server error'));
  return data as T;
}

export async function apiFetch<T>(path: string, options: RequestInit = {}, timeoutMs = REQUEST_TIMEOUT_MS): Promise<T> {
  const token = await getAccessToken();
  if (!token) throw new Error('Please login to continue.');

  const method = String(options.method || 'GET').toUpperCase();
  const cacheSuffix = method === 'GET' || method === 'HEAD'
    ? `${path.includes('?') ? '&' : '?'}_t=${Date.now()}`
    : '';

  let response: Response;
  try {
    response = await fetchWithTimeout(`${API_BASE_URL}${path}${cacheSuffix}`, {
      ...options,
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-cache',
        Authorization: `Bearer ${token}`,
        ...(options.headers || {}),
      },
    }, timeoutMs);
  } catch (failure) {
    if (failure instanceof Error && failure.name === 'AbortError') throw new RequestFailure('The server took too long to respond. Please try again.', 'timeout');
    if (Platform.OS === 'web' && globalThis.navigator?.onLine === false) throw new RequestFailure('No internet connection. Check your connection and try again.', 'offline');
    throw new RequestFailure('Unable to reach the server. Check your connection and try again.', 'error');
  }

  const data: unknown = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401) {
      if (await getAccessToken() === token) { await clearAccessToken(); notifySessionExpired(); }
      throw new RequestFailure('Your session has expired. Please log in again.', 'session', 401);
    }
    throw new RequestFailure(errorMessage(data, 'Server error'), response.status === 403 ? 'permission' : 'error', response.status);
  }

  return data as T;
}
