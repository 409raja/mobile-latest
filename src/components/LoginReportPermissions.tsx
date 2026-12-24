import { Text } from '../font/AppTypography';
import { useEffect, useState } from 'react';
import { Switch, View } from 'react-native';
import { Card, Label } from './NativePage';
import { apiFetch } from '../services/api';
import { ThemeColors } from '../theme/colors';

const REPORTS = [['dailyWork', 'Daily Work'], ['visitMeeting', 'Visit & Meeting'], ['employeeReport', 'Employee'], ['todayStatus', 'Today / Today Followup'], ['sourceStatus', 'Source'], ['enquiryTypeStatus', 'Enquiry Type'], ['dump', 'Dump / Dump Enquiry'], ['siteVisitMeeting', 'Site-Visit/Meeting'], ['booking', 'Booking'], ['miscellaneous', 'Miscellaneous'], ['chartReport', 'Chart Report'], ['employeeStatus', 'Enquiry Follow Up'], ['followUpType', 'Follow Up Type'], ['birthdayEvent', 'Birthday Event'], ['employeeReasonDumpCount', 'Employee Reason Count']];
export function LoginReportPermissions({ employeeId, companyId, theme, onChange, disabled = false }: { employeeId: string; companyId?: string; theme: ThemeColors; onChange: (reports: Record<string, any> | null) => void; disabled?: boolean }) {
  const [values, setValues] = useState<Record<string, any> | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true; setValues(null); onChange(null); setError('');
    if (!employeeId) return;
    void apiFetch<{ userReports: Record<string, any>[] }>(`/app-permissions${companyId ? `?company_id=${encodeURIComponent(companyId)}` : ''}`).then(data => {
      if (!active) return;
      const row = data.userReports.find(item => item.employee_id === employeeId || item.id === employeeId) || {};
      const next = { ...row, ...Object.fromEntries(REPORTS.map(([key]) => [key, row.all === true || row[key] === true])) };
      setValues(next); onChange(next);
    }).catch(() => { if (active) setError('Unable to load report permissions. Reopen this employee to retry.'); });
    return () => { active = false; };
  }, [employeeId, companyId, onChange]);
  if (!employeeId) return null;
  return <Card theme={theme}><Label theme={theme}>Reports on Home Page</Label><Text style={{ color: theme.textMuted }} fontCategory="content">Controls the reports available in the Reports tab.</Text>{error ? <Text style={{ color: theme.danger }} fontCategory="content">{error}</Text> : !values ? <Text style={{ color: theme.textMuted }} fontCategory="content">Loading permissions…</Text> : REPORTS.map(([key, label]) => <View key={key} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}><Text style={{ color: theme.text, flex: 1 }} fontCategory="content">{label}</Text><Switch accessibilityLabel={label} disabled={disabled} value={values[key] === true} onValueChange={checked => { const next = { ...values, all: false, [key]: checked }; setValues(next); onChange(next); }} /></View>)}</Card>;
}
