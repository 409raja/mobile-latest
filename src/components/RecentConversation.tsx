import { Text } from '../font/AppTypography';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemeColors } from '../theme/colors';

type RecentConversationProps = {
  title: string;
  message: string;
  time: string;
  unread?: number;
  group?: boolean;
  onPress?: () => void;
  theme: ThemeColors;
};

export function RecentConversation({ group = false, message, onPress, theme, time, title, unread = 0 }: RecentConversationProps) {
  const initials = String(title || 'Chat').split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase();

  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, { borderTopColor: theme.divider }, pressed && styles.pressed]}>
      <View style={[styles.channel, { backgroundColor: `${theme.primary}28` }]}>
        {group ? <Ionicons name="people" size={20} color={theme.primary} /> : <Text style={[styles.initials, { color: theme.primary }]} fontCategory="label">{initials}</Text>}
      </View>
      <View style={styles.copy}>
        <Text numberOfLines={1} style={[styles.title, { color: theme.text }]} fontCategory="header">{title}</Text>
        <Text numberOfLines={1} style={[styles.message, { color: theme.textMuted }]} fontCategory="content">{message}</Text>
      </View>
      <View style={styles.meta}>
        <Text style={[styles.time, { color: theme.textMuted }]} fontCategory="label">{time}</Text>
        {!!unread && <View style={[styles.unread, { backgroundColor: theme.primary }]}><Text style={styles.unreadText} fontCategory="content">{unread > 99 ? '99+' : unread}</Text></View>}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 76,
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
  },
  channel: {
    width: 42,
    height: 42,
    marginRight: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 21,
    backgroundColor: '#2E913F',
  },
  initials: { fontSize: 12, fontWeight: '800' },
  copy: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontSize: 22,
    fontWeight: '600',
  },
  message: {
    marginTop: 4,
    fontSize: 14,
  },
  meta: {
    marginLeft: 8,
    alignItems: 'flex-end',
  },
  time: {
    fontSize: 12,
  },
  unread: { minWidth: 21, height: 21, marginTop: 7, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', borderRadius: 11 },
  unreadText: { color: '#FFF', fontSize: 14, fontWeight: '800' },
  pressed: { opacity: 0.75 },
});
