import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { apiFetch } from './api';

export type BookingKycAlert = { id: string; title: string; message: string; read: boolean; submission_id: string; created_at: string };
const listeners = new Set<() => void>();
function notifyChanged() { listeners.forEach(listener => listener()); }

export function useBookingKycAlerts() {
  const [items, setItems] = useState<BookingKycAlert[]>([]), [unread, setUnread] = useState(0), [error, setError] = useState('');
  const mounted = useRef(false), sequence = useRef(0);
  const load = useCallback(async () => {
    const request = ++sequence.current;
    try {
      const result = await apiFetch<{ items: BookingKycAlert[]; unread: number }>('/booking-kyc/alerts');
      if (mounted.current && request === sequence.current) { setItems(Array.isArray(result.items) ? result.items : []); setUnread(Math.max(0, Number(result.unread) || 0)); setError(''); }
    } catch { if (mounted.current && request === sequence.current) setError('Unable to load Booking & KYC alerts.'); }
  }, []);
  useEffect(() => {
    mounted.current = true; let active = true; const refresh = () => { if (active) void load(); };
    listeners.add(refresh); refresh();
    const timer = setInterval(() => { if (AppState.currentState === 'active') refresh(); }, 30000);
    const app = AppState.addEventListener('change', state => { if (state === 'active') refresh(); });
    return () => { active = false; mounted.current = false; sequence.current++; listeners.delete(refresh); clearInterval(timer); app.remove(); };
  }, [load]);
  const read = useCallback(async (id: string) => {
    await apiFetch(`/booking-kyc/alerts/${encodeURIComponent(id)}/read`, { method: 'PATCH' });
    notifyChanged();
  }, []);
  const readAll = useCallback(async () => {
    await apiFetch('/booking-kyc/alerts/read-all', { method: 'PATCH' });
    notifyChanged();
  }, []);
  return { items, unread, error, refresh: load, read, readAll };
}
