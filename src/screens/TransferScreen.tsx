import { Select } from '../components/NativePage';
import { AppFeedback } from '../components/AppFeedback';
import { Text, TextInput } from '../font/AppTypography';
import { useEmployeePermissions } from '../components/EmployeePermissions';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, RefreshControl, SafeAreaView, ScrollView, StyleSheet, View } from 'react-native';

import { BottomNavigation } from '../components/BottomNavigation';
import { useFontSettings } from '../font/FontSettingsContext';
import { useNestedBack } from '../hooks/useNestedBack';
import { apiFetch } from '../services/api';
import { StoredUser } from '../services/session';
import { ThemeColors } from '../theme/colors';
import { LeadSearchItem } from '../types/lead';
import { AppTab } from '../types/navigation';
import { CompanyUser } from '../types/user';

type TransferResponse = { rows: LeadSearchItem[]; total: number; page: number; pageSize: number; totalPages: number };
type PermissionRow = { id?: string; employee_id?: string; all?: boolean; admin?: boolean; transferRights?: boolean };
type AppPermissions = { userRights?: PermissionRow[] };
type Props = { isDark: boolean; onNavigate: (tab: AppTab) => void; theme: ThemeColors; user: StoredUser | null };
type PickerMode = 'from' | 'to';
type DumpTransferMode = 'with_dump' | 'revive_with_history' | 'revive_without_history';
const dumpTransferOptions: { mode: DumpTransferMode; label: string }[] = [
  { mode: 'with_dump', label: 'TRANSFER WITH DUMP' },
  { mode: 'revive_with_history', label: 'TRANSFER REVIVE WITH HISTORY' },
  { mode: 'revive_without_history', label: 'TRANSFER REVIVE WITHOUT HISTORY' },
];

const filters = [['All', ''], ['New', 'new'], ['New Pending', 'newPending'], ['Pending', 'pending'], ['Today', 'today'], ['Future', 'future'], ['Dump', 'dump']] as const;

export function TransferScreen({ isDark, onNavigate, theme, user }: Props) {
  const { size } = useFontSettings();
  const requestVersion = useRef(0);
  const [rows, setRows] = useState<LeadSearchItem[]>([]);
  const [users, setUsers] = useState<CompanyUser[]>([]);
  const [permissions, setPermissions] = useState<AppPermissions | null>(null);
  const [transferFrom, setTransferFrom] = useState<CompanyUser | null>(null);
  const [transferTo, setTransferTo] = useState<CompanyUser | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [expandedId, setExpandedId] = useState('');
  const [pickerMode, setPickerMode] = useState<PickerMode>('from');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [userQuery, setUserQuery] = useState('');
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [statusMetric, setStatusMetric] = useState('');
  const [propertyType, setPropertyType] = useState('');
  const remarkProperty = statusMetric === 'new' || statusMetric === 'newPending' ? propertyType : '';
  const [remarks, setRemarks] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const privileged = ['admin', 'administrator', 'customer_admin', 'super_admin'].includes(String(user?.role || '').toLowerCase());
  const permissionRow = permissions?.userRights?.find((row) => [row.id, row.employee_id].filter(Boolean).some((key) => String(key) === String(user?.employee_id || user?.id || '')));
  const access = useEmployeePermissions();
  const canTransferAny = access.right('transferRights') || access.right('newOpportunityTransferRights');
  const selectedRows = rows.filter((lead) => selected.has(lead.id));
  const isDumpTransfer = selected.size > 0 && selectedRows.length === selected.size && selectedRows.every((lead) => String(lead.status || '').toLowerCase().includes('dump'));

  // Keep one native modal and browser back layer while switching between steps.
  useNestedBack(pickerOpen || confirmOpen, 'Transfer', 'transfer-dialog', closeDialog);

  useEffect(() => { const timer = setTimeout(() => setDebouncedQuery(query.trim()), 300); return () => clearTimeout(timer); }, [query]);
  useEffect(() => {
    let activeRequest = true;
    void Promise.all([apiFetch<CompanyUser[]>('/leads/transfer-agents'), apiFetch<AppPermissions>('/app-permissions').catch(() => null)])
      .then(([companyUsers, rights]) => {
        if (!activeRequest) return;
        const active = (Array.isArray(companyUsers) ? companyUsers : []).filter((candidate) => String(candidate.status || 'active').toLowerCase() === 'active');
        setUsers(active); setPermissions(rights);
        const ownKeys = [user?.id, user?.employee_id].filter(Boolean).map(String);
        setTransferFrom(current => active.find(candidate => candidate.id === current?.id) || active.find(candidate => [candidate.id, candidate.employee_id].filter(Boolean).some(key => ownKeys.includes(String(key)))) || null);
      }).catch((loadError) => { if (!activeRequest) return; setError(loadError instanceof Error ? loadError.message : 'Employees could not be loaded.'); setLoading(false); });
    return () => { activeRequest = false; };
  }, [user?.id, user?.employee_id, privileged]);

  const loadRows = useCallback(async (targetPage = 1, refresh = false) => {
    const version = ++requestVersion.current;
    setSelected(new Set()); setExpandedId('');
    setRows([]); setTotal(0); setTotalPages(1); setPage(targetPage);
    if (!transferFrom) { setRows([]); setTotal(0); setTotalPages(1); setLoading(false); return; }
    refresh ? setRefreshing(true) : setLoading(true); setError(''); setMessage('');
    try {
      const params = new URLSearchParams({ handleBy: transferFrom.id, page: String(targetPage), pageSize: '25' });
      if (debouncedQuery) params.set('key', debouncedQuery);
      if (statusMetric) params.set('statusMetric', statusMetric);
      if (remarkProperty) params.set('remarkProperty', remarkProperty);
      const data = await apiFetch<TransferResponse>(`/leads/transfer-search?${params.toString()}`);
      if (version !== requestVersion.current) return;
      setRows(Array.isArray(data.rows) ? data.rows : []); setPage(Number(data.page) || targetPage); setTotal(Number(data.total) || 0); setTotalPages(Number(data.totalPages) || 1); setSelected(new Set()); setExpandedId('');
    } catch (loadError) { if (version !== requestVersion.current) return; setRows([]); setError(loadError instanceof Error ? loadError.message : 'Transfer leads could not be loaded.'); }
    finally { if (version === requestVersion.current) { setLoading(false); setRefreshing(false); } }
  }, [debouncedQuery, statusMetric, transferFrom, remarkProperty]);
  useEffect(() => { void loadRows(1); return () => { requestVersion.current++; }; }, [loadRows]);

  const fromUsers = useMemo(() => filterUsers(users.filter((candidate) => String(candidate.role || '').toLowerCase() !== 'super_admin' && (privileged || sameUser(candidate, user))), userQuery), [privileged, user, userQuery, users]);
  const toUsers = useMemo(() => filterUsers(users.filter((candidate) => canTransferAny || isAdmin(candidate)), userQuery), [canTransferAny, userQuery, users]);
  const pickerUsers = pickerMode === 'from' ? fromUsers : toUsers;

  function openPicker(mode: PickerMode) { setPickerMode(mode); setUserQuery(''); if (mode === 'to') setConfirmOpen(false); setPickerOpen(true); }
  function closeDialog() { if (pickerOpen) closePicker(); else setConfirmOpen(false); }
  function closePicker() { setPickerOpen(false); if (pickerMode === 'to') setConfirmOpen(true); }
  function chooseUser(candidate: CompanyUser) { if (pickerMode === 'from') { if (candidate.id === transferFrom?.id) { setPickerOpen(false); return; } requestVersion.current++; setRows([]); setTotal(0); setTotalPages(1); setPage(1); setSelected(new Set()); setExpandedId(''); setQuery(''); setDebouncedQuery(''); setStatusMetric(''); setLoading(true); setTransferFrom(candidate); setTransferTo(null); } else { setTransferTo(candidate); setConfirmOpen(true); } setPickerOpen(false); }
  function toggle(id: string) { setSelected((current) => { const next = new Set(current); next.has(id) ? next.delete(id) : next.add(id); return next; }); }
  function togglePage() { setSelected((current) => current.size === rows.length ? new Set() : new Set(rows.map((lead) => lead.id))); }
  async function submitTransfer(mode?: DumpTransferMode) {
    if (submitting) return;
    if (!selected.size) { setError('Select at least one lead.'); return; }
    if (!transferTo) { setError('Select an employee in Transfer To.'); return; }
    if (mode && !isDumpTransfer) { setError('These options are only available for dump leads.'); return; }
    setSubmitting(true); setError('');
    try {
      await Promise.all([...selected].map((id) => apiFetch(`/leads/${id}/transfer`, { method: 'PATCH', body: JSON.stringify({ assigned_to: transferTo.id, remarks: remarks.trim(), ...(isDumpTransfer ? { transfer_mode: mode || 'with_dump' } : {}) }) })));
      const count = selected.size; setConfirmOpen(false); setSelected(new Set()); setTransferTo(null); setRemarks(''); await loadRows(page); setMessage(`${count} lead${count === 1 ? '' : 's'} transferred successfully.`);
    } catch (transferError) { setError(transferError instanceof Error ? transferError.message : 'Transfer failed.'); }
    finally { setSubmitting(false); }
  }
  const start = rows.length ? (page - 1) * 25 + 1 : 0;
  const end = rows.length ? start + rows.length - 1 : 0;

  return <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.page }]}><StatusBar style={isDark ? 'light' : 'dark'} /><View style={[styles.shell, { backgroundColor: theme.background }]}>
    <View style={[styles.header, { borderBottomColor: theme.surfaceBorder }]}><Pressable onPress={() => onNavigate('Dashboard')}><Ionicons name="chevron-back" size={27} color={theme.text} /></Pressable><View style={styles.headerCopy}><Text style={[styles.title, { color: theme.text, fontSize: size('header', 22) }]}>Transfer Leads</Text><Text style={[styles.subtitle, { color: theme.textMuted, fontSize: size('label', 12) }]}>{loading || refreshing ? 'Loading employee leads...' : `Showing ${start}-${end} of ${total}`}</Text></View><View style={[styles.badge, { backgroundColor: `${theme.primary}20` }]}><Text style={[styles.badgeText, { color: theme.primary, fontSize: size('number', 18) }]}>{total}</Text></View></View>
    <View style={styles.fromRow}><Text style={[styles.fromLabel, { color: theme.textMuted, fontSize: size('label', 12) }]}>Transfer From *</Text><Pressable onPress={() => openPicker('from')} style={[styles.selector, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}><Ionicons name="person-outline" size={18} color={theme.primary} /><Text numberOfLines={1} style={[styles.selectorText, { color: transferFrom ? theme.text : theme.textMuted, fontSize: size('input', 14) }]}>{transferFrom ? userLabel(transferFrom) : 'Select employee'}</Text><Ionicons name="chevron-down" size={17} color={theme.textMuted} /></Pressable></View>
    <View style={[styles.search, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}><Ionicons name="search-outline" size={18} color={theme.textMuted} /><TextInput value={query} onChangeText={setQuery} placeholder="Name, mobile, project or status" placeholderTextColor={theme.textMuted} style={[styles.input, { color: theme.text, fontSize: size('input', 14) }, { fontWeight: '500' }]} />{!!query && <Pressable onPress={() => setQuery('')}><Ionicons name="close-circle" size={19} color={theme.textMuted} /></Pressable>}</View>
    <ScrollView horizontal style={styles.filterScroller} showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>{filters.map(([label, value]) => <Pressable key={label} onPress={() => setStatusMetric(value)} style={[styles.filter, { backgroundColor: value === statusMetric ? theme.primary : theme.surface, borderColor: value === statusMetric ? theme.primary : theme.surfaceBorder }]}><Text style={[styles.filterText, { color: value === statusMetric ? '#FFF' : theme.textMuted, fontSize: size('menu', 12) }]}>{label}</Text></Pressable>)}</ScrollView>
    {(statusMetric === 'new' || statusMetric === 'newPending') && <View style={{ paddingHorizontal: 15, paddingBottom: 8 }}><Select label="Property Type" value={propertyType} onChange={setPropertyType} theme={theme} options={[
      { value: '', label: 'All properties' },
      { value: 'villa', label: 'Villa / Independent House' },
      { value: 'apartment', label: 'Flat / Apartment / Builder Floor / Tower' },
      { value: 'plot', label: 'Plot / Land' },
      { value: 'unclear', label: 'Other / Unclear' },
    ]} /></View>}
    {!!message && <Text style={[styles.feedback, { color: theme.success }]} fontCategory="content">{message}</Text>}
    {!!rows.length && <View style={styles.selection}><Pressable onPress={togglePage} style={styles.row}><Ionicons name={selected.size === rows.length ? 'checkbox' : 'square-outline'} size={21} color={theme.primary} /><Text style={[styles.selectionText, { color: theme.text, fontSize: size('content', 14) }]}>Select page</Text></Pressable><Text style={[styles.selectionCount, { color: theme.primary, fontSize: size('number', 18) }]}>{selected.size} selected</Text></View>}
    <ScrollView contentContainerStyle={styles.list} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void loadRows(page, true)} tintColor={theme.primary} />}>
      {loading ? <State loading text="Loading transfer leads..." theme={theme} /> : error && !rows.length ? <State text={error} theme={theme} /> : !transferFrom ? <State text="Select Transfer From employee." theme={theme} /> : !rows.length ? <State text="No matching leads found." theme={theme} /> : <>
        {rows.map((lead) => { const checked = selected.has(lead.id); const expanded = expandedId === lead.id; const bucketStatus = transferStatusLabel(lead, statusMetric); const lastResponse = lead.sub_response || lead.response || ''; return <Pressable key={lead.id} onPress={() => setExpandedId(expanded ? '' : lead.id)} style={[styles.card, { backgroundColor: theme.surface, borderColor: checked ? theme.primary : theme.surfaceBorder }]}><Pressable hitSlop={10} onPress={() => toggle(lead.id)}><Ionicons name={checked ? 'checkbox' : 'square-outline'} size={22} color={checked ? theme.primary : theme.textMuted} /></Pressable><View style={styles.cardCopy}><Text numberOfLines={1} style={[styles.leadName, { color: theme.text, fontSize: size('content', 15) }]}>{lead.name || 'Unnamed Lead'}</Text><Text numberOfLines={1} style={[styles.meta, { color: theme.textMuted, fontSize: size('label', 12) }]}>{lead.project || 'No project'}</Text>{expanded && <View style={[styles.expanded, { borderTopColor: theme.divider }]}><Detail label="Mobile" value={lead.phone} theme={theme} /><Detail label="Source" value={lead.source} theme={theme} /><Detail label="Handle By" value={userLabel(transferFrom)} theme={theme} /><Detail label="Enquiry Date" value={formatDate(lead.created_at)} theme={theme} /><Detail label="Status" value={bucketStatus} theme={theme} />{!!lastResponse && <Detail label="Last Response" value={lastResponse} theme={theme} />}</View>}</View><View style={styles.cardRight}><View style={[styles.statusPill, { backgroundColor: `${statusColor(bucketStatus)}20` }]}><Text numberOfLines={1} style={[styles.statusText, { color: statusColor(bucketStatus), fontSize: size('label', 12) }]}>{bucketStatus}</Text></View><Text style={[styles.followups, { color: theme.primary, fontSize: size('number', 18) }]}>{lead.followup_count ?? 0} FU</Text><Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={17} color={theme.textMuted} /></View></Pressable>; })}
        <View style={styles.pagination}><PageButton disabled={page <= 1} icon="chevron-back" onPress={() => void loadRows(page - 1)} theme={theme} /><Text style={[styles.pageText, { color: theme.textMuted, fontSize: size('label', 12) }]}>Page {page} of {totalPages}</Text><PageButton disabled={page >= totalPages} icon="chevron-forward" onPress={() => void loadRows(page + 1)} theme={theme} /></View>
      </>}
    </ScrollView>
    <View style={[styles.actionBar, { backgroundColor: theme.surface, borderTopColor: theme.surfaceBorder }]}><View style={styles.actionCopy}><Text style={[styles.actionCount, { color: theme.text, fontSize: size('content', 14) }]}>{selected.size ? `${selected.size} record${selected.size === 1 ? '' : 's'} selected` : 'Select leads to transfer'}</Text><Text style={[styles.actionHint, { color: theme.textMuted, fontSize: size('label', 12) }]}>Choose one or multiple records</Text></View><Pressable disabled={!selected.size} onPress={() => { setError(''); setConfirmOpen(true); }} style={[styles.primaryButton, { backgroundColor: theme.primary, opacity: selected.size ? 1 : 0.42 }]}><Text style={[styles.primaryText, { fontSize: size('menu', 13) }]}>Transfer To</Text><Ionicons name="swap-horizontal" size={19} color="#FFF" /></Pressable></View>
    <BottomNavigation activeTab="Transfer" onSelect={onNavigate} theme={theme} />
    <Modal transparent animationType="fade" visible={pickerOpen || confirmOpen} onRequestClose={closeDialog}><SafeAreaView style={styles.overlay}><Pressable style={StyleSheet.absoluteFill} onPress={closeDialog} />{pickerOpen ? <View style={[styles.sheet, { backgroundColor: theme.background, borderColor: theme.surfaceBorder }]}><SheetHeader title={pickerMode === 'from' ? 'Transfer From' : 'Transfer To'} close={closePicker} theme={theme} /><View style={[styles.userSearch, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}><Ionicons name="search-outline" size={18} color={theme.textMuted} /><TextInput value={userQuery} onChangeText={setUserQuery} placeholder="Search employee" placeholderTextColor={theme.textMuted} style={[styles.input, { color: theme.text, fontSize: size('input', 14) }, { fontWeight: '500' }]} /></View><ScrollView keyboardShouldPersistTaps="handled">{pickerUsers.length ? pickerUsers.map((candidate) => <Pressable key={candidate.id} onPress={() => chooseUser(candidate)} style={[styles.userRow, { borderBottomColor: theme.divider }]}><View style={[styles.avatar, { backgroundColor: `${theme.primary}20` }]}><Text style={[styles.avatarText, { color: theme.primary, fontSize: size('menu', 13) }]}>{userLabel(candidate)[0]?.toUpperCase()}</Text></View><View><Text style={[styles.userName, { color: theme.text, fontSize: size('content', 14) }]}>{userLabel(candidate)}</Text><Text style={[styles.userRole, { color: theme.textMuted, fontSize: size('label', 12) }]}>{candidate.role || 'CRM User'}</Text></View></Pressable>) : <State text="No employee found." theme={theme} />}</ScrollView></View> : <View style={[styles.confirm, { backgroundColor: theme.background, borderColor: theme.surfaceBorder }]}><SheetHeader title={`Selected Records: ${selected.size}`} close={() => setConfirmOpen(false)} theme={theme} /><Pressable onPress={() => openPicker('to')} style={[styles.selector, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}><Ionicons name="person-add-outline" size={19} color={theme.primary} /><Text style={[styles.selectorText, { color: transferTo ? theme.text : theme.textMuted }]} fontCategory="content">{transferTo ? userLabel(transferTo) : 'Select Transfer To employee'}</Text><Ionicons name="chevron-down" size={17} color={theme.textMuted} /></Pressable><TextInput multiline value={remarks} onChangeText={setRemarks} placeholder="Transfer remarks (optional)" placeholderTextColor={theme.textMuted} style={[styles.remarks, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder, color: theme.text }, { fontWeight: '500' }]} fontCategory="input" />{isDumpTransfer ? dumpTransferOptions.map((option) => <Pressable key={option.mode} accessibilityRole="button" accessibilityLabel={option.label} disabled={submitting} onPress={() => void submitTransfer(option.mode)} style={[styles.submit, { backgroundColor: theme.primary, opacity: submitting ? 0.7 : 1 }]}><Text style={[styles.primaryText, { fontSize: size('menu', 12) }]}>{option.label}</Text></Pressable>) : <Pressable disabled={submitting} onPress={() => void submitTransfer()} style={[styles.submit, { backgroundColor: theme.primary, opacity: submitting ? 0.7 : 1 }]}>{submitting ? <ActivityIndicator color="#FFF" /> : <Text style={styles.primaryText} fontCategory="content">TRANSFER</Text>}</Pressable>}{!!error && <Text style={[styles.feedback, { color: theme.danger }]} fontCategory="content">{error}</Text>}</View>}</SafeAreaView></Modal>
  </View></SafeAreaView>;
}

function userLabel(user: CompanyUser) { return user.name || user.email || user.id; }
function sameUser(candidate: CompanyUser, current: StoredUser | null) { const keys = [current?.id, current?.employee_id, current?.email, current?.name].filter(Boolean).map(String); return [candidate.id, candidate.employee_id, candidate.email, candidate.name].filter(Boolean).some((key) => keys.includes(String(key))); }
function isAdmin(user: CompanyUser) { return ['admin', 'administrator', 'customer_admin', 'super_admin'].includes(String(user.role || '').toLowerCase()); }
function filterUsers(users: CompanyUser[], query: string) { const key = query.trim().toLowerCase(); return users.filter((user) => !key || `${user.name || ''} ${user.email || ''}`.toLowerCase().includes(key)); }
function formatDate(value?: string) { if (!value) return '—'; const date = new Date(value); return Number.isNaN(date.getTime()) ? value : date.toLocaleString('en-IN'); }
function transferStatusLabel(lead: LeadSearchItem, selectedMetric: string) {
  const labels: Record<string, string> = { new: 'New', newPending: 'New Pending', pending: 'Pending', today: 'Today', future: 'Future', dump: 'Dump', success: 'Success', getNewNumber: 'Outbound' };
  if (labels[selectedMetric]) return labels[selectedMetric];
  const rawStatus = String(lead.status || 'New').toLowerCase();
  if (rawStatus.includes('success') || rawStatus.includes('book')) return 'Success';
  if (rawStatus.includes('dump')) return 'Dump';
  if (rawStatus.includes('without review')) return 'Outbound';
  if (lead.next_followup) {
    const followDate = localDateKey(lead.next_followup);
    const today = localDateKey(new Date().toISOString());
    if (followDate > today) return 'Future';
    if (followDate === today) return 'Today';
    return 'Pending';
  }
  if (Number(lead.followup_count || 0) > 0) return 'Pending';
  return localDateKey(lead.created_at) === localDateKey(new Date().toISOString()) ? 'New' : 'New Pending';
}
function localDateKey(value?: string) { if (!value) return ''; const date = new Date(value); if (Number.isNaN(date.getTime())) return String(value).slice(0, 10); return date.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }); }
function statusColor(status?: string) { const value = String(status || '').toLowerCase(); if (value.includes('dump')) return '#F23645'; if (value.includes('success') || value.includes('book')) return '#35C979'; if (value.includes('pending')) return '#FF9D28'; if (value.includes('today')) return '#18B985'; if (value.includes('future')) return '#12B7B1'; return '#4A8CFF'; }
function Detail({ label, value, theme }: { label: string; value?: string; theme: ThemeColors }) { return <View style={styles.detail}><Text style={[styles.detailLabel, { color: theme.textMuted }]} fontCategory="label">{label}</Text><Text style={[styles.detailValue, { color: theme.text }]} fontCategory="content">{value || '—'}</Text></View>; }
function State({ loading, text, theme }: { loading?: boolean; text: string; theme: ThemeColors }) { return <AppFeedback kind={loading ? 'loading' : /could not|failed|error/i.test(text) ? 'error' : /search/i.test(text) ? 'search' : 'empty'} message={text} theme={theme} />; }
function PageButton({ disabled, icon, onPress, theme }: { disabled: boolean; icon: 'chevron-back' | 'chevron-forward'; onPress: () => void; theme: ThemeColors }) { return <Pressable disabled={disabled} onPress={onPress} style={[styles.pageButton, { borderColor: theme.surfaceBorder }]}><Ionicons name={icon} size={19} color={disabled ? theme.textMuted : theme.primary} /></Pressable>; }
function SheetHeader({ title, close, theme }: { title: string; close: () => void; theme: ThemeColors }) { return <View style={styles.sheetHeader}><Text style={[styles.sheetTitle, { color: theme.text }]} fontCategory="header">{title}</Text><Pressable onPress={close}><Ionicons name="close" size={24} color={theme.text} /></Pressable></View>; }

const styles = StyleSheet.create({
  safeArea: { flex: 1, alignItems: 'center' }, shell: { flex: 1, width: '100%', maxWidth: 520 }, header: { minHeight: 72, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1 }, headerCopy: { flex: 1, marginLeft: 10 }, title: { fontSize: 22, fontWeight: '800' }, subtitle: { marginTop: 3, fontSize: 12 }, badge: { minWidth: 42, height: 34, paddingHorizontal: 9, alignItems: 'center', justifyContent: 'center', borderRadius: 11 }, badgeText: { fontSize: 14, fontWeight: '800' },
  fromRow: { paddingHorizontal: 15, paddingTop: 14 }, fromLabel: { marginBottom: 7, fontSize: 12, fontWeight: '700' }, selector: { height: 50, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', gap: 9, borderWidth: 1, borderRadius: 13 }, selectorText: { flex: 1, fontSize: 14 }, search: { height: 48, margin: 11, marginHorizontal: 15, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', gap: 9, borderWidth: 1, borderRadius: 13 }, input: { flex: 1, height: '100%', fontSize: 14, borderWidth: 0, outlineColor: 'transparent', outlineStyle: 'solid', outlineWidth: 0 },
  filterScroller: { flexGrow: 0, flexShrink: 0, height: 48 }, filters: { height: 48, paddingHorizontal: 15, paddingBottom: 8, alignItems: 'center', gap: 8 }, filter: { height: 34, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center', borderRadius: 13, borderWidth: 1 }, filterText: { fontSize: 14, fontWeight: '700' }, selection: { paddingHorizontal: 16, paddingVertical: 9, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, row: { flexDirection: 'row', alignItems: 'center', gap: 8 }, selectionText: { fontSize: 14 }, selectionCount: { fontSize: 14, fontWeight: '700' },
  list: { padding: 15, paddingTop: 5, paddingBottom: 22, gap: 10 }, state: { minHeight: 200, alignItems: 'center', justifyContent: 'center', gap: 11 }, stateText: { textAlign: 'center', fontSize: 14 }, card: { minHeight: 86, padding: 13, flexDirection: 'row', alignItems: 'flex-start', borderRadius: 16, borderWidth: 1 }, cardCopy: { flex: 1, minWidth: 0, marginLeft: 11 }, leadName: { fontSize: 15, fontWeight: '700' }, meta: { marginTop: 6, fontSize: 12 }, cardRight: { maxWidth: 116, marginLeft: 8, alignItems: 'flex-end', gap: 7 }, statusPill: { maxWidth: 116, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 10 }, statusText: { fontSize: 14, fontWeight: '800' }, followups: { fontSize: 14, fontWeight: '800' }, expanded: { marginTop: 12, paddingTop: 9, borderTopWidth: 1, gap: 7 }, detail: { flexDirection: 'row' }, detailLabel: { width: 82, fontSize: 12 }, detailValue: { flex: 1, fontSize: 14, fontWeight: '600' },
  pagination: { marginTop: 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16 }, pageButton: { width: 42, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 11, borderWidth: 1 }, pageText: { fontSize: 14, fontWeight: '600' }, actionBar: { minHeight: 70, padding: 11, paddingHorizontal: 15, flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: 1 }, actionCopy: { flex: 1 }, actionCount: { fontSize: 14, fontWeight: '700' }, actionHint: { marginTop: 4, fontSize: 12 }, primaryButton: { height: 46, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12 }, primaryText: { color: '#FFF', fontSize: 14, fontWeight: '800' },
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#00000080' }, sheet: { height: '66%', width: '100%', maxWidth: 520, alignSelf: 'center', padding: 16, borderTopLeftRadius: 23, borderTopRightRadius: 23, borderWidth: 1 }, confirm: { width: '100%', maxWidth: 520, alignSelf: 'center', padding: 16, paddingBottom: 22, borderTopLeftRadius: 23, borderTopRightRadius: 23, borderWidth: 1 }, sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, sheetTitle: { fontSize: 22, fontWeight: '700' }, userSearch: { height: 44, marginVertical: 12, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 11, borderWidth: 1 }, userRow: { minHeight: 60, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1 }, avatar: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 19 }, avatarText: { fontSize: 14, fontWeight: '800' }, userName: { marginLeft: 10, fontSize: 14, fontWeight: '600' }, userRole: { marginLeft: 10, marginTop: 2, fontSize: 14 }, remarks: { height: 82, marginTop: 10, padding: 12, borderWidth: 1, borderRadius: 12, fontSize: 14, textAlignVertical: 'top', outlineColor: 'transparent', outlineStyle: 'solid', outlineWidth: 0 }, submit: { height: 46, marginTop: 10, alignItems: 'center', justifyContent: 'center', borderRadius: 12 }, feedback: { padding: 8, textAlign: 'center', fontSize: 14, fontWeight: '600' },
});
