import { apiFetch } from './api';
import { CompanyUser } from '../types/user';
export async function agentAcceptanceError(failure: unknown) {
  const message = failure instanceof Error ? failure.message : 'Another agent may have accepted this chat.';
  const id = message.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i)?.[0];
  if (!id) return message;
  try {
    const users = await apiFetch<CompanyUser[]>('/leads/transfer-agents');
    const agent = users.find(item => item.id === id || item.employee_id === id);
    return message.replace(id, agent?.name || agent?.email || 'another agent');
  } catch { return message.replace(id, 'another agent'); }
}
