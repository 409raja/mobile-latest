import { useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { Text } from '../font/AppTypography';
import { useBookingKycAlerts, type BookingKycAlert } from '../services/booking-kyc-alerts';
import { openBookingKycNotification } from '../services/notification-booking-kyc';
import { ThemeColors } from '../theme/colors';

export function BookingKycChatAlerts({ theme }: { theme: ThemeColors }) {
  const { items, unread, error, refresh, read, readAll } = useBookingKycAlerts();
  const [open, setOpen] = useState(false), [actionError, setActionError] = useState(''), [markingAll, setMarkingAll] = useState(false);
  async function select(item: BookingKycAlert) {
    try { if (!item.read) await read(item.id); setActionError(''); setOpen(false); openBookingKycNotification(item.submission_id); }
    catch { setActionError('Unable to open this alert. Please try again.'); }
  }
  async function markAll() {
    if (markingAll) return;
    setMarkingAll(true);
    try { await readAll(); setActionError(''); }
    catch { setActionError('Unable to mark alerts as read. Please try again.'); }
    finally { setMarkingAll(false); }
  }
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={`Booking & KYC alerts, ${unread} unread`} onPress={() => { setOpen(true); void refresh(); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 16, marginBottom: 10, borderWidth: 1, borderColor: theme.surfaceBorder, borderRadius: 12, backgroundColor: theme.surface, padding: 12 }}>
      <Ionicons name="document-text-outline" size={24} color={theme.primary} /><View style={{ flex: 1 }}><Text style={{ color: theme.text, fontWeight: '700' }}>Booking & KYC alerts</Text><Text style={{ color: theme.textMuted, fontSize: 12 }}>{unread ? `${unread} unread` : 'Submission and review updates'}</Text></View>{unread > 0 && <Text style={{ color: '#fff', backgroundColor: theme.danger, borderRadius: 12, overflow: 'hidden', paddingHorizontal: 8, paddingVertical: 3 }}>{unread > 99 ? '99+' : unread}</Text>}<Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
    </Pressable>
    <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}><View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#00000080' }}><Pressable accessibilityLabel="Close alerts" style={{ flex: 1 }} onPress={() => setOpen(false)} /><View style={{ maxHeight: '75%', backgroundColor: theme.background, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 16, gap: 12 }}><View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><Text style={{ color: theme.text, fontSize: 18, fontWeight: '700', flex: 1 }}>Booking & KYC alerts</Text>{unread > 0 && <Pressable accessibilityRole="button" disabled={markingAll} onPress={() => void markAll()} style={{ paddingHorizontal: 10, paddingVertical: 8 }}><Text style={{ color: theme.primary, fontSize: 12, fontWeight: '600' }}>{markingAll ? 'Marking...' : 'Mark all as read'}</Text></Pressable>}<Pressable accessibilityLabel="Close alerts" onPress={() => setOpen(false)}><Ionicons name="close" size={24} color={theme.text} /></Pressable></View>{!!(actionError || error) && <Text accessibilityRole="alert" style={{ color: theme.danger }}>{actionError || error}</Text>}<ScrollView>{items.map(item => <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={`${item.read ? 'Read' : 'Unread'}: ${item.title}`} onPress={() => void select(item)} style={{ padding: 12, borderBottomWidth: 1, borderBottomColor: theme.surfaceBorder, backgroundColor: item.read ? theme.background : theme.primarySoft }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Text style={{ color: theme.text, fontWeight: item.read ? '500' : '700', flex: 1 }}>{item.title}</Text>{!item.read && <View accessibilityElementsHidden style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: theme.primary }} />}<Text style={{ color: item.read ? theme.textMuted : theme.primary, fontSize: 12, fontWeight: item.read ? '400' : '700' }}>{item.read ? 'Read' : 'Unread'}</Text></View><Text style={{ color: theme.textMuted, marginTop: 4 }}>{item.message}</Text><Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 6 }}>{new Date(item.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</Text></Pressable>)}{!items.length && !error && <Text style={{ color: theme.textMuted, padding: 12 }}>No Booking & KYC alerts.</Text>}</ScrollView></View></View></Modal>
  </>;
}
