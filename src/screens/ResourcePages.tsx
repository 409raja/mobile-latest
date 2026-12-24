import { Text } from '../font/AppTypography';
import { useCallback, useEffect, useRef, useState } from 'react';
import { LoginReportPermissions } from '../components/LoginReportPermissions';
import { LoginWorkflowPermissions } from '../components/LoginWorkflowPermissions';
import { LoginProjectPermissions } from '../components/LoginProjectPermissions';
import { Modal, Pressable, Switch, View } from 'react-native';
import { Button, Card, Field, Label, NativePage, Select, ui } from '../components/NativePage';
import { useNestedBack } from '../hooks/useNestedBack';
import { apiFetch } from '../services/api';
import { StoredUser } from '../services/session';
import { ThemeColors } from '../theme/colors';
import { AppTab, CRM_ROUTES } from '../types/navigation';
import { validDate } from './AttendancePages';

export type DataRow = Record<string, unknown> & { id?: string };
type FieldSpec = { key: string; label: string; required?: boolean; numeric?: boolean; multiline?: boolean; boolean?: boolean; secure?: boolean; options?: string[]; lookup?: string; useName?: boolean; default?: string | boolean | number };
type Resource = { endpoint: string; fields: FieldSpec[]; titleFields: string[]; createEndpoint?: string; deletable?: boolean; readOnly?: boolean; nested?: string };
const field = (key: string, label: string, extra: Partial<FieldSpec> = {}): FieldSpec => ({ key, label, ...extra });
const projectFields = [field('name', 'Project name', { required: true }), field('city', 'City', { lookup: '/all-masters/city', useName: true }), field('property_type', 'Property type'), field('unit_area', 'Unit area', { options: ['sq. ft', 'sq. yd', 'sq. mtr.', 'acres'] }), ...[['address', 'Address'], ['description', 'Description'], ['amenities', 'Amenities'], ['nearby_locations', 'Nearby and connectivity'], ['current_offers', 'Current offers'], ['payment_plan', 'Payment plan'], ['loan_info', 'Loan / EMI information'], ['ai_knowledge', 'AI assistant knowledge']].map(([key, label]) => field(key, label, { multiline: true })), field('lifecycle_status', 'Lifecycle status', { options: ['DRAFT', 'UPCOMING', 'PRE_LAUNCH', 'ACTIVE', 'ON_HOLD', 'SOLD_OUT', 'COMPLETED', 'ARCHIVED'], default: 'ACTIVE' }), field('display_priority', 'Display priority', { numeric: true, default: 0 }), field('customer_visible', 'Customer visible', { boolean: true, default: true }), field('accepting_enquiries', 'Accepting enquiries', { boolean: true, default: true }), field('rera_number', 'RERA number'), field('possession_date', 'Possession date (YYYY-MM-DD)'), field('construction_status', 'Construction status'), field('logo_url', 'Logo URL'), field('banner_url', 'Banner URL')];
const employeeFields = [field('title', 'Title', { options: ['Mr.', 'Ms.', 'Mrs.', 'Dr.'], default: '' }), field('first_name', 'First name', { required: true }), ...[['middle_name', 'Middle name'], ['last_name', 'Last name'], ['legacy_employee_code', 'Old CRM employee code'], ['legacy_username', 'Old CRM username'], ['acres99_username', '99Acres username'], ['mobile', 'Mobile'], ['mobile_alternate', 'Alternate mobile'], ['email', 'Email'], ['dob', 'Date of birth (YYYY-MM-DD)'], ['joining_date', 'Joining date (YYYY-MM-DD)']].map(([key, label]) => field(key, label)), ...[['department', 'Department'], ['designation', 'Designation'], ['team', 'Team / Branch'], ['city', 'City']].map(([key, label]) => field(key, label, { lookup: `/all-masters/${key}`, useName: true })), field('reporting_manager_id', 'Reporting manager', { lookup: '/employees' })];

export const RESOURCES: Partial<Record<AppTab, Resource>> = {
  Employees: { endpoint: '/employees', fields: employeeFields, titleFields: ['title', 'first_name', 'middle_name', 'last_name'], deletable: true },
  EmployeeMaster: { endpoint: '/all-masters', nested: 'data', fields: [field('name', 'Name', { required: true })], titleFields: ['name'], deletable: true },
  ViewLogin: { endpoint: '/users', fields: [field('name', 'Name', { required: true }), field('email', 'Email', { required: true }), field('role', 'Role', { lookup: '/roles', useName: true, required: true }), field('status', 'Status', { options: ['active', 'inactive'] }), field('password', 'New password (optional)', { secure: true })], titleFields: ['name'], createEndpoint: '/auth/signup' },
  Projects: { endpoint: '/projects', fields: projectFields, titleFields: ['name'], deletable: true },
  GlobalUnits: { endpoint: '/global-unit-types', fields: [field('name', 'Name', { required: true })], titleFields: ['name'], deletable: true },
  ProjectUnits: { endpoint: '/project-unit-types', fields: [field('project_id', 'Project', { lookup: '/projects', required: true }), field('global_unit_type_id', 'Global unit type', { lookup: '/global-unit-types', required: true }), field('unit_type', 'Project unit type', { required: true }), ...[['min_area', 'Min area'], ['max_area', 'Max area'], ['min_rate', 'Min rate'], ['max_rate', 'Max rate']].map(([key, label]) => field(key, label, { numeric: true })), field('area_unit', 'Area unit', { options: ['Sq.Ft.', 'Sq.Yd.', 'Sq.Mtr.', 'Acres'], default: 'Sq.Ft.' }), field('rate_type', 'Rate type', { options: ['Per Area', 'Total'], default: 'Per Area' })], titleFields: ['project_name', 'unit_type'], deletable: true },
  PaymentPlans: { endpoint: '/payment-plans', fields: [field('project_id', 'Project', { lookup: '/projects', required: true }), field('name', 'Plan name', { required: true }), field('description', 'Description', { multiline: true })], titleFields: ['project_name', 'name'], deletable: true },
  Roles: { endpoint: '/roles', fields: [field('name', 'Role name', { required: true }), field('description', 'Description', { multiline: true }), field('can_add', 'Can add', { boolean: true }), field('can_edit', 'Can edit', { boolean: true }), field('can_delete', 'Can delete', { boolean: true })], titleFields: ['name'], deletable: true },
};

export function rowName(row: DataRow) { const data = row.data as DataRow | undefined; return String(row.name || data?.name || [String(row.title || '').toLowerCase() === 'none' ? '' : row.title, row.first_name, row.middle_name, row.last_name].filter(Boolean).join(' ') || row.email || row.id || 'Record'); }
export function readable(key: string) { return key.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, value => value.toUpperCase()); }
export function DetailFields({ row, theme }: { row: DataRow; theme: ThemeColors }) { return <>{Object.entries(row).filter(([key, value]) => !['id', 'company_id', 'password', 'password_hash', 'token', 'secret', 'config'].includes(key) && !key.endsWith('_id') && value !== null && value !== undefined && value !== '' && typeof value !== 'object').map(([key, value]) => <View key={key} style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}><Text style={{ color: theme.textMuted, fontSize: 14, flex: 1, lineHeight: 20 }} fontCategory="content">{readable(key)}</Text><View style={{ flex: 1.4 }}><Label theme={theme}>{typeof value === 'boolean' ? value ? 'Yes' : 'No' : String(value)}</Label></View></View>)}</>; }

function ResourceDetails({ row, theme }: { row: DataRow; theme: ThemeColors }) {
  const [expanded, setExpanded] = useState(false);
  const entries = Object.entries(row).filter(([key, value]) => !['id', 'name', 'first_name', 'last_name', 'password', 'password_hash', 'token', 'secret', 'config', 'company_id'].includes(key) && !key.endsWith('_id') && value !== null && value !== undefined && value !== '' && typeof value !== 'object');
  const preview = entries.filter(([key]) => !['created_at', 'updated_at'].includes(key)).slice(0, 3);
  return <><View style={{ gap: 9 }}>{(expanded ? entries : preview).map(([key, value]) => <View key={key} style={{ flexDirection: 'row', gap: 12 }}><Text style={{ color: theme.textMuted, fontSize: 14, flex: 1 }} fontCategory="content">{readable(key)}</Text><Text style={{ color: theme.text, fontSize: 14, flex: 1.3, textAlign: 'right', lineHeight: 19 }} fontCategory="content">{typeof value === 'boolean' ? value ? 'Yes' : 'No' : String(value)}</Text></View>)}</View>{entries.length > preview.length && <Pressable accessibilityRole="button" onPress={() => setExpanded(!expanded)} style={{ paddingVertical: 8 }}><Text style={{ color: theme.primary, fontSize: 14, fontWeight: '600' }} fontCategory="content">{expanded ? 'Less details' : 'View all details'}</Text></Pressable>}</>;
}

export function ResourcePages({ tab, theme, user, onBack }: { tab: AppTab; theme: ThemeColors; user: StoredUser | null; onBack: () => void }) {
  const [workflowPermissions, setWorkflowPermissions] = useState<Record<string, any> | null>(null);
  const [reportPermissions, setReportPermissions] = useState<Record<string, any> | null>(null);
  const [projectPermissions, setProjectPermissions] = useState<{ id: string; name: string; selected: boolean }[] | null>(null);
  const resource = RESOURCES[tab]!;
  const [masterKey, setMasterKey] = useState('department');
  const [rows, setRows] = useState<DataRow[]>([]);
  const [lookups, setLookups] = useState<Record<string, DataRow[]>>({});
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(25);
  const [editing, setEditing] = useState<DataRow | null>(null);
  const [form, setForm] = useState<DataRow | null>(null);
  const [deleting, setDeleting] = useState<DataRow | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [rights, setRights] = useState({ can_add: false, can_edit: false, can_delete: false });
  const request = useRef(0);
  const privileged = ['admin', 'administrator', 'customer_admin', 'super_admin'].includes(String(user?.role || '').toLowerCase());
  const endpoint = tab === 'EmployeeMaster' ? `${resource.endpoint}/${masterKey}` : resource.endpoint;
  const closeForm = () => { if (!saving) { setForm(null); setEditing(null); setError(''); } };
  useNestedBack(!!form, tab, 'edit-record', closeForm);
  useEffect(() => { let active = true; if (privileged) setRights({ can_add: true, can_edit: true, can_delete: true }); else void apiFetch<(DataRow & { can_add: boolean; can_edit: boolean; can_delete: boolean })[]>('/roles').then(roles => { const role = roles.find(item => item.name === user?.role); if (active && role) setRights(role); }).catch(() => undefined); return () => { active = false; }; }, [privileged, user?.role]);
  const load = useCallback(async () => {
    const id = ++request.current; setLoading(true); setError('');
    try { const paths = [...new Set(resource.fields.map(item => item.lookup).filter((path): path is string => !!path))]; const [data, ...options] = await Promise.all([apiFetch<DataRow[]>(endpoint), ...paths.map(path => apiFetch<DataRow[]>(path))]); if (id === request.current) { setRows(data); setLookups(Object.fromEntries(paths.map((path, index) => [path, options[index]]))); } }
    catch (failure) { if (id === request.current) setError(failure instanceof Error ? failure.message : 'Unable to load records.'); }
    finally { if (id === request.current) setLoading(false); }
  }, [endpoint, resource]);
  useEffect(() => { setRows([]); setLimit(25); void load(); return () => { ++request.current; }; }, [load]);
  function start(row?: DataRow) { setEditing(row || null); const source = row && resource.nested ? row[resource.nested] as DataRow : row; setForm(Object.fromEntries(resource.fields.map(item => [item.key, source?.[item.key] ?? item.default ?? (item.boolean ? false : '')]))); setError(''); setMessage(''); }
  async function save() {
    if (!form) return;
    if (tab === 'ViewLogin' && editing?.employee_id && !workflowPermissions) { setError('Wait for authorization to load before saving.'); return; }
    if (tab === 'ViewLogin' && editing?.employee_id && projectPermissions === null) { setError('Wait for project access to load before saving.'); return; }
    if (tab === 'ViewLogin' && editing?.employee_id && !reportPermissions) { setError('Wait for report permissions to load before saving.'); return; }
    for (const item of resource.fields) {
      const value = String(form[item.key] ?? '').trim();
      if (item.required && !value) { setError(`${item.label} is required.`); return; }
      if (item.numeric && value && !Number.isFinite(Number(value))) { setError(`${item.label} must be a valid number.`); return; }
      if (['dob', 'joining_date', 'possession_date'].includes(item.key) && value && !validDate(value)) { setError(`${item.label}: enter a valid date.`); return; }
      if (item.key === 'email' && value && !/^\S+@\S+\.\S+$/.test(value)) { setError('Enter a valid email address.'); return; }
    }
    const body: DataRow = { ...form };
    if (tab === 'ViewLogin' && editing?.employee_id && reportPermissions) body.app_permissions = { userRights: workflowPermissions, userReports: reportPermissions };
    if (tab === 'ViewLogin' && editing?.employee_id && projectPermissions) body.app_permissions = { userRights: workflowPermissions, userReports: reportPermissions, userProjects: { projects: projectPermissions } };
    if (!body.password) delete body.password;
    if (body.display_priority !== undefined) body.display_priority = Number(body.display_priority);
    if (tab === 'ProjectUnits') { body.project_name = rowName((lookups['/projects'] || []).find(row => row.id === form.project_id) || {}); body.global_unit_type_name = rowName((lookups['/global-unit-types'] || []).find(row => row.id === form.global_unit_type_id) || {}); }
    if (tab === 'Employees') {
      const manager = (lookups['/employees'] || []).find(row => row.id === form.reporting_manager_id);
      body.reporting_manager = manager ? rowName(manager) : '';
    }
    const payload = resource.nested ? { ...(editing ? {} : { master_key: masterKey }), data: body, is_active: editing?.is_active ?? true } : body;
    setSaving(true); setError('');
    try { await apiFetch(editing ? `${resource.endpoint}/${encodeURIComponent(String(editing.id))}` : resource.createEndpoint || resource.endpoint, { method: editing ? 'PATCH' : 'POST', body: JSON.stringify(payload) }); setMessage(editing ? 'Record updated.' : 'Record created.'); setForm(null); setEditing(null); await load(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Unable to save record.'); }
    finally { setSaving(false); }
  }
  async function remove() { if (!deleting?.id) return; setSaving(true); try { await apiFetch(`${resource.endpoint}/${encodeURIComponent(deleting.id)}`, { method: 'DELETE' }); setDeleting(null); setMessage('Record deleted.'); await load(); } catch (failure) { setDeleting(null); setError(failure instanceof Error ? failure.message : 'Unable to delete record.'); } finally { setSaving(false); } }
  const filtered = rows.filter(row => JSON.stringify(row).toLowerCase().includes(search.toLowerCase()));
  const title = CRM_ROUTES[tab as keyof typeof CRM_ROUTES].title;
  return <NativePage title={form ? `${editing ? 'Edit' : 'Add'} · ${title}` : title} theme={theme} onBack={form ? closeForm : onBack} loading={loading} error={error} onRefresh={form ? undefined : () => void load()}>
    {message && <Text style={{ color: theme.success }} fontCategory="content">{message}</Text>}
    {form ? <Card theme={theme}>{resource.fields.map(item => item.boolean ? <View key={item.key} style={[ui.row, { justifyContent: 'space-between' }]}><Label theme={theme}>{item.label}</Label><Switch accessibilityLabel={item.label} value={!!form[item.key]} onValueChange={value => setForm({ ...form, [item.key]: value })} /></View> : item.lookup || item.options ? <Select key={item.key} theme={theme} label={item.label} value={String(form[item.key] || '')} options={[{ value: '', label: item.key === 'title' ? 'None' : 'Select' }, ...(item.options || []).map(value => ({ value, label: value })), ...(lookups[item.lookup || ''] || []).filter(row => item.key !== 'reporting_manager_id' || row.id !== editing?.id).map(row => ({ value: item.useName ? rowName(row) : String(row.id), label: rowName(row) }))]} onChange={value => setForm({ ...form, [item.key]: value })} /> : <Field key={item.key} theme={theme} label={`${item.label}${item.required ? ' *' : ''}`} value={String(form[item.key] ?? '')} onChange={value => setForm({ ...form, [item.key]: value })} numeric={item.numeric} multiline={item.multiline} secure={item.secure} />)}<>{tab === 'ViewLogin' && !!editing?.employee_id && <><LoginWorkflowPermissions employeeId={String(editing.employee_id)} companyId={String(editing.company_id || '') || undefined} theme={theme} onChange={setWorkflowPermissions} disabled={saving} /><LoginProjectPermissions employeeId={String(editing.employee_id)} companyId={String(editing.company_id || '') || undefined} theme={theme} onChange={setProjectPermissions} disabled={saving} /><LoginReportPermissions employeeId={String(editing.employee_id)} companyId={String(editing.company_id || '') || undefined} theme={theme} onChange={setReportPermissions} disabled={saving} /></>}</><Button theme={theme} label={saving ? 'Saving…' : 'Save'} onPress={() => void save()} disabled={saving || loading} /><Button theme={theme} variant="secondary" label="Cancel" onPress={closeForm} disabled={saving} /></Card> : <>
      {tab === 'EmployeeMaster' && <Card theme={theme}><Select theme={theme} label="Master type" value={masterKey} options={['department', 'designation', 'team', 'city'].map(value => ({ value, label: readable(value) }))} onChange={setMasterKey} /></Card>}
      <Field theme={theme} label="Search records" value={search} onChange={value => { setSearch(value); setLimit(25); }} />
      {rights.can_add && tab !== 'ViewLogin' && <Button theme={theme} label="Add record" onPress={() => start()} disabled={loading} />}
      <Text style={{ color: theme.textMuted }} fontCategory="content">{filtered.length} records</Text>
      {filtered.slice(0, limit).map(row => { const data = resource.nested ? row[resource.nested] as DataRow : row; return <Card key={row.id} theme={theme}><Text style={{ color: theme.text, fontWeight: '600', fontSize: 16 }} fontCategory="content">{resource.titleFields.map(key => data[key]).filter(Boolean).join(tab === 'Employees' ? ' ' : ' \u00b7 ') || rowName(data)}</Text><ResourceDetails theme={theme} row={data} /><View style={ui.row}>{rights.can_edit && <Button theme={theme} variant="secondary" label="Edit" onPress={() => start(row)} />}{resource.deletable && rights.can_delete && <Button theme={theme} variant="secondary" label="Delete" danger onPress={() => setDeleting(row)} />}</View></Card>; })}
      {!loading && !error && !filtered.length && <Card theme={theme}><Label theme={theme}>No records found.</Label></Card>}
      {filtered.length > limit && <Button theme={theme} variant="secondary" label="Show more" onPress={() => setLimit(limit + 25)} />}
    </>}
    <Modal visible={!!deleting} transparent animationType="fade" onRequestClose={() => { if (!saving) setDeleting(null); }}><View style={[ui.overlay, { justifyContent: 'center', padding: 24 }]}><Card theme={theme}><Label theme={theme}>Delete {deleting ? rowName(deleting) : 'record'}? This will remove the record.</Label><Button theme={theme} label={saving ? 'Deleting…' : 'Delete'} danger disabled={saving} onPress={() => void remove()} /><Button theme={theme} variant="secondary" label="Cancel" disabled={saving} onPress={() => setDeleting(null)} /></Card></View></Modal>
  </NativePage>;
}
