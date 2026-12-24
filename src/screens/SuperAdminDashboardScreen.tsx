import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { apiFetch } from '../services/api';
import { clearSession, StoredUser } from '../services/session';

type RecordRow = {
  id: string; name: string; status?: string; plan?: string; created_at?: string;
  customer_id?: string; company_id?: string; company_code?: string; account_code?: string;
  admin_employee_code?: string; admin_name?: string; admin_email?: string;
  contact_name?: string; contact_email?: string; contact_phone?: string;
  email?: string; role?: string; force_password_change?: boolean;
};
type Tab = 'companies' | 'customers' | 'users';
const blankForm = { name: '', contact_name: '', contact_email: '', contact_phone: '', plan: 'trial', status: 'active', adminName: '', adminEmail: '', adminPassword: '', customer_id: '' };
type Form = typeof blankForm;
const c = { brand: '#0d2b52', button: '#174f7d', accent: '#23a6a8', bg: '#eef3f7', text: '#1f2937', muted: '#667085', border: '#d8e0ea', danger: '#b42318' };
const label = (value?: string) => (value || '-').replace(/_/g, ' ').replace(/\b\w/g, v => v.toUpperCase());
const date = (value?: string) => value ? new Date(value).toLocaleDateString() : '-';

export function SuperAdminDashboardScreen({ user, onLogout }: { user: StoredUser | null; onLogout: () => void }) {
  const { width } = useWindowDimensions();
  const wide = width >= 1000;
  const scroll = useRef<ScrollView>(null);
  const [customers, setCustomers] = useState<RecordRow[]>([]);
  const [companies, setCompanies] = useState<RecordRow[]>([]);
  const [users, setUsers] = useState<RecordRow[]>([]);
  const [tab, setTab] = useState<Tab>('companies');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState(false);
  const [form, setForm] = useState<Form>({ ...blankForm });
  const [editing, setEditing] = useState<{ kind: 'customers' | 'companies'; id: string } | null>(null);
  const [deleting, setDeleting] = useState<RecordRow | null>(null);
  const [password, setPassword] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const authorized = String(user?.role || '').toLowerCase() === 'super_admin';
  const companyForm = editing?.kind === 'companies';
  function feedback(text: string, failed = false) { setMessage(text); setError(failed); }
  async function loadData() {
    setLoading(true);
    try {
      const [a, b, d] = await Promise.all([apiFetch<RecordRow[]>('/customers'), apiFetch<RecordRow[]>('/companies'), apiFetch<RecordRow[]>('/users')]);
      setCustomers(a || []); setCompanies(b || []); setUsers(d || []);
    } catch (e) { feedback(e instanceof Error ? e.message : 'Unable to load dashboard', true); }
    finally { setLoading(false); }
  }
  useEffect(() => { if (authorized) void loadData(); }, [authorized]);
  function clear() { setForm({ ...blankForm }); setEditing(null); }
  function edit(kind: 'customers' | 'companies', row: RecordRow) {
    setEditing({ kind, id: row.id });
    setForm({ name: row.name || '', contact_name: row.contact_name || '', contact_email: row.contact_email || '', contact_phone: row.contact_phone || '', plan: row.plan || 'trial', status: row.status || 'active', adminName: row.admin_name || '', adminEmail: row.admin_email || '', adminPassword: '', customer_id: row.customer_id || '' });
    feedback(''); scroll.current?.scrollTo({ y: 0, animated: true });
  }
  async function save() {
    if (busy) return;
    if (!form.name.trim()) return feedback('Name is required', true);
    if (companyForm && !form.customer_id) return feedback('Customer is required', true);
    if (!editing && (!form.adminName.trim() || !form.adminEmail.trim() || !form.adminPassword)) return feedback('Customer admin login fields are required', true);
    setBusy(true);
    try {
      const payload = { ...form, name: form.name.trim(), contact_name: form.contact_name.trim(), contact_email: form.contact_email.trim(), contact_phone: form.contact_phone.trim(), adminName: form.adminName.trim(), adminEmail: form.adminEmail.trim() };
      await apiFetch(editing ? `/${editing.kind}/${encodeURIComponent(editing.id)}` : '/customers/with-admin', { method: editing ? 'PATCH' : 'POST', body: JSON.stringify(companyForm ? { name: payload.name, customer_id: payload.customer_id, plan: payload.plan, status: payload.status, adminName: payload.adminName, adminEmail: payload.adminEmail, adminPassword: payload.adminPassword } : payload) });
      feedback(editing ? `${companyForm ? 'Company' : 'Customer'} updated` : 'Customer and admin login created'); clear(); await loadData();
    } catch (e) { feedback(e instanceof Error ? e.message : 'Save failed', true); }
    finally { setBusy(false); }
  }
  async function toggle(kind: 'companies' | 'customers', row: RecordRow) {
    if (busy) return;
    setBusy(true);
    try {
      await apiFetch(`/${kind}/${encodeURIComponent(row.id)}`, { method: 'PATCH', body: JSON.stringify({ status: String(row.status).toLowerCase() === 'active' ? 'inactive' : 'active' }) });
      feedback(`${kind === 'companies' ? 'Company' : 'Customer'} status updated`); await loadData();
    } catch (e) { feedback(e instanceof Error ? e.message : 'Update failed', true); }
    finally { setBusy(false); }
  }
  async function remove() {
    if (!deleting || busy || !password) return;
    setBusy(true); setDeleteError('');
    try {
      await apiFetch(`/companies/${encodeURIComponent(deleting.id)}`, { method: 'DELETE', body: JSON.stringify({ password }) });
      if (editing?.kind === 'companies' && editing.id === deleting.id) clear();
      setDeleting(null); setPassword(''); feedback('Company deleted'); await loadData();
    } catch (e) { setDeleteError(e instanceof Error ? e.message : 'Company delete failed'); }
    finally { setBusy(false); }
  }
  const field = (key: keyof Form, title: string, secret = false) => <View style={s.field} key={key}><Text style={s.label}>{title}</Text><TextInput accessibilityLabel={title} style={s.input} value={form[key]} editable={!busy} onChangeText={v => setForm(old => ({ ...old, [key]: v }))} secureTextEntry={secret} autoCapitalize={key.toLowerCase().includes('email') || secret ? 'none' : 'sentences'} keyboardType={key.toLowerCase().includes('email') ? 'email-address' : key === 'contact_phone' ? 'phone-pad' : 'default'} placeholder={secret && editing ? 'Leave blank to keep password' : title} placeholderTextColor={c.muted} /></View>;
  const choices = (key: keyof Form, title: string, values: { value: string; title: string }[]) => <View style={s.field}><Text style={s.label}>{title}</Text><View style={s.wrap}>{values.map(v => <Pressable accessibilityRole="button" accessibilityState={{ selected: form[key] === v.value, disabled: busy }} disabled={busy} key={v.value} onPress={() => setForm(old => ({ ...old, [key]: v.value }))} style={[s.choice, form[key] === v.value && s.selected]}><Text style={[s.choiceText, form[key] === v.value && s.white]}>{v.title}</Text></Pressable>)}</View></View>;
  const rows = tab === 'companies' ? companies : tab === 'customers' ? customers : users;
  if (!authorized) return <View style={s.panel}><Text style={s.title}>Super admin access required</Text></View>;
  return <KeyboardAvoidingView style={s.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <View style={s.header}><View style={s.brand}><Image source={require('../../assets/company-logo-transparent.png')} style={s.logo} resizeMode="contain" /><View style={{ flexShrink: 1 }}><Text style={s.headerTitle}>TrackLead CRM</Text><Text style={s.headerSub}>Super Admin · {user?.name || 'Super Admin'}</Text></View></View><Button title="Logout" secondary disabled={busy} onPress={() => { void clearSession().then(onLogout).catch(e => feedback(e instanceof Error ? e.message : 'Logout failed', true)); }} /></View>
    <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={s.content} refreshControl={<RefreshControl refreshing={loading} onRefresh={() => { if (!busy) { feedback(''); void loadData(); } }} tintColor={c.brand} />}>
      <View style={s.stats}>{[['Customers', customers.length], ['Companies', companies.length], ['Active Companies', companies.filter(v => String(v.status).toLowerCase() === 'active').length], ['Users', users.length]].map(([title, count]) => <View key={title} style={[s.stat, { width: wide ? '23.5%' : '48%' }]}><Text style={s.muted}>{title}</Text><Text style={s.count}>{count}</Text></View>)}</View>
      {!!message && <View accessibilityRole="alert" style={[s.message, error && s.errorBox]}><Text style={{ color: error ? c.danger : '#067647', flex: 1 }}>{message}</Text><Pressable accessibilityLabel="Dismiss message" onPress={() => feedback('')}><Text style={s.label}>×</Text></Pressable></View>}
      <View style={[s.layout, wide && { flexDirection: 'row', alignItems: 'flex-start' }]}>
        <View style={[s.panel, wide && { width: 350 }]}><Text style={s.title}>{editing ? `Edit ${companyForm ? 'Company' : 'Customer'}` : 'Add Customer Login'}</Text>
          {companyForm && choices('customer_id', 'Customer', customers.map(v => ({ value: v.id, title: v.name })))}
          {field('name', companyForm ? 'Company Name' : 'Customer Name')}
          {!companyForm && <>{field('contact_name', 'Contact Name')}{field('contact_email', 'Contact Email')}{field('contact_phone', 'Contact Phone')}</>}
          {choices('plan', 'Plan', ['trial', 'basic', 'pro'].map(v => ({ value: v, title: label(v) })))}
          {choices('status', 'Status', ['active', 'trial', 'inactive', 'suspended'].map(v => ({ value: v, title: label(v) })))}
          {field('adminName', 'Admin Name')}{field('adminEmail', 'Admin Email')}{field('adminPassword', 'Temporary Password', true)}
          <View style={s.wrap}><Button title={busy ? 'Saving…' : editing ? `Update ${companyForm ? 'Company' : 'Customer'}` : 'Save Customer Login'} disabled={busy || loading} onPress={() => void save()} /><Button title={editing ? 'Cancel' : 'Clear'} secondary disabled={busy} onPress={clear} /></View>
        </View>
        <View style={[s.panel, wide && { flex: 1, minWidth: 0 }]}>
          <View style={s.tabs}>{(['companies', 'customers', 'users'] as Tab[]).map(v => <Pressable key={v} accessibilityRole="tab" accessibilityState={{ selected: tab === v }} onPress={() => setTab(v)} style={[s.tab, tab === v && s.activeTab]}><Text style={[s.tabText, tab === v && { color: c.brand }]}>{label(v)}</Text></Pressable>)}</View>
          {loading && <ActivityIndicator color={c.brand} style={{ margin: 12 }} />}
          {!loading && !rows.length && <Text style={s.empty}>No {tab} found</Text>}
          {rows.map(row => <View key={row.id} style={s.record}>
            <View style={s.recordHeader}><View style={{ flex: 1 }}><Text style={s.recordTitle}>{row.name || '-'}</Text><Text style={s.muted}>{tab === 'users' ? row.email || '-' : (tab === 'companies' ? row.company_code : row.account_code) || '-'}</Text></View><View style={[s.badge, { backgroundColor: ['active', 'trial'].includes(row.status || 'active') ? '#ecfdf3' : '#fff1f0' }]}><Text style={{ color: ['active', 'trial'].includes(row.status || 'active') ? '#067647' : c.danger, fontSize: 12 }}>{label(row.status || 'active')}</Text></View></View>
            {tab === 'companies' ? <><Detail title="Customer" value={customers.find(v => v.id === row.customer_id)?.name} /><Detail title="Admin ID" value={row.admin_employee_code} /></> : tab === 'customers' ? <Detail title="Contact" value={row.contact_name || row.contact_email} /> : <><Detail title="Role" value={row.role === 'customer_admin' ? 'Admin' : label(row.role)} /><Detail title="Company" value={companies.find(v => v.id === row.company_id)?.name} /><Detail title="Password Reset" value={row.force_password_change ? 'Required' : 'Done'} /></>}
            {tab !== 'users' && <><Detail title="Plan" value={label(row.plan)} /><Detail title="Created" value={date(row.created_at)} /><View style={[s.wrap, { marginTop: 12 }]}><Button title="Edit" secondary disabled={busy} onPress={() => edit(tab as 'customers' | 'companies', row)} /><Button title={String(row.status).toLowerCase() === 'active' ? 'Deactivate' : 'Activate'} secondary disabled={busy} onPress={() => void toggle(tab as 'customers' | 'companies', row)} />{tab === 'companies' && <Button title="Delete" danger disabled={busy} onPress={() => { setDeleting(row); setPassword(''); setDeleteError(''); }} />}</View></>}
          </View>)}
        </View>
      </View>
    </ScrollView>
    <Modal visible={!!deleting} transparent animationType="fade" onRequestClose={() => { if (!busy) { setDeleting(null); setPassword(''); } }}><KeyboardAvoidingView style={s.overlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><View style={s.dialog}><Text style={s.title}>Delete company?</Text><Text style={s.warning}>Delete “{deleting?.name}”? This will delete its employees, leads and logins.</Text><Text style={s.label}>Super admin password</Text><TextInput accessibilityLabel="Super admin password" style={s.input} secureTextEntry autoCapitalize="none" value={password} editable={!busy} onChangeText={setPassword} placeholder="Enter your password" placeholderTextColor={c.muted} />{!!deleteError && <Text accessibilityRole="alert" style={{ color: c.danger }}>{deleteError}</Text>}<View style={[s.wrap, { marginTop: 16 }]}><Button title={busy ? 'Deleting…' : 'Delete Company'} danger disabled={busy || !password} onPress={() => void remove()} /><Button title="Cancel" secondary disabled={busy} onPress={() => { setDeleting(null); setPassword(''); }} /></View></View></KeyboardAvoidingView></Modal>
  </KeyboardAvoidingView>;
}
function Detail({ title, value }: { title: string; value?: string }) { return <View style={s.detail}><Text style={s.muted}>{title}</Text><Text style={s.detailValue}>{value || '-'}</Text></View>; }
function Button({ title, onPress, secondary, danger, disabled }: { title: string; onPress: () => void; secondary?: boolean; danger?: boolean; disabled?: boolean }) { return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={[s.button, secondary && s.secondary, danger && { backgroundColor: c.danger }, disabled && { opacity: 0.5 }]}><Text style={[s.buttonText, secondary && { color: c.brand }]}>{title}</Text></Pressable>; }
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: c.bg }, header: { backgroundColor: c.brand, padding: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }, brand: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }, logo: { width: 40, height: 38, backgroundColor: '#fff', borderRadius: 4 }, headerTitle: { color: '#fff', fontSize: 17, fontWeight: '800' }, headerSub: { color: '#d8e0ea', fontSize: 12, marginTop: 3 }, content: { padding: 16, gap: 18, maxWidth: 1380, width: '100%', alignSelf: 'center', paddingBottom: 36 }, stats: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12 }, stat: { backgroundColor: '#fff', borderRadius: 8, padding: 16, borderWidth: 1, borderColor: c.border, borderTopWidth: 3, borderTopColor: c.accent }, count: { color: c.brand, fontSize: 28, fontWeight: '800', marginTop: 8 }, muted: { color: c.muted, fontSize: 13 }, layout: { gap: 18 }, panel: { backgroundColor: '#fff', borderWidth: 1, borderColor: c.border, borderRadius: 8, padding: 18 }, title: { color: c.brand, fontSize: 19, fontWeight: '700', marginBottom: 18 }, field: { marginBottom: 14 }, label: { color: c.text, fontSize: 13, fontWeight: '600', marginBottom: 6 }, input: { borderWidth: 1, borderColor: c.border, borderRadius: 4, paddingHorizontal: 11, paddingVertical: 10, minHeight: 44, color: c.text, backgroundColor: '#fff', fontSize: 14 }, wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, choice: { borderWidth: 1, borderColor: c.border, borderRadius: 4, paddingHorizontal: 10, paddingVertical: 10 }, selected: { backgroundColor: c.button, borderColor: c.button }, choiceText: { color: c.text, fontSize: 13 }, white: { color: '#fff' }, button: { minHeight: 40, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 4, backgroundColor: c.button, justifyContent: 'center' }, secondary: { backgroundColor: '#e8eef5' }, buttonText: { fontSize: 13, fontWeight: '700', color: '#fff' }, tabs: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: c.border, marginBottom: 14 }, tab: { flex: 1, paddingVertical: 13, alignItems: 'center', borderBottomWidth: 3, borderBottomColor: 'transparent' }, activeTab: { borderBottomColor: c.accent }, tabText: { fontSize: 14, fontWeight: '700', color: c.muted }, record: { padding: 14, marginBottom: 12, borderWidth: 1, borderColor: c.border, borderRadius: 6 }, recordHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginBottom: 12 }, recordTitle: { color: c.text, fontWeight: '700', fontSize: 16, marginBottom: 4 }, badge: { borderRadius: 20, paddingHorizontal: 9, paddingVertical: 5 }, detail: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginTop: 7 }, detailValue: { flex: 1, textAlign: 'right', color: c.text, fontSize: 13 }, empty: { color: c.muted, textAlign: 'center', padding: 24 }, message: { flexDirection: 'row', gap: 10, borderRadius: 6, padding: 12, backgroundColor: '#ecfdf3' }, errorBox: { backgroundColor: '#fff1f0' }, overlay: { flex: 1, backgroundColor: '#00000088', justifyContent: 'center', alignItems: 'center', padding: 20 }, dialog: { backgroundColor: '#fff', borderRadius: 8, padding: 22, width: '100%', maxWidth: 440, gap: 8 }, warning: { color: c.text, lineHeight: 21, marginBottom: 12 },
});
