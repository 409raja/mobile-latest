type Message = { id?: string; created_at?: string; direction?: string; sender_type?: string; status?: string; raw?: { direction?: string } };
export function firstUnreadWhatsAppIndex(messages: Message[], lastReadAt?: string, unreadCount = 0) {
  const incoming = messages.map((message, index) => ({ message, index })).filter(({ message }) =>
    message.direction === 'incoming' || message.raw?.direction === 'incoming' || message.sender_type === 'customer' || message.status === 'received');
  const readTime = Date.parse(lastReadAt || '');
  if (Number.isFinite(readTime)) return incoming.find(({ message }) => Date.parse(message.created_at || '') > readTime)?.index ?? -1;
  return unreadCount > 0 ? incoming[Math.max(0, incoming.length - unreadCount)]?.index ?? -1 : -1;
}
