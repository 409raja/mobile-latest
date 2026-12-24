import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, RefreshControl, SafeAreaView, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text, TextInput } from '../font/AppTypography';
import { apiFetch } from '../services/api';
import { ThemeColors } from '../theme/colors';
import { AppTab } from '../types/navigation';
import { BottomNavigation } from './BottomNavigation';
import { dailyWorkDisplayKey, DailyWorkDisplay, emptyDailyWorkDisplay, orderDailyWorkRows, readDailyWorkDisplay } from '../services/daily-work-display';
import { StoredUser } from '../services/session';
import { useNestedBack } from '../hooks/useNestedBack';

type Row = { employeeKey: string; employee: string; days?: Record<string, number>; avg: number };
type Report = { rows: Row[]; averageDays: number };
const EMPLOYEE_WIDTH = 130, DAY_WIDTH = 48, ROW_HEIGHT = 48;
const dateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export function MonthlyWorkReport({ theme, onBack, onNavigate, user }: { theme: ThemeColors; onBack: () => void; onNavigate: (tab: AppTab) => void; user: StoredUser | null }) {
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [query, setQuery] = useState('');
  const [data, setData] = useState<Report | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [display, setDisplay] = useState<DailyWorkDisplay>(emptyDailyWorkDisplay);
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState(() => new Date().getFullYear());
  const header = useRef<ScrollView>(null);
  const request = useRef(0);
  const start = new Date(month.getFullYear(), month.getMonth(), 1);
  const last = new Date(month.getFullYear(), month.getMonth() + 1, 0);
  const now = new Date();
  const end = last > now ? now : last;
  const monthStart = dateKey(start), monthEnd = dateKey(end);
  const days = Array.from({ length: last.getDate() }, (_, i) => i + 1);
  const monthLabel = start.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  const load = useCallback(async () => {
    const id = ++request.current; setLoading(true); setError(''); setData(null);
    try {
      const params = new URLSearchParams({ view: 'hourly', period: 'custom', fromDate: monthStart, toDate: monthEnd });
      const result = await apiFetch<Report>(`/leads/reports/daily-work?${params}`);
      if (id !== request.current) return;
      if (!Array.isArray(result.rows) || result.rows.some(row => !row.days || typeof row.days !== 'object')) throw new Error('Monthly day-wise data is unavailable. Update the backend and try again.');
      setData(result);
    } catch (failure) { if (id === request.current) { setData(null); setError(failure instanceof Error ? failure.message : 'Unable to load monthly work.'); } }
    finally { if (id === request.current) setLoading(false); }
  }, [monthStart, monthEnd]);
  useEffect(() => { void load(); return () => { request.current++; }; }, [load]);
  const storageKey = dailyWorkDisplayKey(user?.company_id, user?.id);
  useEffect(() => { let active = true; setDisplay(emptyDailyWorkDisplay()); if (!storageKey) return () => { active = false; }; readDailyWorkDisplay(storageKey).then(value => { if (active) setDisplay(value); }).catch(() => {}); return () => { active = false; }; }, [storageKey]);
  useNestedBack(monthPickerOpen, 'Reports', 'monthly-month-picker', () => setMonthPickerOpen(false));
  const orderedEmployees = orderDailyWorkRows(data?.rows || [], display);
  const rows = orderedEmployees.filter(row => !display.hidden.includes(row.employeeKey) && row.employee.toLowerCase().includes(query.trim().toLowerCase()));
  const nextDisabled = month.getFullYear() === now.getFullYear() && month.getMonth() === now.getMonth();
  const cell = (width: number, background: string) => ({ width, height: ROW_HEIGHT, justifyContent: 'center' as const, alignItems: 'center' as const, borderRightWidth: 1, borderBottomWidth: 1, borderColor: theme.surfaceBorder, backgroundColor: background });

  return <SafeAreaView style={{ flex: 1, backgroundColor: theme.background }}><View style={{ flex: 1 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderBottomWidth: 1, borderColor: theme.surfaceBorder }}><Pressable accessibilityLabel="Back" onPress={onBack}><Ionicons name="chevron-back" size={25} color={theme.text} /></Pressable><View style={{ flex: 1 }}><Text style={{ color: theme.text, fontSize: 20, fontWeight: '700' }}>Monthly Work</Text><Text style={{ color: theme.textMuted, fontSize: 12 }}>Employee-wise follow-up activity</Text></View><Pressable accessibilityLabel="Refresh" onPress={() => void load()}><Ionicons name="refresh" size={21} color={theme.primary} /></Pressable></View>
    <View style={{ padding: 12, gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderColor: theme.surfaceBorder, borderRadius: 10, backgroundColor: theme.surface }}><Pressable accessibilityLabel="Previous month" onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} style={{ padding: 8 }}><Ionicons name="chevron-back" size={18} color={theme.primary} /></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Select month and year" onPress={() => { setPickerYear(month.getFullYear()); setMonthPickerOpen(true); }} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: 8 }}><Ionicons name="calendar-outline" size={15} color={theme.primary} /><Text numberOfLines={1} style={{ flexShrink: 1, color: theme.text, fontWeight: '700', fontSize: 12 }}>{monthLabel}</Text></Pressable><Pressable accessibilityLabel="Next month" disabled={nextDisabled} onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} style={{ padding: 8, opacity: nextDisabled ? 0.3 : 1 }}><Ionicons name="chevron-forward" size={18} color={theme.primary} /></Pressable></View>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: theme.surfaceBorder, backgroundColor: theme.surface, borderRadius: 10, paddingHorizontal: 10 }}><Ionicons name="search-outline" size={18} color={theme.textMuted} /><TextInput accessibilityLabel="Search employee" placeholder="Search employee" placeholderTextColor={theme.textMuted} value={query} onChangeText={setQuery} style={{ flex: 1, color: theme.text, padding: 10 }} /></View>
    </View>
    {loading && !data ? <ActivityIndicator color={theme.primary} /> : error ? <Text style={{ color: theme.danger, padding: 16 }}>{error}</Text> : <View style={{ flex: 1, paddingHorizontal: 12 }}><Text style={{ color: theme.textMuted, fontSize: 11, marginBottom: 8 }}>Average per calendar day through {monthEnd}. Swipe sideways for dates.</Text><View style={{ flexDirection: 'row' }}><View style={cell(EMPLOYEE_WIDTH, theme.primary)}><Text style={{ color: '#fff', fontWeight: '700' }}>Employee</Text></View><ScrollView horizontal ref={header} style={{ flex: 1 }} scrollEnabled={false} showsHorizontalScrollIndicator={false}><View style={{ flexDirection: 'row' }}>{days.map(day => <View key={day} style={cell(DAY_WIDTH, theme.primary)}><Text style={{ color: '#fff', fontWeight: '700' }}>{day}</Text></View>)}<View style={cell(64, theme.primary)}><Text style={{ color: '#fff', fontWeight: '700' }}>Avg</Text></View></View></ScrollView></View><ScrollView refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} tintColor={theme.primary} />}><View style={{ flexDirection: 'row' }}><View>{rows.map(row => <View key={row.employeeKey} style={[cell(EMPLOYEE_WIDTH, theme.surface), { alignItems: 'flex-start', paddingHorizontal: 8 }]}><Text numberOfLines={2} style={{ color: theme.text, fontWeight: '600', fontSize: 12 }}>{row.employee}</Text></View>)}</View><ScrollView horizontal style={{ flex: 1 }} scrollEventThrottle={16} onScroll={event => header.current?.scrollTo({ x: event.nativeEvent.contentOffset.x, animated: false })} showsHorizontalScrollIndicator><View>{rows.map(row => <View key={row.employeeKey} style={{ flexDirection: 'row' }}>{days.map(day => { const dayDate = new Date(month.getFullYear(), month.getMonth(), day); const future = dayDate > now; return <View key={day} style={cell(DAY_WIDTH, theme.surface)}><Text style={{ color: future ? theme.textMuted : theme.text }}>{future ? '—' : row.days?.[dateKey(dayDate)] || 0}</Text></View>; })}<View style={cell(64, theme.surfaceRaised)}><Text style={{ color: theme.primary, fontWeight: '700' }}>{row.avg}</Text></View></View>)}</View></ScrollView></View>{!loading && !rows.length && <Text style={{ color: theme.textMuted, padding: 16 }}>No matching employees.</Text>}</ScrollView></View>}
    <Modal transparent animationType="fade" visible={monthPickerOpen} onRequestClose={() => setMonthPickerOpen(false)}><SafeAreaView style={{ flex: 1, justifyContent: 'center', padding: 20, backgroundColor: '#0008' }}><Pressable style={StyleSheet.absoluteFill} onPress={() => setMonthPickerOpen(false)} /><View style={{ width: '100%', maxWidth: 400, alignSelf: 'center', padding: 16, borderRadius: 16, backgroundColor: theme.background, borderWidth: 1, borderColor: theme.surfaceBorder }}><View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><Text style={{ color: theme.text, fontWeight: '700', fontSize: 18 }}>Select month</Text><Pressable accessibilityLabel="Close month picker" onPress={() => setMonthPickerOpen(false)}><Ionicons name="close" size={24} color={theme.text} /></Pressable></View><View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginVertical: 12 }}><Pressable accessibilityLabel="Previous year" disabled={pickerYear <= 1900} onPress={() => setPickerYear(year => year - 1)} style={{ padding: 8, opacity: pickerYear <= 1900 ? 0.3 : 1 }}><Ionicons name="chevron-back" size={20} color={theme.primary} /></Pressable><Text style={{ color: theme.text, fontWeight: '700', fontSize: 16 }}>{pickerYear}</Text><Pressable accessibilityLabel="Next year" disabled={pickerYear >= now.getFullYear()} onPress={() => setPickerYear(year => year + 1)} style={{ padding: 8, opacity: pickerYear >= now.getFullYear() ? 0.3 : 1 }}><Ionicons name="chevron-forward" size={20} color={theme.primary} /></Pressable></View><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{Array.from({ length: 12 }, (_, index) => { const future = pickerYear === now.getFullYear() && index > now.getMonth(); const selected = pickerYear === month.getFullYear() && index === month.getMonth(); const name = new Date(2000, index, 1).toLocaleDateString('en-IN', { month: 'short' }); return <Pressable key={name} accessibilityRole="button" accessibilityLabel={`${name} ${pickerYear}`} accessibilityState={{ selected, disabled: future }} disabled={future} onPress={() => { setMonth(new Date(pickerYear, index, 1)); setMonthPickerOpen(false); }} style={{ width: '31%', paddingVertical: 12, alignItems: 'center', borderWidth: 1, borderRadius: 9, borderColor: selected ? theme.primary : theme.surfaceBorder, backgroundColor: selected ? theme.primary : theme.surface, opacity: future ? 0.35 : 1 }}><Text style={{ color: selected ? '#fff' : theme.text, fontWeight: '600' }}>{name}</Text></Pressable>; })}</View></View></SafeAreaView></Modal>
    <BottomNavigation activeTab="Reports" onSelect={onNavigate} theme={theme} />
  </View></SafeAreaView>;
}
