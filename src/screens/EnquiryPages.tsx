import { Text } from '../font/AppTypography';
import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Badge, Button, Card, Field, Label, NativePage, Select, ui } from '../components/NativePage';
import { LeadSearchDetail } from '../components/LeadSearchDetail';
import { LeadWorkflowDetail } from '../components/LeadWorkflowDetail';
import { useNestedBack } from '../hooks/useNestedBack';
import { apiFetch } from '../services/api';
import { exportCsv } from '../services/export-csv';
import { StoredUser } from '../services/session';
import { ThemeColors } from '../theme/colors';
import { LeadSearchItem } from '../types/lead';
import { AppTab } from '../types/navigation';
import { DataRow, rowName } from './ResourcePages';
import { validDate } from './AttendancePages';

export function EnquiryPages({ tab, theme, user, onBack }: { tab: AppTab; theme: ThemeColors; user: StoredUser | null; onBack: () => void }) {
  const [showFilters, setShowFilters] = useState(false);
  const daily = tab === 'DailyEnquiry';
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState('25');
  const [users, setUsers] = useState<DataRow[]>([]);
  const [rows, setRows] = useState<LeadSearchItem[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<LeadSearchItem | null>(null);
  const [workflow, setWorkflow] = useState(false);
  const request = useRef(0);
  useNestedBack(!!selected, tab, 'enquiry-detail', () => setSelected(null));
  useNestedBack(workflow, tab, 'followup', () => setWorkflow(false));
  useEffect(() => { let active = true; if (daily) void apiFetch<DataRow[]>('/users').then(data => { if (active) setUsers(data); }).catch(failure => { if (active) setError(String(failure.message)); }); return () => { active = false; }; }, [daily]);
  const load = useCallback(async () => { const id = ++request.current; setLoading(true); setError(''); setRows([]); const params = new URLSearchParams({ page: String(page), limit: pageSize, ...Object.fromEntries(Object.entries(filters).filter(([, value]) => value.trim())) }); try { const data = await apiFetch<{ rows: LeadSearchItem[]; pagination?: { totalPages?: number; total?: number } }>(`/leads?${params}`); if (id === request.current) { setRows(data.rows || []); setTotalPages(data.pagination?.totalPages || 1); setTotal(data.pagination?.total || 0); } } catch (failure) { if (id === request.current) setError(failure instanceof Error ? failure.message : 'Unable to load enquiries.'); } finally { if (id === request.current) setLoading(false); } }, [filters, page, pageSize]);
  useEffect(() => { void load(); return () => { ++request.current; }; }, [load]);
  function apply() { for (const key of ['enquiryFrom', 'enquiryTo', 'lastFrom', 'nextFrom']) if (draft[key] && !validDate(draft[key])) { setError('Enter valid dates in YYYY-MM-DD format.'); return; } if (draft.enquiryFrom && draft.enquiryTo && draft.enquiryTo < draft.enquiryFrom) { setError('End date must be on or after the start date.'); return; } setPage(1); setShowFilters(false); setFilters({ ...draft, lastTo: draft.lastFrom || '', nextTo: draft.nextFrom || '' }); }
  async function download() { setExporting(true); try { await exportCsv('daily-enquiry-report.csv', [['Name', 'Mobile', 'Email', 'Project', 'Source', 'Status', 'Response', 'Next follow-up'], ...rows.map(row => [row.name, row.phone, row.email, row.project, row.source, row.status, row.response, row.next_followup])]); } catch (failure) { setError(failure instanceof Error ? failure.message : 'Unable to export.'); } finally { setExporting(false); } }
  if (selected) return <NativePage title={workflow ? 'Follow Up' : 'Enquiry Details'} theme={theme} onBack={() => workflow ? setWorkflow(false) : setSelected(null)}>{workflow ? <LeadWorkflowDetail key={selected.id} onNextLead={setSelected} backTab={tab} lead={selected} user={user} theme={theme} onBack={() => setWorkflow(false)} onSaved={lead => { setSelected(lead); void load(); }} /> : <LeadSearchDetail theme={theme} lead={selected} onBack={() => setSelected(null)} onFollowUp={() => setWorkflow(true)} />}</NativePage>;
  return <NativePage title={daily ? 'Daily Enquiry' : 'Search Enquiry Details'} subtitle="Search, filter and open enquiry details" theme={theme} onBack={onBack} loading={loading} error={error} onRefresh={() => void load()}>
    <Card theme={theme}><Field theme={theme} label="Name, mobile, email, project or source" value={draft.keyword || ''} onChange={value => setDraft({ ...draft, keyword: value })} />{daily && <Button theme={theme} variant="secondary" label={showFilters ? "Hide filters" : "More filters"} onPress={() => setShowFilters(!showFilters)} />}{daily && showFilters && <><Select theme={theme} label="Status" value={draft.statusMetric || ''} options={[['', 'All'], ['withoutClosed', 'All without Dump and Success'], ['new', 'New'], ['pending', 'Pending follow-up'], ['today', 'Today’s follow-up'], ['future', 'Future follow-up'], ['todayCalled', 'Today’s called'], ['siteVisit', 'Site visit done'], ['attempted', 'Attempted'], ['dump', 'Dump'], ['success', 'Success']].map(([value, label]) => ({ value, label }))} onChange={value => setDraft({ ...draft, statusMetric: value })} /><Select theme={theme} label="Employee" value={draft.employee || ''} options={[{ value: '', label: 'All employees' }, ...users.map(row => ({ value: rowName(row), label: rowName(row) }))]} onChange={value => setDraft({ ...draft, employee: value })} />{[['source', 'Source'], ['campaign', 'Campaign'], ['project', 'Project'], ['propertyType', 'Property type'], ['enquiryFrom', 'Enquiry from (YYYY-MM-DD)'], ['enquiryTo', 'Enquiry to (YYYY-MM-DD)'], ['lastFrom', 'Last followed date (YYYY-MM-DD)'], ['nextFrom', 'Next follow-up date (YYYY-MM-DD)'], ['response', 'Response'], ['subResponse', 'Sub-response'], ['channel', 'Channel'], ['enquiryId', 'Enquiry ID']].map(([key, label]) => <Field key={key} theme={theme} label={label} value={draft[key] || ''} onChange={value => setDraft({ ...draft, [key]: value })} />)}</>}<View style={[ui.row, { justifyContent: 'space-between' }]}><Button theme={theme} label={daily ? 'Apply filters' : 'Search'} disabled={loading} onPress={apply} /><Button theme={theme} variant="text" label="Clear filters" onPress={() => { setDraft({}); setFilters({}); setPage(1); }} /></View></Card>
    <Text style={{ color: theme.textMuted }} fontCategory="content">{total} enquiries · Page {page} of {totalPages}</Text>
    {daily && <Button theme={theme} variant="secondary" label="Export current page CSV" disabled={loading || exporting || !rows.length} onPress={() => void download()} />}
    {rows.map(row => <Card theme={theme} key={row.id}><Text style={{ color: theme.text, fontWeight: '600', fontSize: 16 }} fontCategory="content">{row.name || 'Unnamed enquiry'}</Text><View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}><Text style={{ color: theme.textMuted, fontSize: 14 }} fontCategory="content">{row.phone || row.email || 'No contact'}</Text><Badge theme={theme} label={row.status || 'New'} /></View><Label theme={theme}>{row.project || 'No project'}</Label><Text style={{ color: theme.textMuted, fontSize: 14 }} fontCategory="content">Source: {row.source || 'No source'}</Text><Text style={{ color: theme.textMuted, fontSize: 14 }} fontCategory="content">Next follow-up: {row.next_followup || 'Not scheduled'}</Text><Button theme={theme} variant="secondary" label="Open enquiry" onPress={() => { setSelected(row); setWorkflow(false); }} /></Card>)}
    {!loading && !error && !rows.length && <Card theme={theme}><Label theme={theme}>No matching enquiries found.</Label></Card>}
    <Select theme={theme} label="Records per page" value={pageSize} options={['10', '25', '50', '100'].map(value => ({ value, label: value }))} onChange={value => { setPageSize(value); setPage(1); }} /><View style={[ui.row, { justifyContent: 'space-between' }]}><Button theme={theme} variant="secondary" label="Previous" disabled={loading || page <= 1} onPress={() => setPage(page - 1)} /><Button theme={theme} variant="secondary" label="Next" disabled={loading || page >= totalPages} onPress={() => setPage(page + 1)} /></View>
  </NativePage>;
}
