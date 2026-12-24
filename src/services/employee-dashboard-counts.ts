import { StoredUser } from './session';

export function employeeDashboardCounts(data: Record<string, unknown>, user: StoredUser | null) {
  const keys = [user?.id, user?.employee_id, user?.name, user?.employee_name, user?.email].filter(Boolean).map(value => String(value).trim().toLowerCase());
  const rows = data.byEmployee && typeof data.byEmployee === 'object' ? Object.entries(data.byEmployee) : [];
  const own = rows.find(([name, bucket]) => keys.includes(name.trim().toLowerCase()) || keys.includes(String(bucket?.assignedTo || '').trim().toLowerCase()))?.[1];
  // Use the same employee row as desktop; summary is the legacy own-scope fallback.
  const bucket = own || data;
  const count = (key: string) => Number(bucket[key] || 0);
  return { New: own ? count('new') : count('new') + count('uploadedNew'), 'New Pending': count('newPending'), Pending: count('pending'), Today: count('today'), Future: count('future'), Dump: count('dump'), Success: count('booking'), Outbound: count('getNewNumber') > 0 ? 1 : 0 };
}
