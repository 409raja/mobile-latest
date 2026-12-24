import { Text } from '../font/AppTypography';
import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, SafeAreaView, StyleSheet, Vibration, View } from 'react-native';

import { apiFetch } from '../services/api';
import { agentAcceptanceError } from '../services/whatsapp-agent';
import { ThemeColors } from '../theme/colors';

export type WhatsAppAcceptedConversation = {
  lead_id?: string;
  lead_name?: string;
  phone?: string;
  project?: string;
  agent_required?: boolean;
};

type Props = {
  enabled: boolean;
  onOpenChat: (conversation: WhatsAppAcceptedConversation) => void;
  theme: ThemeColors;
};

export function WhatsAppAgentNotifier({ enabled, onOpenChat, theme }: Props) {
  const [request, setRequest] = useState<WhatsAppAcceptedConversation | null>(null);
  const [accepting, setAccepting] = useState(false);
  const [error, setError] = useState('');
  const known = useRef<Set<string>>(new Set());
  const initialized = useRef(false);

  const poll = useCallback(async () => {
    if (!enabled) return;
    try {
      const data = await apiFetch<WhatsAppAcceptedConversation[]>('/notification-center/whatsapp/conversations');
      const pending = (Array.isArray(data) ? data : []).filter((item) => item.agent_required && item.lead_id);
      setRequest(current => { if (current && !pending.some(item => item.lead_id === current.lead_id)) { Vibration.cancel(); return null; } return current; });
      const next = pending.find((item) => !known.current.has(String(item.lead_id)));
      if (!request && agentWorkingHours() && (next || (!initialized.current && pending[0]))) {
        const incoming = next || pending[0];
        if (incoming) {
          setError(''); setRequest(incoming);
          Vibration.vibrate([0, 500, 180, 500, 180, 700]);
        }
      }
      known.current = new Set(pending.map((item) => String(item.lead_id)));
      initialized.current = true;
    } catch {
      // Silent polling must not interrupt the employee's current screen.
    }
  }, [enabled, request]);

  useEffect(() => {
    if (!enabled) {
      setRequest(null);
      Vibration.cancel();
      return;
    }
    void poll();
    const timer = setInterval(() => void poll(), 5000);
    return () => clearInterval(timer);
  }, [enabled, poll]);

  async function accept() {
    if (!request?.lead_id || accepting) return;
    setAccepting(true);
    setError('');
    try {
      await apiFetch(`/notification-center/whatsapp/leads/${encodeURIComponent(request.lead_id)}/state`, {
        method: 'PATCH',
        body: JSON.stringify({ agentAction: 'ACCEPT' }),
      });
      Vibration.cancel();
      const accepted = request;
      setRequest(null);
      onOpenChat(accepted);
    } catch (failure) {
      setError(await agentAcceptanceError(failure));
      await poll();
    } finally {
      setAccepting(false);
    }
  }

  return (
    <Modal transparent animationType="fade" visible={enabled && Boolean(request)} onRequestClose={() => setRequest(null)}>
      <SafeAreaView style={styles.overlay}>
        <View style={[styles.card, { backgroundColor: theme.background, borderColor: theme.danger }]}>
          <View style={[styles.icon, { backgroundColor: `${theme.danger}20` }]}>
            <Ionicons name="notifications" size={30} color={theme.danger} />
          </View>
          <Text style={[styles.title, { color: theme.text }]} fontCategory="header">Customer needs an agent</Text>
          <Text style={[styles.name, { color: theme.text }]} fontCategory="content">{request?.lead_name || 'WhatsApp Customer'}</Text>
          <Text style={[styles.meta, { color: theme.textMuted }]} fontCategory="label">
            {request?.project || 'Property enquiry'}{request?.phone ? ` · ${request.phone}` : ''}
          </Text>
          {!!error && <Text style={[styles.error, { color: theme.danger }]} fontCategory="content">{error}</Text>}
          <View style={styles.actions}>
            <Pressable disabled={accepting} onPress={() => { Vibration.cancel(); setRequest(null); }} style={[styles.dismiss, { borderColor: theme.surfaceBorder }]}>
              <Text style={[styles.dismissText, { color: theme.text }]} fontCategory="content">Dismiss</Text>
            </Pressable>
            <Pressable disabled={accepting} onPress={() => void accept()} style={[styles.accept, { backgroundColor: theme.primary }]}>
              {accepting ? <ActivityIndicator color="#FFF" /> : <><Ionicons name="checkmark-circle" size={19} color="#FFF" /><Text style={styles.acceptText} fontCategory="content">Accept Chat</Text></>}
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

function agentWorkingHours() {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', weekday: 'short', hour: '2-digit', hour12: false }).formatToParts(new Date());
  const weekday = parts.find((part) => part.type === 'weekday')?.value || '';
  const hour = Number(parts.find((part) => part.type === 'hour')?.value || 0);
  return weekday !== 'Tue' && hour >= 9 && hour < 18;
}

const styles = StyleSheet.create({
  overlay: { flex: 1, padding: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: '#000000AA' },
  card: { width: '100%', maxWidth: 410, padding: 20, alignItems: 'center', borderRadius: 22, borderWidth: 1 },
  icon: { width: 60, height: 60, alignItems: 'center', justifyContent: 'center', borderRadius: 30 },
  title: { marginTop: 13, fontSize: 22, fontWeight: '800' },
  name: { marginTop: 13, fontSize: 16, fontWeight: '700' },
  meta: { marginTop: 5, textAlign: 'center', fontSize: 12 },
  error: { marginTop: 10, textAlign: 'center', fontSize: 14 },
  actions: { width: '100%', marginTop: 19, flexDirection: 'row', gap: 9 },
  dismiss: { flex: 1, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 1 },
  dismissText: { fontSize: 14, fontWeight: '700' },
  accept: { flex: 1.3, height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderRadius: 12 },
  acceptText: { color: '#FFF', fontSize: 14, fontWeight: '800' },
});
