import { useState } from 'react';
import { Modal, Pressable, SafeAreaView, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '../font/AppTypography';
import { ThemeColors } from '../theme/colors';
import { DashboardCalendar } from './DashboardCalendar';
import { useNestedBack } from '../hooks/useNestedBack';

export type EmployeeDateRange = { fromDate?: string; toDate?: string };
const choices = ['All Time', 'Today', 'Tomorrow', 'Yesterday', 'This Week', 'This Month', 'Last 3 Months', 'Last 6 Months', 'This Year', 'Custom range'] as const;
const key = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
export function employeePeriodRange(choice: string, today = new Date()): EmployeeDateRange {
  const day = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (choice === 'All Time') return {};
  if (choice === 'Tomorrow' || choice === 'Yesterday') day.setDate(day.getDate() + (choice === 'Tomorrow' ? 1 : -1));
  let from = new Date(day), to = new Date(day);
  if (choice === 'This Week') { from.setDate(from.getDate() - (from.getDay() + 6) % 7); to.setDate(from.getDate() + 6); }
  if (choice === 'This Month') { from = new Date(day.getFullYear(), day.getMonth(), 1); to = new Date(day.getFullYear(), day.getMonth() + 1, 0); }
  if (choice === 'Last 3 Months' || choice === 'Last 6 Months') from = new Date(day.getFullYear(), day.getMonth() - (choice === 'Last 3 Months' ? 2 : 5), 1);
  if (choice === 'This Year') { from = new Date(day.getFullYear(), 0, 1); to = new Date(day.getFullYear(), 11, 31); }
  return { fromDate: key(from), toDate: key(to) };
}

export function EmployeeReportPeriod({ theme, onChange }: { theme: ThemeColors; onChange: (range: EmployeeDateRange) => void }) {
  const [choice, setChoice] = useState<string>('All Time');
  const [open, setOpen] = useState(false);
  const [picker, setPicker] = useState<'from' | 'to' | null>(null);
  const [from, setFrom] = useState(() => key(new Date()));
  const [to, setTo] = useState(() => key(new Date()));
  const [error, setError] = useState('');
  useNestedBack(open, 'Reports', 'employee-period', () => setOpen(false));
  useNestedBack(Boolean(picker), 'Reports', 'employee-period-date', () => setPicker(null));
  const choose = (value: string) => { setChoice(value); setOpen(false); setError(''); if (value !== 'Custom range') onChange(employeePeriodRange(value)); };
  const date = picker === 'from' ? from : to;
  return <View style={{ flex: 1, minWidth: 0 }}><Text style={{ color: theme.textMuted, fontSize: 11, fontWeight: '700', marginBottom: 5 }} fontCategory="label">PERIOD</Text><Pressable accessibilityRole="button" accessibilityLabel="Select report period" onPress={() => setOpen(true)} style={{ height: 44, borderWidth: 1, borderColor: theme.surfaceBorder, borderRadius: 10, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: theme.surface }}><Text numberOfLines={1} style={{ color: theme.text, flex: 1, fontSize: 13, fontWeight: '600' }} fontCategory="content">{choice}</Text><Ionicons name="chevron-down" size={18} color={theme.textMuted} /></Pressable>
    {choice === 'Custom range' && <View style={{ marginTop: 7, gap: 6 }}><Pressable onPress={() => setPicker('from')} style={{ padding: 8, borderWidth: 1, borderColor: theme.surfaceBorder, borderRadius: 8 }}><Text style={{ color: theme.text, fontSize: 12 }}>From: {from}</Text></Pressable><Pressable onPress={() => setPicker('to')} style={{ padding: 8, borderWidth: 1, borderColor: theme.surfaceBorder, borderRadius: 8 }}><Text style={{ color: theme.text, fontSize: 12 }}>To: {to}</Text></Pressable><Pressable onPress={() => { if (from > to) { setError('From date must be before To date.'); return; } setError(''); onChange({ fromDate: from, toDate: to }); }} style={{ padding: 8, borderRadius: 8, backgroundColor: theme.primary, alignItems: 'center' }}><Text style={{ color: '#fff', fontWeight: '700' }}>Apply</Text></Pressable>{!!error && <Text style={{ color: theme.danger, fontSize: 12 }}>{error}</Text>}</View>}
    <Modal transparent animationType="fade" visible={open} onRequestClose={() => setOpen(false)}><SafeAreaView style={{ flex: 1, backgroundColor: '#0008', justifyContent: 'flex-end' }}><Pressable style={StyleSheet.absoluteFill} onPress={() => setOpen(false)} /><View style={{ maxHeight: '75%', backgroundColor: theme.background, borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 16 }}><View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}><Text style={{ color: theme.text, fontWeight: '700', fontSize: 18 }}>Select Period</Text><Pressable accessibilityLabel="Close period selector" onPress={() => setOpen(false)}><Ionicons name="close" size={24} color={theme.text} /></Pressable></View><ScrollView>{choices.map(item => <Pressable key={item} onPress={() => choose(item)} style={{ paddingVertical: 12, flexDirection: 'row', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth, borderColor: theme.surfaceBorder }}><Text style={{ color: theme.text }}>{item}</Text>{choice === item && <Ionicons name="checkmark-circle" size={19} color={theme.primary} />}</Pressable>)}</ScrollView></View></SafeAreaView></Modal>
    <DashboardCalendar visible={picker !== null} selectedDate={new Date(`${date}T12:00:00`)} title={picker === 'from' ? 'Select From Date' : 'Select To Date'} subtitle="Select report date" onClose={() => setPicker(null)} onSelect={value => { if (picker === 'from') setFrom(key(value)); else setTo(key(value)); setPicker(null); }} theme={theme} />
  </View>;
}
