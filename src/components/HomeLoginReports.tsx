import { Text } from '../font/AppTypography';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { apiFetch } from '../services/api';
import { ThemeColors } from '../theme/colors';
import { useEmployeePermissions } from './EmployeePermissions';
type Report = { key: string; title: string; total: number; groups: Record<string, number> };
export function HomeLoginReports({ theme }: { theme: ThemeColors }) {
  const access = useEmployeePermissions();
  const [reports, setReports] = useState<Report[]>([]);
  const [expanded, setExpanded] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    const refresh = () => { void apiFetch<Report[]>('/leads/reports/home').then(data => { if (active) { setReports(data); setFailed(false); } }).catch(() => { if (active) { setReports([]); setFailed(true); } }); };
    refresh(); const timer = setInterval(refresh, 30000);
    return () => { active = false; clearInterval(timer); };
  }, []);
  return <View style={{ padding: 12, gap: 8 }}>{failed && <Text style={{ color: theme.textMuted }} fontCategory="content">Reports could not load.</Text>}{reports.filter(report => access.report(report.key)).map(report => <Pressable key={report.key} onPress={() => setExpanded(expanded === report.key ? '' : report.key)} style={{ backgroundColor: theme.surface, borderColor: theme.surfaceBorder, borderWidth: 1, borderRadius: 12, padding: 12 }}><View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}><Text style={{ color: theme.text, flex: 1 }} fontCategory="content">{report.title}</Text><Text style={{ color: theme.primary, fontWeight: 'bold' }} fontCategory="content">{report.total}</Text></View>{expanded === report.key && <View style={{ marginTop: 10, gap: 5 }}>{Object.entries(report.groups).map(([label, count]) => <Text key={label} style={{ color: theme.textMuted }} fontCategory="content">{label}: {count}</Text>)}{!report.total && <Text style={{ color: theme.textMuted }} fontCategory="content">No matching leads.</Text>}</View>}</Pressable>)}</View>;
}
