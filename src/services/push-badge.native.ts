import * as Notifications from 'expo-notifications';
export async function updateAppBadge(count: number) { try { await Notifications.setBadgeCountAsync(Math.max(0, Math.floor(count))); } catch {} }
export async function dismissConversationNotifications(id: string) {
  try { const notifications = await Notifications.getPresentedNotificationsAsync(); await Promise.all(notifications.filter(item => item.request.content.data?.whatsappLeadId === id || item.request.content.data?.conversationId === id).map(item => Notifications.dismissNotificationAsync(item.request.identifier))); } catch {}
}
