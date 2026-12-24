import { Text } from '../font/AppTypography';
import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Modal, Pressable, SafeAreaView, StyleSheet, View } from 'react-native';

import { Select } from './NativePage';
import { ThemeColors } from '../theme/colors';
import { useFontSettings } from '../font/FontSettingsContext';

type Props = { maxDate?: Date; selectYear?: boolean; minDate?: Date; onClose: () => void; onSelect: (date: Date) => void; selectedDate: Date; subtitle?: string; theme: ThemeColors; title?: string; visible: boolean };
const weekDays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function DashboardCalendar({ maxDate, selectYear = false, minDate, onClose, onSelect, selectedDate, subtitle = 'Select a date to filter dashboard data', theme, title = 'Dashboard Date', visible }: Props) {
  const { size } = useFontSettings();
  const [shownMonth, setShownMonth] = useState(() => monthStart(selectedDate));
  useEffect(() => { if (visible) setShownMonth(monthStart(selectedDate)); }, [selectedDate, visible]);
  const lastYear = maxDate ? maxDate.getFullYear() : Math.max(shownMonth.getFullYear(), new Date().getFullYear() + 10);
  return <Modal transparent animationType="fade" visible={visible} onRequestClose={onClose}><SafeAreaView style={styles.overlay}><Pressable style={StyleSheet.absoluteFill} onPress={onClose} /><View style={[styles.card, { backgroundColor: theme.background, borderColor: theme.surfaceBorder }]}>
    <View style={styles.header}><View><Text style={[styles.title, { color: theme.text, fontSize: size('header', 22) }]}>{title}</Text><Text style={[styles.subtitle, { color: theme.textMuted, fontSize: size('label', 12) }]}>{subtitle}</Text></View><Pressable onPress={onClose} style={[styles.close, { backgroundColor: theme.surface }]}><Ionicons name="close" size={22} color={theme.text} /></Pressable></View>
    <View style={styles.monthRow}><Pressable onPress={() => setShownMonth(addMonths(shownMonth, -1))} style={[styles.arrow, { borderColor: theme.surfaceBorder }]}><Ionicons name="chevron-back" size={20} color={theme.primary} /></Pressable><Text style={[styles.month, { color: theme.text, fontSize: size('content', 14) }]}>{shownMonth.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</Text><Pressable onPress={() => setShownMonth(addMonths(shownMonth, 1))} style={[styles.arrow, { borderColor: theme.surfaceBorder }]}><Ionicons name="chevron-forward" size={20} color={theme.primary} /></Pressable></View>
    {selectYear && <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}><View style={{ flex: 1 }}><Select label="Month" value={String(shownMonth.getMonth())} options={Array.from({ length: 12 }, (_, i) => ({ value: String(i), label: new Date(2000, i, 1).toLocaleDateString('en-IN', { month: 'long' }) }))} onChange={value => setShownMonth(new Date(shownMonth.getFullYear(), Number(value), 1))} theme={theme} /></View><View style={{ flex: 1 }}><Select label="Year" value={String(shownMonth.getFullYear())} options={Array.from({ length: lastYear - 1900 + 1 }, (_, i) => ({ value: String(lastYear - i), label: String(lastYear - i) }))} onChange={value => setShownMonth(new Date(Number(value), shownMonth.getMonth(), 1))} theme={theme} /></View></View>}
    <View style={styles.week}>{weekDays.map((day) => <Text key={day} style={[styles.weekDay, { color: theme.textMuted, fontSize: size('label', 12) }]}>{day}</Text>)}</View>
    <View style={styles.grid}>{calendarCells(shownMonth).map((date, index) => {
      if (!date) return <View key={`empty-${index}`} style={styles.cell} />;
      const disabled = !!minDate && monthStartDay(date) < monthStartDay(minDate) || !!maxDate && monthStartDay(date) > monthStartDay(maxDate);
      const selected = sameDay(date, selectedDate); const today = sameDay(date, new Date());
      return <Pressable key={date.getTime()} disabled={disabled} accessibilityState={{ disabled, selected }} onPress={() => { onSelect(date); onClose(); }} style={[styles.cell, disabled && { opacity: 0.3 }, selected && { backgroundColor: theme.primary }, today && !selected && { borderColor: theme.primary, borderWidth: 1 }]}><Text style={[styles.day, { color: selected ? '#FFF' : theme.text, fontSize: size('number', 18) }]}>{date.getDate()}</Text></Pressable>;
    })}</View>
    <Pressable onPress={() => { onSelect(minDate && new Date() < minDate ? minDate : new Date()); onClose(); }} style={[styles.today, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}><Ionicons name="today-outline" size={17} color={theme.primary} /><Text style={[styles.todayText, { color: theme.primary, fontSize: size('menu', 12) }]}>{minDate && new Date() < minDate ? 'Jump to Tomorrow' : 'Jump to Today'}</Text></Pressable>
  </View></SafeAreaView></Modal>;
}

function monthStartDay(date: Date) { return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime(); }
function monthStart(date: Date) { return new Date(date.getFullYear(), date.getMonth(), 1); }
function addMonths(date: Date, amount: number) { return new Date(date.getFullYear(), date.getMonth() + amount, 1); }
function sameDay(a: Date, b: Date) { return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); }
function calendarCells(month: Date) { const cells: Array<Date | null> = Array(month.getDay()).fill(null); const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate(); for (let day = 1; day <= count; day += 1) cells.push(new Date(month.getFullYear(), month.getMonth(), day)); while (cells.length % 7) cells.push(null); return cells; }

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'center', padding: 18, backgroundColor: '#00000080' }, card: { width: '100%', maxWidth: 470, alignSelf: 'center', padding: 17, borderWidth: 1, borderRadius: 22 }, header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, title: { fontSize: 22, fontWeight: '800' }, subtitle: { marginTop: 3, fontSize: 12 }, close: { width: 37, height: 37, alignItems: 'center', justifyContent: 'center', borderRadius: 19 }, monthRow: { marginTop: 18, marginBottom: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, month: { fontSize: 14, fontWeight: '700' }, arrow: { width: 36, height: 34, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: 10 }, week: { flexDirection: 'row' }, weekDay: { width: '14.285%', textAlign: 'center', fontSize: 14, fontWeight: '700' }, grid: { marginTop: 7, flexDirection: 'row', flexWrap: 'wrap', rowGap: 5 }, cell: { width: '14.285%', aspectRatio: 1.18, alignItems: 'center', justifyContent: 'center', borderRadius: 10 }, day: { fontSize: 14, fontWeight: '600' }, today: { height: 42, marginTop: 15, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderWidth: 1, borderRadius: 12 }, todayText: { fontSize: 14, fontWeight: '700' },
});
