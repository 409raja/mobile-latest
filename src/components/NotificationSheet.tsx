import { Text } from '../font/AppTypography';
import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, Modal, Pressable, SafeAreaView, ScrollView, StyleSheet, View } from 'react-native';

import { ThemeColors } from '../theme/colors';
import { useFontSettings } from '../font/FontSettingsContext';
import { ChatNotification } from '../types/notification';

type Props = {
  error: string;
  loading: boolean;
  notifications: ChatNotification[];
  onClose: () => void;
  onMarkAllRead: () => void;
  onMarkRead: (notification: ChatNotification) => void;
  onRefresh: () => void;
  theme: ThemeColors;
  visible: boolean;
};

export function NotificationSheet({ error, loading, notifications, onClose, onMarkAllRead, onMarkRead, onRefresh, theme, visible }: Props) {
  const { size } = useFontSettings();
  const unread = notifications.filter((item) => Number(item.unread_count) > 0);
  return <Modal transparent animationType="fade" visible={visible} onRequestClose={onClose}>
    <SafeAreaView style={styles.overlay}><Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
      <View style={[styles.sheet, { backgroundColor: theme.background, borderColor: theme.surfaceBorder }]}>
        <View style={styles.header}><View><Text style={[styles.title, { color: theme.text, fontSize: size('header', 22) }]}>Notifications</Text><Text style={[styles.subtitle, { color: theme.textMuted, fontSize: size('label', 12) }]}>{unread.length} unread conversation{unread.length === 1 ? '' : 's'}</Text></View><Pressable onPress={onClose} style={[styles.close, { backgroundColor: theme.surface }]}><Ionicons name="close" size={22} color={theme.text} /></Pressable></View>
        <View style={styles.toolbar}><Pressable onPress={onRefresh} style={[styles.toolButton, { borderColor: theme.surfaceBorder }]}><Ionicons name="refresh" size={16} color={theme.primary} /><Text style={[styles.toolText, { color: theme.primary, fontSize: size('menu', 12) }]}>Refresh</Text></Pressable>{!!unread.length && <Pressable onPress={onMarkAllRead} style={[styles.toolButton, { borderColor: theme.surfaceBorder }]}><Ionicons name="checkmark-done" size={17} color={theme.primary} /><Text style={[styles.toolText, { color: theme.primary, fontSize: size('menu', 12) }]}>Mark all read</Text></Pressable>}</View>
        {!!error && unread.length > 0 && <Text accessibilityRole="alert" style={{ color: theme.danger, paddingTop: 10 }} fontCategory="label">{error}</Text>}
        <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
          {loading ? <State icon="sync-outline" text="Loading notifications..." loading theme={theme} /> : error && !unread.length ? <State icon="alert-circle-outline" text={error} theme={theme} /> : !unread.length ? <State icon="notifications-off-outline" text="You're all caught up." theme={theme} /> : unread.map((item) => <Pressable key={item.id} onPress={() => onMarkRead(item)} style={({ pressed }) => [styles.card, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }, pressed && styles.pressed]}>
            <View style={[styles.icon, { backgroundColor: `${theme.primary}20` }]}><Ionicons name={item.id.startsWith('whatsapp:') ? 'logo-whatsapp' : 'chatbubble-ellipses-outline'} size={20} color={theme.primary} /></View>
            <View style={styles.copy}><View style={styles.cardTop}><Text numberOfLines={1} style={[styles.name, { color: theme.text, fontSize: size('content', 14) }]}>{item.display_name || 'CRM Chat'}</Text><View style={[styles.count, { backgroundColor: theme.primary }]}><Text style={[styles.countText, { fontSize: size('number', 18) }]}>{Number(item.unread_count) > 99 ? '99+' : Number(item.unread_count)}</Text></View></View><Text numberOfLines={2} style={[styles.message, { color: theme.textMuted, fontSize: size('chatMessage', 14) }]}>{item.last_message?.sender_name ? `${item.last_message.sender_name}: ` : ''}{item.last_message?.body || 'New message'}</Text><Text style={[styles.time, { color: theme.textMuted, fontSize: size('label', 12) }]}>{formatTime(item.last_message?.created_at || item.updated_at)}</Text></View>
            <Ionicons name="chevron-forward" size={22} color={theme.primary} />
          </Pressable>)}
        </ScrollView>
      </View>
    </SafeAreaView>
  </Modal>;
}

function formatTime(value?: string) { if (!value) return ''; const date = new Date(value); return Number.isNaN(date.getTime()) ? '' : date.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); }
function State({ icon, loading, text, theme }: { icon: keyof typeof Ionicons.glyphMap; loading?: boolean; text: string; theme: ThemeColors }) { return <View style={styles.state}>{loading ? <ActivityIndicator color={theme.primary} /> : <Ionicons name={icon} size={34} color={theme.textMuted} />}<Text style={[styles.stateText, { color: theme.textMuted }]} fontCategory="content">{text}</Text></View>; }

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-start', backgroundColor: '#00000080' }, sheet: { width: '100%', maxWidth: 520, maxHeight: '72%', alignSelf: 'center', marginTop: 58, padding: 16, paddingBottom: 8, borderWidth: 1, borderRadius: 22 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, title: { fontSize: 22, fontWeight: '800' }, subtitle: { marginTop: 3, fontSize: 12 }, close: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 19 },
  toolbar: { marginTop: 13, flexDirection: 'row', gap: 8 }, toolButton: { height: 34, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 10 }, toolText: { fontSize: 14, fontWeight: '700' }, list: { paddingVertical: 12, gap: 9 },
  card: { minHeight: 82, padding: 11, flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 15 }, pressed: { opacity: 0.8 }, icon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 21 }, copy: { flex: 1, minWidth: 0 }, cardTop: { flexDirection: 'row', alignItems: 'center', gap: 7 }, name: { flex: 1, fontSize: 14, fontWeight: '700' }, count: { minWidth: 20, height: 20, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center', borderRadius: 10 }, countText: { color: '#FFF', fontSize: 14, fontWeight: '800' }, message: { marginTop: 4, fontSize: 14, lineHeight: 19 }, time: { marginTop: 4, fontSize: 12 },
  state: { minHeight: 230, alignItems: 'center', justifyContent: 'center', gap: 10 }, stateText: { maxWidth: 280, textAlign: 'center', fontSize: 14 },
});
