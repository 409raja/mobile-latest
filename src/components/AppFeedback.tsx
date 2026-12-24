import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../font/AppTypography';
import { ThemeColors } from '../theme/colors';
import { failureKind } from '../services/ui-state';
export type FeedbackKind = 'loading' | 'slow' | 'empty' | 'search' | 'error' | 'offline' | 'timeout' | 'permission' | 'session' | 'success';
const copy: Record<FeedbackKind, [string, string, keyof typeof Ionicons.glyphMap]> = {
  loading: ['Loading...', 'Please wait a moment.', 'hourglass-outline'],
  slow: ["It is taking longer than usual", 'Still waiting for a response. Please wait...', 'time-outline'],
  empty: ['No items yet', 'Items will appear here when available.', 'file-tray-outline'],
  search: ['No results found', 'Try different keywords or clear your search.', 'search-outline'],
  error: ['Something went wrong', 'We could not load the data. Please try again.', 'alert-circle-outline'],
  offline: ['No internet connection', 'Check your connection and try again.', 'cloud-offline-outline'],
  timeout: ['Request timed out', 'The server took too long to respond. Please try again.', 'time-outline'],
  permission: ['Permission needed', 'This action requires additional access.', 'lock-closed-outline'],
  session: ['Session expired', 'Please log in again to continue.', 'timer-outline'],
  success: ['Success!', 'Your changes have been saved successfully.', 'checkmark-circle-outline'],
};
export function AppFeedback({ kind, theme, message, title, onAction, actionLabel, compact = false }: { kind: FeedbackKind; theme: ThemeColors; message?: string; title?: string; onAction?: () => void; actionLabel?: string; compact?: boolean }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => { setSlow(false); if (kind !== 'loading') return; const timer = setTimeout(() => setSlow(true), 7000); return () => clearTimeout(timer); }, [kind]);
  const actual = kind === 'loading' && slow ? 'slow' : kind;
  const [heading, description, icon] = copy[actual];
  const color = actual === 'success' ? theme.success : actual === 'error' ? theme.danger : actual === 'slow' || actual === 'timeout' || actual === 'session' ? theme.warning : theme.primary;
  const busy = actual === 'loading' || actual === 'slow';
  return <View accessibilityLiveRegion="polite" style={[styles.container, compact && styles.compact]}>
    {actual === 'loading' && !compact && <View accessibilityElementsHidden style={styles.skeleton}>{[100, 85, 65].map(width => <View key={width} style={{ width: (width + '%') as any, height: 16, borderRadius: 8, backgroundColor: theme.surfaceBorder }} />)}</View>}
    <View style={[styles.icon, { backgroundColor: color + '18' }]}>{busy ? <ActivityIndicator size="large" color={color} /> : <Ionicons name={icon} size={38} color={color} />}</View>
    <Text style={[styles.title, { color: theme.text }]} fontCategory="content">{title || heading}</Text>
    <Text style={[styles.message, { color: theme.textMuted }]} fontCategory="label">{actual === 'slow' ? description : message || description}</Text>
    {onAction && !busy && <Pressable accessibilityRole="button" onPress={onAction} style={[styles.button, { backgroundColor: color }]}><Text style={styles.buttonText} fontCategory="label">{actionLabel || (kind === 'search' ? 'Clear Search' : kind === 'session' ? 'Log In Again' : 'Try Again')}</Text></Pressable>}
  </View>;
}
export function ErrorFeedback({ error, theme, onRetry, compact }: { error: string | Error; theme: ThemeColors; onRetry?: () => void; compact?: boolean }) {
  const kind = failureKind(error);
  return <AppFeedback kind={kind} theme={theme} message={error instanceof Error ? error.message : error} onAction={kind === 'session' ? undefined : onRetry} compact={compact} />;
}
export function FieldError({ message, theme }: { message?: string; theme: ThemeColors }) { return message ? <Text accessibilityRole="alert" style={{ color: theme.danger, marginTop: 5 }} fontCategory="label">{message}</Text> : null; }
export function PermissionFeedback({ message, theme, onRetry }: { message: string; theme: ThemeColors; onRetry?: () => void }) { return <AppFeedback compact kind="permission" message={message} theme={theme} onAction={Platform.OS === 'web' ? onRetry : () => { void Linking.openSettings(); }} actionLabel={Platform.OS === 'web' ? 'Check permission again' : 'Go to Settings'} />; }
const styles = StyleSheet.create({ container: { padding: 24, minHeight: 230, alignItems: 'center', justifyContent: 'center', gap: 12 }, compact: { minHeight: 0, padding: 16 }, skeleton: { width: '100%', gap: 12, marginBottom: 10 }, icon: { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center' }, title: { fontSize: 19, fontWeight: '700', textAlign: 'center' }, message: { fontSize: 14, lineHeight: 21, textAlign: 'center', maxWidth: 360 }, button: { minHeight: 44, minWidth: 160, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, marginTop: 6 }, buttonText: { color: '#FFF', fontWeight: '700', textAlign: 'center' } });
