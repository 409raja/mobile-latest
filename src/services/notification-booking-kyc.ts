const listeners = new Set<(id: string) => void>();
export function onBookingKycNotification(listener: (id: string) => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
export function openBookingKycNotification(id: string) { if (/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(id)) listeners.forEach(listener => listener(id)); }
