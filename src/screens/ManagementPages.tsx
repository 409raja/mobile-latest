import { Text } from '../font/AppTypography';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Switch, View } from 'react-native';
import { Button, Card, Field, Label, NativePage, Select, ui } from '../components/NativePage';
import { apiFetch } from '../services/api';
import { ThemeColors } from '../theme/colors';
import { DataRow, DetailFields, readable, rowName } from './ResourcePages';
import permissionMenu from '../data/permission-menu.json';
import { LoginReportPermissions } from '../components/LoginReportPermissions';
import { LoginWorkflowPermissions } from '../components/LoginWorkflowPermissions';
import { LoginProjectPermissions } from '../components/LoginProjectPermissions';

type Props = { theme: ThemeColors; onBack: () => void };
export function CreateLoginPage({ theme, onBack }: Props) {
  const [workflowPermissions, setWorkflowPermissions] = useState<Record<string, any> | null>(null);
  const [reportPermissions, setReportPermissions] = useState<Record<string, any> | null>(null);
  const [projectPermissions, setProjectPermissions] = useState<{ id: string; name: string; selected: boolean }[] | null>(null);
  const [employees, setEmployees] = useState<DataRow[]>([]);
  const [roles, setRoles] = useState<DataRow[]>([]);
  const [users, setUsers] = useState<DataRow[]>([]);
  const [employeeId, setEmployeeId] = useState('');
  const [role, setRole] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const existing = users.find(item => item.employee_id === employeeId);
  const request = useRef(0);
  const load = useCallback(async () => { const id = ++request.current; setLoading(true); setError(''); try { const [employeeRows, roleRows, userRows] = await Promise.all([apiFetch<DataRow[]>('/employees'), apiFetch<DataRow[]>('/roles'), apiFetch<DataRow[]>('/users')]); if (id === request.current) { setEmployees(employeeRows); setRoles(roleRows); setUsers(userRows); } } catch (failure) { if (id === request.current) setError(failure instanceof Error ? failure.message : 'Unable to load login details.'); } finally { if (id === request.current) setLoading(false); } }, []);
  useEffect(() => { void load(); return () => { ++request.current; }; }, [load]);
  function selectEmployee(value: string) { setEmployeeId(value); const login = users.find(item => item.employee_id === value); const employee = employees.find(item => item.id === value); setRole(String(login?.role || '')); setEmail(String(login?.email || employee?.email || '')); setPassword(''); setConfirm(''); setMessage(''); }
  async function save() {
    if (workflowPermissions === null) { setError('Wait for authorization to load before saving.'); return; }
    if (projectPermissions === null) { setError('Wait for project access to load before saving.'); return; }
    if (!reportPermissions) { setError('Wait for report permissions to load before saving.'); return; }
    if (!employeeId || !role || !/^\S+@\S+\.\S+$/.test(email.trim()) || !existing && !password || password !== confirm) { setError('Select an employee and role, enter a valid email, and confirm the password.'); return; }
    setSaving(true); setError('');
    try { await apiFetch(existing ? `/users/${encodeURIComponent(String(existing.id))}` : '/auth/signup', { method: existing ? 'PATCH' : 'POST', body: JSON.stringify(existing ? { app_permissions: { userRights: workflowPermissions, userReports: reportPermissions, userProjects: { projects: projectPermissions } }, role, email: email.trim(), ...(password ? { password } : {}) } : { app_permissions: { userRights: workflowPermissions, userReports: reportPermissions, userProjects: { projects: projectPermissions } }, name: rowName(employees.find(item => item.id === employeeId) || {}), email: email.trim(), password, role, employee_id: employeeId }) }); setMessage(existing ? 'Employee login updated.' : 'Employee login created.'); setPassword(''); setConfirm(''); await load(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Unable to save login.'); }
    finally { setSaving(false); }
  }
  return <NativePage title="Create Login" subtitle="Create or update an employee’s login" theme={theme} onBack={onBack} loading={loading} error={error} onRefresh={() => void load()}>{message && <Text style={{ color: theme.success }} fontCategory="content">{message}</Text>}<Card theme={theme}><Select theme={theme} label="Employee" value={employeeId} options={[{ value: '', label: 'Select employee' }, ...employees.map(item => ({ value: String(item.id), label: rowName(item) }))]} onChange={selectEmployee} />{existing && <Label theme={theme}>This employee already has a login. Save will update it.</Label>}<Select theme={theme} label="Role" value={role} options={[{ value: '', label: 'Select role' }, ...roles.map(item => ({ value: String(item.name), label: String(item.name) }))]} onChange={setRole} /><Field theme={theme} label="Email" value={email} onChange={setEmail} /><Field theme={theme} label={existing ? 'New password (optional)' : 'Password'} value={password} onChange={setPassword} secure /><Field theme={theme} label="Confirm password" value={confirm} onChange={setConfirm} secure /><LoginWorkflowPermissions employeeId={employeeId} companyId={String(employees.find(item => item.id === employeeId)?.company_id || '') || undefined} theme={theme} onChange={setWorkflowPermissions} disabled={saving} /><LoginProjectPermissions employeeId={employeeId} companyId={String(employees.find(item => item.id === employeeId)?.company_id || '') || undefined} theme={theme} onChange={setProjectPermissions} disabled={saving} /><LoginReportPermissions employeeId={employeeId} companyId={String(employees.find(item => item.id === employeeId)?.company_id || '') || undefined} theme={theme} onChange={setReportPermissions} disabled={saving} /><Button theme={theme} label={saving ? 'Saving…' : existing ? 'Update login' : 'Create login'} disabled={saving || loading} onPress={() => void save()} /></Card></NativePage>;
}

export function DeviceApprovalPage({ theme, onBack }: Props) {
  const [rows, setRows] = useState<DataRow[]>([]);
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const request = useRef(0);
  const load = useCallback(async () => { const id = ++request.current; setLoading(true); setError(''); setRows([]); try { const result = await apiFetch<{ devices: DataRow[] }>(`/auth/devices${status ? `?status=${encodeURIComponent(status)}` : ''}`); if (id === request.current) setRows(result.devices); } catch (failure) { if (id === request.current) setError(failure instanceof Error ? failure.message : 'Unable to load devices.'); } finally { if (id === request.current) setLoading(false); } }, [status]);
  useEffect(() => { void load(); return () => { ++request.current; }; }, [load]);
  async function update(id: string, action: string) { setSaving(true); setError(''); try { await apiFetch(`/auth/devices/${encodeURIComponent(id)}/${action}`, { method: 'POST', body: '{}' }); await load(); } catch (failure) { setError(failure instanceof Error ? failure.message : 'Unable to update device.'); } finally { setSaving(false); } }
  return <NativePage title="Device Approval" subtitle="Manage employee login devices" theme={theme} onBack={onBack} loading={loading} error={error} onRefresh={() => void load()}><Card theme={theme}><Select theme={theme} label="Status" value={status} options={[{ value: '', label: 'All' }, ...['pending', 'approved', 'blocked'].map(value => ({ value, label: readable(value) }))]} onChange={setStatus} /></Card>{rows.map(row => <Card key={row.id} theme={theme}><DetailFields row={row} theme={theme} /><View style={ui.row}>{row.status !== 'approved' && <Button theme={theme} label="Approve" disabled={saving} onPress={() => void update(String(row.id), 'approve')} />}{row.status !== 'blocked' && <Button theme={theme} label="Block" danger disabled={saving} onPress={() => void update(String(row.id), 'block')} />}</View></Card>)}{!loading && !error && !rows.length && <Label theme={theme}>No devices found.</Label>}</NativePage>;
}

type PermissionNode = { id: string; label: string; children?: PermissionNode[] };
export function flattenPermissions(nodes: PermissionNode[]): PermissionNode[] { return nodes.flatMap(node => [node, ...flattenPermissions(node.children || [])]); }

export function MenuRolesPage({ theme, onBack }: Props) {
  const [roles, setRoles] = useState<DataRow[]>([]);
  const [role, setRole] = useState('');
  const [category, setCategory] = useState('Admin');
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(false);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const request = useRef(0);
  const roots = permissionMenu.find(item => item.label === category)?.items || [];
  const nodes = flattenPermissions(roots);
  useEffect(() => { let active = true; void apiFetch<DataRow[]>('/roles').then(data => { if (active) setRoles(data); }).catch(failure => { if (active) setError(String(failure.message)); }); return () => { active = false; }; }, []);
  const load = useCallback(async () => { const id = ++request.current; setChecked({}); setReady(false); setMessage(''); if (!role) return; setLoading(true); setError(''); try { const data = await apiFetch<{ allowed_labels: string[]; permissions: boolean[] }>(`/role-permissions?role=${encodeURIComponent(role)}&category=${encodeURIComponent(category)}`); const nodes = flattenPermissions(permissionMenu.find(item => item.label === category)?.items || []); if (id === request.current) { setChecked(Object.fromEntries(nodes.map((node, index) => [node.id, data.allowed_labels?.length ? data.allowed_labels.includes(node.label) : !!data.permissions?.[index]]))); setReady(true); } } catch (failure) { if (id === request.current) setError(failure instanceof Error ? failure.message : 'Unable to load permissions.'); } finally { if (id === request.current) setLoading(false); } }, [role, category]);
  useEffect(() => { void load(); return () => { ++request.current; }; }, [load]);
  function branch(node: PermissionNode, value: boolean) { setChecked(current => ({ ...current, ...Object.fromEntries(flattenPermissions([node]).map(item => [item.id, value])) })); }
  async function save() { setSaving(true); setError(''); try { await apiFetch('/role-permissions', { method: 'PUT', body: JSON.stringify({ role_name: role, category, permissions: nodes.map(node => !!checked[node.id]), allowed_labels: nodes.filter(node => checked[node.id]).map(node => node.label) }) }); setMessage('Permissions saved.'); } catch (failure) { setError(failure instanceof Error ? failure.message : 'Unable to save permissions.'); } finally { setSaving(false); } }
  function render(nodes: PermissionNode[], depth = 0): React.ReactNode { return nodes.map(node => <View key={node.id} style={{ marginLeft: depth ? 12 : 0, gap: 6 }}><View style={[ui.row, { justifyContent: 'space-between', flexWrap: 'nowrap', minHeight: 48 }]}><Text style={{ flex: 1, color: theme.text, fontWeight: node.children?.length ? '700' : '400' }} fontCategory="content">{node.label}</Text><Switch accessibilityLabel={node.label} disabled={!ready || saving} value={!!checked[node.id]} onValueChange={value => branch(node, value)} /></View>{node.children && render(node.children, depth + 1)}</View>); }
  return <NativePage title="Set Menu Role Wise" subtitle="CRM and mobile share these permissions" theme={theme} onBack={onBack} error={error} loading={loading} onRefresh={() => void load()}><Card theme={theme}><Select theme={theme} label="Role" value={role} options={[{ value: '', label: 'Select role' }, ...roles.map(item => ({ value: String(item.name), label: String(item.name) }))]} onChange={setRole} /><Select theme={theme} label="Category" value={category} options={permissionMenu.map(item => ({ value: item.label, label: item.label }))} onChange={setCategory} /></Card>{message && <Text style={{ color: theme.success }} fontCategory="content">{message}</Text>}{role && ready && <Card theme={theme}><Button theme={theme} label="Select all" disabled={saving} onPress={() => setChecked(Object.fromEntries(nodes.map(node => [node.id, true])))} />{render(roots)}<Button theme={theme} label={saving ? 'Saving…' : 'Save permissions'} disabled={saving || loading || !ready} onPress={() => void save()} /></Card>}</NativePage>;
}

export function SalesAssistantPage({ theme, onBack }: Props) {
  const [profile, setProfile] = useState<DataRow | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [capabilities, setCapabilities] = useState<DataRow[]>([]);
  const [properties, setProperties] = useState<DataRow[]>([]);
  const [locations, setLocations] = useState<DataRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const request = useRef(0);
  const load = useCallback(async () => { const id = ++request.current; setLoading(true); setError(''); try { const [business, caps, types, areas] = await Promise.all([apiFetch<DataRow>('/sales-assistant/config/profile'), apiFetch<DataRow[]>('/sales-assistant/config/capabilities'), apiFetch<DataRow[]>('/sales-assistant/config/property-types'), apiFetch<DataRow[]>('/sales-assistant/config/locations')]); if (id === request.current) { setProfile(business); setCapabilities(caps); setProperties(types); setLocations(areas); } } catch (failure) { if (id === request.current) setError(failure instanceof Error ? failure.message : 'Unable to load assistant settings.'); } finally { if (id === request.current) setLoading(false); } }, []);
  useEffect(() => { void load(); return () => { ++request.current; }; }, [load]);
  async function mutate(path: string, body: DataRow, method = 'PUT') { setSaving(true); setError(''); try { await apiFetch(path, { method, body: JSON.stringify(body) }); setMessage('Settings saved.'); setForm({}); await load(); } catch (failure) { setError(failure instanceof Error ? failure.message : 'Unable to save settings.'); } finally { setSaving(false); } }
  return <NativePage title="AI Sales Assistant" subtitle="Business profile, capabilities and service catalog" theme={theme} onBack={onBack} loading={loading} error={error} onRefresh={() => void load()}>{message && <Text style={{ color: theme.success }} fontCategory="content">{message}</Text>}{profile && <Card theme={theme}><Label theme={theme}>Business profile</Label>{['brand_name', 'bot_name', 'timezone', 'contact_phone', 'contact_email', 'website_url', 'office_address', 'greeting', 'unsupported_service_response'].map(key => <Field key={key} theme={theme} label={readable(key)} value={form[key] ?? String(profile[key] || '')} onChange={value => setForm({ ...form, [key]: value })} multiline={['office_address', 'greeting', 'unsupported_service_response'].includes(key)} />)}<Button theme={theme} label="Save profile" disabled={saving || loading} onPress={() => void mutate('/sales-assistant/config/profile', { ...profile, ...form, expected_config_version: profile.config_version })} /></Card>}<Card theme={theme}><Label theme={theme}>Capabilities</Label>{['residential', 'commercial', 'rental', 'resale', 'new_launch', 'investment_advisory', 'loan_assistance'].map(key => <View key={key} style={[ui.row, { justifyContent: 'space-between' }]}><Label theme={theme}>{readable(key)}</Label><Switch accessibilityLabel={readable(key)} disabled={saving || loading} value={!!capabilities.find(row => row.capability_key === key)?.enabled} onValueChange={value => void mutate(`/sales-assistant/config/capabilities/${key}`, { enabled: value, customer_visible: true })} /></View>)}</Card>{[['Property types', 'property-types', properties], ['Service locations', 'locations', locations]].map(([title, endpoint, data]) => <Card key={String(title)} theme={theme}><Label theme={theme}>{String(title)}</Label>{(data as DataRow[]).map(row => <View key={row.id} style={[ui.row, { justifyContent: 'space-between' }]}><Text style={{ flex: 1, color: theme.text }} fontCategory="content">{String(row.name || [row.city, row.locality].filter(Boolean).join(' · '))}</Text><Switch accessibilityLabel={`Active ${rowName(row)}`} disabled={saving} value={!!row.is_active} onValueChange={value => void mutate(`/sales-assistant/config/${endpoint}/${encodeURIComponent(String(row.id))}`, { is_active: value }, 'PATCH')} /></View>)}</Card>)}</NativePage>;
}
