import { apiFetch } from './api';
import { LeadMetric, LeadSearchItem, LeadSearchResponse } from '../types/lead';

// Read the remaining queue from the server, including leads beyond the loaded page.
export async function nextFollowUpLead(excluded: Set<string>, metric: LeadMetric = 'new', keyword = '', remarkProperty = ''): Promise<LeadSearchItem | null> {
  for (const statusMetric of [metric]) {
    let page = 1;
    let totalPages = 1;
    do {
      const params = new URLSearchParams({ statusMetric, scope: 'own', page: String(page), limit: '20' });
      if (keyword) params.set('keyword', keyword);
      if (remarkProperty && (metric === 'new' || metric === 'newPending')) params.set('remarkProperty', remarkProperty);
      const data = await apiFetch<LeadSearchResponse>(`/leads?${params}`);
      const next = (data.rows || []).find(lead => !excluded.has(String(lead.id)));
      if (next) return next;
      totalPages = data.pagination?.totalPages || 1;
      page++;
    } while (page <= totalPages);
  }
  return null;
}
