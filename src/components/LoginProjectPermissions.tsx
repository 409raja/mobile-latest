import { Text } from '../font/AppTypography';
import { useEffect, useState } from 'react';
import { Switch, View } from 'react-native';
import { Card, Label } from './NativePage';
import { apiFetch } from '../services/api';
import { ThemeColors } from '../theme/colors';

type Project = { id: string; name: string; selected: boolean };
export function LoginProjectPermissions({ employeeId, companyId, theme, disabled, onChange }: { employeeId: string; companyId?: string; theme: ThemeColors; disabled?: boolean; onChange: (projects: Project[] | null) => void }) {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true; setProjects(null); onChange(null); setError('');
    if (!employeeId) return;
    const query = companyId ? `?company_id=${encodeURIComponent(companyId)}` : '';
    void Promise.all([apiFetch<{ userProjects: { employee_id?: string; id?: string; projects?: Project[] }[] }>(`/app-permissions${query}`), apiFetch<{ id: string; name: string; company_id?: string }[]>(`/projects${query}`)]).then(([permissions, catalog]) => {
      if (!active) return;
      const saved = permissions.userProjects.find(row => row.employee_id === employeeId || row.id === employeeId)?.projects;
      const next = catalog.filter(project => !companyId || project.company_id === companyId).map(project => ({ id: project.id, name: project.name, selected: saved === undefined || saved.some(item => (item.id ? item.id === project.id : item.name === project.name) && item.selected === true) }));
      setProjects(next); onChange(next);
    }).catch(() => { if (active) setError('Unable to load project access. Reopen this employee to retry.'); });
    return () => { active = false; };
  }, [employeeId, companyId, onChange]);
  if (!employeeId) return null;
  return <Card theme={theme}><Label theme={theme}>Project Access</Label><Text style={{ color: theme.textMuted }} fontCategory="content">Select projects this employee can work on.</Text>{error ? <Text style={{ color: theme.danger }} fontCategory="content">{error}</Text> : projects === null ? <Label theme={theme}>Loading projects…</Label> : projects.length ? projects.map(project => <View key={project.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}><Text style={{ color: theme.text, flex: 1 }} fontCategory="content">{project.name}</Text><Switch accessibilityLabel={project.name} disabled={disabled} value={project.selected} onValueChange={selected => { const next = projects.map(item => item.id === project.id ? { ...item, selected } : item); setProjects(next); onChange(next); }} /></View>) : <Label theme={theme}>No projects found.</Label>}</Card>;
}
