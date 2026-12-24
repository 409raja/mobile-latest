import { LeadSearchItem } from '../types/lead';

export function formatLeadReceivedTime(lead: LeadSearchItem): string {
  if (!lead.received_at) return 'CRM receive time unavailable';
  const date = new Date(lead.received_at);
  if (Number.isNaN(date.getTime())) return 'CRM receive time unavailable';
  return date.toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
    hour12: true, timeZone: 'Asia/Kolkata',
  }).replace(',', '');
}
