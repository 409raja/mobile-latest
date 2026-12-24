import { Text } from '../font/AppTypography';
import { useEffect, useState } from 'react';
import { Switch, View } from 'react-native';
import { Card, Field, Label } from './NativePage';
import { apiFetch } from '../services/api';
import { ThemeColors } from '../theme/colors';
const OPTIONS = [['callCenter', 'Call Center', 'Verify and qualify incoming enquiries before sales handoff'], ['dst', 'DST — Direct Sales Team', 'Handle qualified leads, site visits and booking'], ['newOpportunityTransferRights', 'New Opportunity Transfer Rights', 'Transfer new enquiries before the first follow-up'], ['deleteFollowups', 'Delete Followups', 'Remove a history entry with a reason and retained audit copy'], ['automaticTransfer', 'Automatic Transfer', 'Receive unassigned incoming leads automatically']];
export function LoginWorkflowPermissions({ employeeId, companyId, theme, disabled, onChange }: { employeeId: string; companyId?: string; theme: ThemeColors; disabled?: boolean; onChange: (rights: Record<string, any> | null) => void }) {
  const [rights, setRights] = useState<Record<string, any> | null>(null), [error, setError] = useState('');
  useEffect(() => {
    let active = true; setRights(null); onChange(null); setError('');
    if (!employeeId) return;
    void apiFetch<{ userRights: Record<string, any>[] }>(`/app-permissions${companyId ? `?company_id=${encodeURIComponent(companyId)}` : ''}`).then(data => { if (active) { const row = data.userRights.find(item => item.employee_id === employeeId || item.id === employeeId) || {}; setRights(row); onChange(row); } }).catch(() => { if (active) setError('Unable to load workflow permissions. Reopen this employee to retry.'); });
    return () => { active = false; };
  }, [employeeId, companyId, onChange]);
  if (!employeeId) return null;
  const update = (next: Record<string, any>) => { setRights(next); onChange(next); };
  return <Card theme={theme}><Label theme={theme}>Authorization — Workflow</Label>{error ? <Text style={{ color: theme.danger }} fontCategory="content">{error}</Text> : !rights ? <Label theme={theme}>Loading permissions…</Label> : <>{OPTIONS.map(([key, title, description]) => <View key={key} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}><View style={{ flex: 1 }}><Label theme={theme}>{title}</Label><Text style={{ color: theme.textMuted, fontSize: 14 }} fontCategory="content">{description}</Text></View><Switch accessibilityLabel={title} disabled={disabled} value={rights[key] === true} onValueChange={checked => update({ ...rights, ...(checked && key === 'callCenter' ? { dst: false } : checked && key === 'dst' ? { callCenter: false } : {}), [key]: checked })} /></View>)}{rights.automaticTransfer && <Field theme={theme} label="Automatic assignment sources (comma separated; blank = all)" value={(rights.automaticTransferSources || []).join(', ')} onChange={value => update({ ...rights, automaticTransferSources: value.split(',').map(item => item.trim()).filter(Boolean) })} />}</>}</Card>;
}
