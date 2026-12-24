import { LeadSearchItem } from '../types/lead';

export function formatLeadCreatedTime(lead: LeadSearchItem): string {
  if (!lead.received_at) return 'Unknown';
  const date = new Date(lead.received_at);
  if (Number.isNaN(date.getTime())) return 'Unknown';
  return date.toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
    hour12: true, timeZone: 'Asia/Kolkata',
  });
}
