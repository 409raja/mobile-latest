import { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { API_BASE_URL } from '../services/api';
import { getAccessToken } from '../services/session';
import { updateAppBadge } from '../services/push-badge';
Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: true }) });
export function NativePushNotifications({ userKey, onWhatsApp, onChat, onBookingKyc }: { userKey?: string; onWhatsApp: (id: string) => void; onChat: (id: string) => void; onBookingKyc: (id: string) => void }) {
  const callbacks = useRef({ onWhatsApp, onChat, onBookingKyc }); callbacks.current = { onWhatsApp, onChat, onBookingKyc };
  useEffect(() => {
    let active = true, registered = '', auth = '', registering = false;
    const handled = new Set<string>();
    async function register() {
      const projectId = Constants.expoConfig?.extra?.eas?.projectId;
      if (!active || registering || !projectId || !Device.isDevice) return;
      registering = true;
      try {
        if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('crm-messages', { name: 'CRM messages', importance: Notifications.AndroidImportance.HIGH, showBadge: true });
        let permission = await Notifications.getPermissionsAsync();
        if (!permission.granted && permission.canAskAgain) permission = await Notifications.requestPermissionsAsync();
        if (!permission.granted) return;
        const access = await getAccessToken(); if (!active || !access) return;
        const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
        if (!active) return;
        const response = await fetch(API_BASE_URL + '/push-notifications/native-subscribe', { method: 'POST', headers: { Authorization: 'Bearer ' + access, 'Content-Type': 'application/json' }, body: JSON.stringify({ token, device_name: Device.modelName || Platform.OS }), signal: AbortSignal.timeout(10000) });
        if (!response.ok) throw new Error('Push registration failed');
        registered = token; auth = access;
        if (!active) await unregister();
      } catch { /* Push availability must not prevent CRM login or navigation. */ }
      finally { registering = false; }
    }
    async function unregister() {
      if (!registered || !auth) return;
      try { await fetch(API_BASE_URL + '/push-notifications/subscribe', { method: 'DELETE', headers: { Authorization: 'Bearer ' + auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint: 'expo:' + registered }), signal: AbortSignal.timeout(5000) }); } catch {}
    }
    function respond(response: Notifications.NotificationResponse | null) {
      if (!active || !response || handled.has(response.notification.request.identifier)) return;
      handled.add(response.notification.request.identifier);
      const data = response.notification.request.content.data || {};
      if (typeof data.submissionId === 'string' && /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(data.submissionId)) { callbacks.current.onBookingKyc(data.submissionId); void Notifications.clearLastNotificationResponseAsync(); return; }
      // Route only IDs; never open arbitrary URLs from push payloads.
      const id = typeof data.whatsappLeadId === 'string' ? data.whatsappLeadId : typeof data.conversationId === 'string' ? data.conversationId : '';
      if (/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(id)) {
        if (data.whatsappLeadId) callbacks.current.onWhatsApp(id); else callbacks.current.onChat(id);
      }
      void Notifications.clearLastNotificationResponseAsync();
    }
    void register();
    void Notifications.getLastNotificationResponseAsync().then(respond).catch(() => {});
    const responseSubscription = Notifications.addNotificationResponseReceivedListener(respond);
    const tokenSubscription = Notifications.addPushTokenListener(() => { void register(); });
    const appSubscription = AppState.addEventListener('change', state => { if (state === 'active') void register(); });
    return () => { active = false; responseSubscription.remove(); tokenSubscription.remove(); appSubscription.remove(); void unregister(); void updateAppBadge(0); };
  }, [userKey]);
  return null;
}
