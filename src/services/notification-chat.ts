import type { WhatsAppAcceptedConversation } from '../components/WhatsAppAgentNotifier';
const listeners = new Set<(conversation: WhatsAppAcceptedConversation) => void>();
export function onNotificationChat(listener: (conversation: WhatsAppAcceptedConversation) => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
export function openNotificationChat(conversation: WhatsAppAcceptedConversation) { listeners.forEach(listener => listener(conversation)); }
