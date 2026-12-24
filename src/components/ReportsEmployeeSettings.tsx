import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable } from 'react-native';
import { Text } from '../font/AppTypography';
import { apiFetch } from '../services/api';
import { DailyWorkDisplay, dailyWorkDisplayKey, emptyDailyWorkDisplay, readDailyWorkDisplay, saveDailyWorkDisplay } from '../services/daily-work-display';
import { StoredUser } from '../services/session';
import { ThemeColors } from '../theme/colors';
import { EmployeePriorityPicker } from './EmployeePriorityPicker';

type Employee = { employeeKey: string; employee: string };
export function ReportsEmployeeSettings({ user, theme }: { user: StoredUser | null; theme: ThemeColors }) {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [display, setDisplay] = useState<DailyWorkDisplay>(emptyDailyWorkDisplay);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  const generation = useRef(0);
  const storageKey = dailyWorkDisplayKey(user?.company_id, user?.id);
  const load = useCallback(async () => {
    const current = ++generation.current;
    setReady(false); setLoadError(''); setSaveError('');
    try {
      const [response, preferences] = await Promise.all([
        apiFetch<{ rows: Employee[] }>('/leads/reports/daily-work?view=hourly&period=today'),
        storageKey ? readDailyWorkDisplay(storageKey) : Promise.resolve(emptyDailyWorkDisplay()),
      ]);
      if (!Array.isArray(response.rows)) throw new Error('Employee list unavailable');
      if (current === generation.current) { setEmployees(response.rows); setDisplay(preferences); setReady(true); }
    } catch { if (current === generation.current) setLoadError('Employees unavailable · Retry'); }
  }, [storageKey]);
  useEffect(() => { void load(); return () => { generation.current++; }; }, [load]);
  const update = (next: DailyWorkDisplay) => {
    setDisplay(next);
    if (!storageKey) { setSaveError('Preferences are available for this session only.'); return; }
    setSaveError('');
    saveQueue.current = saveQueue.current.catch(() => {}).then(() => saveDailyWorkDisplay(storageKey, next)).catch(() => setSaveError('Could not save preferences on this device.'));
  };
  if (loadError) return <Pressable accessibilityLabel="Retry employee settings" onPress={() => void load()}><Text style={{ color: theme.danger, fontSize: 11 }}>{loadError}</Text></Pressable>;
  return <EmployeePriorityPicker employees={employees} display={display} onChange={update} error={saveError} disabled={!ready} theme={theme} />;
}
