import { PermissionFeedback } from '../components/AppFeedback';
import { Text } from '../font/AppTypography';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as Location from 'expo-location';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, RefreshControl, SafeAreaView, ScrollView, StyleSheet, View,  } from 'react-native';

import { BottomNavigation } from '../components/BottomNavigation';
import { useFontSettings } from '../font/FontSettingsContext';
import { apiFetch } from '../services/api';
import { ThemeColors } from '../theme/colors';
import { AttendanceMutation, AttendanceStatus, AttendanceSummary } from '../types/attendance';
import { AppTab } from '../types/navigation';

type Coordinates = { latitude: number; longitude: number };

type AttendanceScreenProps = {
  activeTab: AppTab;
  isDark: boolean;
  onNavigate: (tab: AppTab) => void;
  theme: ThemeColors;
};

const indiaDate = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  weekday: 'long',
  day: '2-digit',
  month: 'long',
  year: 'numeric',
});

const indiaTime = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

function elapsedWorkingTime(status: AttendanceStatus | null, now: Date) {
  if (status?.status !== 'in_done' || !status.date || !status.punch_in) return '';
  const start = new Date(`${status.date}T${status.punch_in}+05:30`);
  const minutes = Math.max(0, Math.floor((now.getTime() - start.getTime()) / 60000));
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

export function AttendanceScreen({ activeTab, isDark, onNavigate, theme }: AttendanceScreenProps) {
  const { size } = useFontSettings();
  const [now, setNow] = useState(new Date());
  const [coordinates, setCoordinates] = useState<Coordinates | null>(null);
  const [locationLoading, setLocationLoading] = useState(true);
  const [locationError, setLocationError] = useState('');
  const [locationDenied, setLocationDenied] = useState(false);
  const [status, setStatus] = useState<AttendanceStatus | null>(null);
  const [summary, setSummary] = useState<AttendanceSummary | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState<'in' | 'out' | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const requestLocation = useCallback(async () => {
    setLocationLoading(true);
    setLocationError('');
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      setLocationDenied(permission.status !== Location.PermissionStatus.GRANTED);
      if (permission.status !== Location.PermissionStatus.GRANTED) {
        setCoordinates(null);
        setLocationError('Location permission is required to mark attendance.');
        return null;
      }
      const result = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const next = { latitude: result.coords.latitude, longitude: result.coords.longitude };
      setCoordinates(next);
      return next;
    } catch (locationFailure) {
      setCoordinates(null);
      setLocationError(locationFailure instanceof Error ? locationFailure.message : 'Unable to fetch location.');
      return null;
    } finally {
      setLocationLoading(false);
    }
  }, []);

  const loadAttendance = useCallback(async (showRefresh = false) => {
    if (showRefresh) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const date = new Date();
      const [statusData, summaryData] = await Promise.all([
        apiFetch<AttendanceStatus>('/attendance/status/me'),
        apiFetch<AttendanceSummary>(`/attendance/summary/me?year=${date.getFullYear()}&month=${date.getMonth() + 1}`),
      ]);
      setStatus(statusData);
      setSummary(summaryData);
    } catch (attendanceError) {
      setError(attendanceError instanceof Error ? attendanceError.message : 'Attendance could not be loaded.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void requestLocation();
    void loadAttendance();
  }, [loadAttendance, requestLocation]);

  const markAttendance = useCallback(async (type: 'in' | 'out') => {
    setMessage('');
    setError('');
    const currentCoordinates = coordinates || await requestLocation();
    if (!currentCoordinates) return;

    setSubmitting(type);
    try {
      const result = await apiFetch<AttendanceMutation>(
        type === 'in' ? '/attendance/punch-in' : '/attendance/punch-out',
        {
          method: 'POST',
          body: JSON.stringify({
            user_id: 'me',
            lat: String(currentCoordinates.latitude),
            lng: String(currentCoordinates.longitude),
          }),
        },
      );
      if (result.status === 'error') throw new Error(result.message || 'Attendance failed.');
      setMessage(result.message || 'Attendance updated.');
      await loadAttendance();
    } catch (attendanceError) {
      setError(attendanceError instanceof Error ? attendanceError.message : 'Attendance failed.');
    } finally {
      setSubmitting(null);
    }
  }, [coordinates, loadAttendance, requestLocation]);

  const workingTime = useMemo(() => elapsedWorkingTime(status, now), [now, status]);
  const statusPresentation = status?.status === 'completed'
    ? { label: 'Completed', icon: 'checkmark-done-circle' as const, color: '#4388FF' }
    : status?.status === 'in_done'
      ? { label: 'Present', icon: 'checkmark-circle' as const, color: theme.success }
      : { label: 'Not Marked', icon: 'time-outline' as const, color: theme.warning };

  const canPunchIn = !!coordinates && status?.status === 'not_punched' && !submitting;
  const canPunchOut = !!coordinates && status?.status === 'in_done' && !submitting;

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.page }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <View style={[styles.shell, { backgroundColor: theme.background }]}>
        <View style={[styles.header, { borderBottomColor: theme.surfaceBorder }]}>
          <Pressable hitSlop={10} onPress={() => onNavigate('Dashboard')}>
            <Ionicons name="chevron-back" size={27} color={theme.text} />
          </Pressable>
          <View style={styles.headerCopy}>
            <Text style={[styles.headerTitle, { color: theme.text, fontSize: size('header', 22) }]}>Attendance</Text>
            <Text style={[styles.headerSubtitle, { color: theme.textMuted, fontSize: size('label', 12) }]}>Track your work day</Text>
          </View>
          <Pressable hitSlop={10} onPress={() => void loadAttendance(true)}>
            <Ionicons name="refresh" size={24} color={theme.primary} />
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void loadAttendance(true)} tintColor={theme.primary} />}
          showsVerticalScrollIndicator={false}
        >
          <LinearGradient
            colors={isDark ? ['#14263A', '#091521'] : ['#FFFFFF', '#EAF1FA']}
            style={[styles.clockCard, { borderColor: theme.surfaceBorder }]}
          >
            <Text style={[styles.date, { color: theme.textMuted }]} fontCategory="label">{indiaDate.format(now)}</Text>
            <Text style={[styles.clock, { color: theme.text, fontSize: size('number', 40) }]}>{indiaTime.format(now)}</Text>
            {!!workingTime && (
              <View style={[styles.workingPill, { backgroundColor: `${theme.primary}1F` }]}>
                <Ionicons name="timer-outline" size={17} color={theme.primary} />
                <Text style={[styles.workingText, { color: theme.primary }]} fontCategory="content">Working: {workingTime}</Text>
              </View>
            )}
          </LinearGradient>

          <View style={[styles.locationCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
            <View style={[styles.locationIcon, { backgroundColor: `${theme.primary}1F` }]}>
              {locationLoading
                ? <ActivityIndicator color={theme.primary} size="small" />
                : <Ionicons name={coordinates ? 'location' : 'location-outline'} size={22} color={coordinates ? theme.primary : theme.danger} />}
            </View>
            <View style={styles.locationCopy}>
              <Text style={[styles.locationTitle, { color: theme.text }]} fontCategory="content">{coordinates ? 'Location ready' : 'Location unavailable'}</Text>
              <Text numberOfLines={2} style={[styles.locationDetail, { color: theme.textMuted }]} fontCategory="content">
                {coordinates
                  ? `${coordinates.latitude.toFixed(6)}, ${coordinates.longitude.toFixed(6)}`
                  : locationError || 'Fetching your current location...'}
              </Text>
            </View>
            {coordinates ? (
              <Pressable hitSlop={8} onPress={() => void Linking.openURL(`https://maps.google.com/?q=${coordinates.latitude},${coordinates.longitude}`)}>
                <Ionicons name="open-outline" size={21} color={theme.primary} />
              </Pressable>
            ) : (
              <Pressable hitSlop={8} onPress={() => void requestLocation()}>
                <Ionicons name="reload" size={21} color={theme.primary} />
              </Pressable>
            )}
          </View>

          <View style={[styles.statusCard, { backgroundColor: theme.surface, borderColor: statusPresentation.color }]}>
            {loading ? (
              <ActivityIndicator color={theme.primary} size="large" />
            ) : (
              <>
                <Ionicons name={statusPresentation.icon} size={42} color={statusPresentation.color} />
                <Text style={[styles.statusLabel, { color: statusPresentation.color, fontSize: size('header', 22) }]}>{statusPresentation.label}</Text>
                {status?.punch_in && <Text style={[styles.statusTime, { color: theme.textMuted }]} fontCategory="label">Punch In: {status.punch_in}</Text>}
                {status?.punch_out && <Text style={[styles.statusTime, { color: theme.textMuted }]} fontCategory="label">Punch Out: {status.punch_out}</Text>}
              </>
            )}
          </View>

          <View style={styles.actions}>
            <Pressable
              disabled={!canPunchIn}
              onPress={() => void markAttendance('in')}
              style={({ pressed }) => [styles.actionButton, styles.punchIn, !canPunchIn && styles.disabled, pressed && styles.pressed]}
            >
              {submitting === 'in' ? <ActivityIndicator color="#FFFFFF" /> : <Ionicons name="log-in-outline" size={22} color="#FFFFFF" />}
              <Text style={styles.actionText} fontCategory="label">Punch In</Text>
            </Pressable>
            <Pressable
              disabled={!canPunchOut}
              onPress={() => void markAttendance('out')}
              style={({ pressed }) => [styles.actionButton, styles.punchOut, !canPunchOut && styles.disabled, pressed && styles.pressed]}
            >
              {submitting === 'out' ? <ActivityIndicator color="#FFFFFF" /> : <Ionicons name="log-out-outline" size={22} color="#FFFFFF" />}
              <Text style={styles.actionText} fontCategory="label">Punch Out</Text>
            </Pressable>
          </View>

          {!!message && <Text style={[styles.feedback, { color: theme.success }]} fontCategory="content">{message}</Text>}
          {locationDenied && <PermissionFeedback theme={theme} message={locationError || 'Allow location access to mark attendance. On web, enable Location in the browser site settings and retry.'} />}
          {!!error && <Text style={[styles.feedback, { color: theme.danger }]} fontCategory="content">{error}</Text>}

          <View style={styles.summaryHeader}>
            <Text style={[styles.summaryTitle, { color: theme.text, fontSize: size('header', 22) }]}>Month Summary</Text>
            {summary && <Text style={[styles.summaryPeriod, { color: theme.textMuted }]} fontCategory="content">{summary.month}/{summary.year}</Text>}
          </View>
          <View style={styles.summaryGrid}>
            {[
              { label: 'Completed', value: summary?.completed_days ?? 0, color: theme.success, icon: 'checkmark-done' as const },
              { label: 'Working', value: summary?.working_days ?? 0, color: theme.primary, icon: 'briefcase-outline' as const },
              { label: 'Absent', value: summary?.absent_days ?? 0, color: theme.danger, icon: 'close-circle-outline' as const },
            ].map((item) => (
              <View key={item.label} style={[styles.summaryCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
                <Ionicons name={item.icon} size={23} color={item.color} />
                <Text style={[styles.summaryValue, { color: theme.text, fontSize: size('number', 24) }]}>{item.value}</Text>
                <Text style={[styles.summaryLabel, { color: theme.textMuted, fontSize: size('label', 12) }]}>{item.label}</Text>
              </View>
            ))}
          </View>
        </ScrollView>

        <BottomNavigation activeTab={activeTab} onSelect={onNavigate} theme={theme} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, alignItems: 'center' },
  shell: { flex: 1, width: '100%', maxWidth: 520 },
  header: {
    minHeight: 68,
    paddingHorizontal: 17,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
  },
  headerCopy: { flex: 1, marginLeft: 10 },
  headerTitle: { fontSize: 22, fontWeight: '700' },
  headerSubtitle: { marginTop: 2, fontSize: 12 },
  content: { padding: 16, paddingBottom: 28 },
  clockCard: {
    paddingVertical: 22,
    paddingHorizontal: 16,
    alignItems: 'center',
    borderRadius: 22,
    borderWidth: 1,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 18,
    elevation: 8,
  },
  date: { fontSize: 14, fontWeight: '500' },
  clock: { marginTop: 5, fontSize: 40, fontWeight: '700', letterSpacing: 1 },
  workingPill: { marginTop: 12, paddingHorizontal: 13, paddingVertical: 7, flexDirection: 'row', alignItems: 'center', gap: 7, borderRadius: 18 },
  workingText: { fontSize: 14, fontWeight: '600' },
  locationCard: { marginTop: 14, padding: 14, flexDirection: 'row', alignItems: 'center', borderRadius: 16, borderWidth: 1 },
  locationIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 13 },
  locationCopy: { flex: 1, minWidth: 0, marginHorizontal: 11 },
  locationTitle: { fontSize: 14, fontWeight: '600' },
  locationDetail: { marginTop: 3, fontSize: 14, lineHeight: 19 },
  statusCard: { minHeight: 148, marginTop: 14, padding: 18, alignItems: 'center', justifyContent: 'center', borderRadius: 18, borderWidth: 1 },
  statusLabel: { marginTop: 7, fontSize: 20, fontWeight: '700' },
  statusTime: { marginTop: 4, fontSize: 12 },
  actions: { marginTop: 14, flexDirection: 'row', gap: 12 },
  actionButton: { flex: 1, height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 14 },
  punchIn: { backgroundColor: '#159447' },
  punchOut: { backgroundColor: '#D92D3B' },
  actionText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  disabled: { opacity: 0.38 },
  pressed: { transform: [{ translateY: 1 }, { scale: 0.99 }] },
  feedback: { marginTop: 12, textAlign: 'center', fontSize: 14, fontWeight: '500' },
  summaryHeader: { marginTop: 24, marginBottom: 11, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  summaryTitle: { fontSize: 18, fontWeight: '700' },
  summaryPeriod: { fontSize: 14 },
  summaryGrid: { flexDirection: 'row', gap: 10 },
  summaryCard: { flex: 1, minHeight: 110, padding: 10, alignItems: 'center', justifyContent: 'center', borderRadius: 16, borderWidth: 1 },
  summaryValue: { marginTop: 6, fontSize: 24, fontWeight: '700' },
  summaryLabel: { marginTop: 2, fontSize: 12 },
});
