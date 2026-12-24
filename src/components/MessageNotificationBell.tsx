import { updateAppBadge } from '../services/push-badge';
import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, View } from 'react-native';
import { Text } from '../font/AppTypography';
import { apiFetch } from '../services/api';
import { openNotificationChat } from '../services/notification-chat';
import { ThemeColors } from '../theme/colors';
import { AppTab } from '../types/navigation';
import { ChatNotification } from '../types/notification';
import { useNestedBack } from '../hooks/useNestedBack';
import { WhatsAppAcceptedConversation } from './WhatsAppAgentNotifier';
import { NotificationSheet } from './NotificationSheet';
type Conversation = WhatsAppAcceptedConversation & { unread_count?: number; last_message?: string; last_message_at?: string; mode?: string };
type Item = ChatNotification & { whatsapp?: Conversation };
export function MessageNotificationBell({ theme, tab, onNavigate, userKey }: { theme: ThemeColors; tab: AppTab; onNavigate: (tab: AppTab) => void; userKey?: string }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const active = useRef(true);
  const request = useRef(0);
  const pending = useRef(0);
  useNestedBack(open, tab, 'message-notifications', () => setOpen(false));
  const load = useCallback(async (silent = false) => {
    if (silent && pending.current > 0) return;
    const id = ++request.current;
    pending.current++;
    if (!silent) setLoading(true);
    const results = await Promise.allSettled([apiFetch<ChatNotification[]>('/chat/conversations'), apiFetch<Conversation[]>('/notification-center/whatsapp/conversations')]);
    pending.current--;
    if (!active.current || id !== request.current) return;
    const next: Item[] = [];
    const chats = results[0], whatsapp = results[1];
    if (chats.status === 'fulfilled' && Array.isArray(chats.value)) next.push(...chats.value.filter(item => !item.muted));
    if (whatsapp.status === 'fulfilled' && Array.isArray(whatsapp.value)) next.push(...whatsapp.value.filter(item => item.lead_id && Number(item.unread_count) > 0).map(item => ({ id: 'whatsapp:' + item.lead_id, display_name: item.lead_name || item.phone || 'WhatsApp Customer', unread_count: Number(item.unread_count), updated_at: item.last_message_at, last_message: { body: item.last_message, created_at: item.last_message_at }, whatsapp: item })));
    // Keep existing notifications when a feed temporarily fails.
    setItems(previous => [...next, ...previous.filter(item => item.whatsapp ? whatsapp.status === 'rejected' : chats.status === 'rejected')].sort((a, b) => (Date.parse(b.last_message?.created_at || b.updated_at || '') || 0) - (Date.parse(a.last_message?.created_at || a.updated_at || '') || 0)));
    const failed = results.find(result => result.status === 'rejected');
    setError(failed?.status === 'rejected' ? (failed.reason instanceof Error ? failed.reason.message : 'Some notifications could not be loaded.') : '');
    setLoading(false);
  }, []);
  useEffect(() => {
    active.current = true; setItems([]); void load(true);
    const timer = setInterval(() => { if (AppState.currentState === 'active') void load(true); }, 10000);
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') void load(true); });
    return () => { active.current = false; request.current++; clearInterval(timer); subscription.remove(); };
  }, [load, userKey]);
  async function markAll() {
    const unread = items.filter(item => Number(item.unread_count) > 0);
    const results = await Promise.allSettled(unread.map(item => item.whatsapp ? apiFetch('/notification-center/whatsapp/leads/' + encodeURIComponent(item.whatsapp.lead_id!) + '/state', { method: 'PATCH', body: JSON.stringify({ markRead: true }) }) : apiFetch('/chat/conversations/' + encodeURIComponent(item.id) + '/read', { method: 'PATCH' })));
    if (!active.current) return;
    const read = new Set(unread.filter((_, index) => results[index].status === 'fulfilled').map(item => item.id));
    setItems(current => current.map(item => read.has(item.id) ? { ...item, unread_count: 0 } : item));
    if (results.some(result => result.status === 'rejected')) setError('Some notifications could not be marked as read. Please retry.');
  }
  function openItem(notification: ChatNotification) {
    const item = notification as Item;
    setOpen(false);
    if (item.whatsapp) { openNotificationChat(item.whatsapp); return; }
    void apiFetch('/chat/conversations/' + encodeURIComponent(item.id) + '/read', { method: 'PATCH' }).then(() => { if (active.current) setItems(current => current.map(row => row.id === item.id ? { ...row, unread_count: 0 } : row)); }).catch(() => {});
    onNavigate('Chat');
  }
  const count = items.reduce((sum, item) => sum + Math.max(0, Number(item.unread_count) || 0), 0);
  useEffect(() => { void updateAppBadge(count); }, [count]);
  return <><Pressable accessibilityRole="button" accessibilityLabel={'Open notifications, ' + count + ' unread messages'} hitSlop={10} onPress={() => { setOpen(true); void load(); }} style={{ width: 34, height: 38, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="notifications-outline" size={24} color={theme.textMuted} />{count > 0 && <View style={{ position: 'absolute', top: -2, right: -8, minWidth: 19, height: 19, borderRadius: 10, backgroundColor: theme.danger, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 }}><Text style={{ color: '#FFF', fontSize: 10, fontWeight: '700' }}>{count > 99 ? '99+' : count}</Text></View>}</Pressable><NotificationSheet error={error} loading={loading} notifications={items} onClose={() => setOpen(false)} onRefresh={() => void load()} onMarkAllRead={() => void markAll()} onMarkRead={openItem} theme={theme} visible={open} /></>;
}
