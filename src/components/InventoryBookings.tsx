import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Text, TextInput } from '../font/AppTypography';
import { Button, Card, Select } from './NativePage';
import { LeadPopupSheet } from './LeadPopupSheet';
import { WorkflowScrollView, useWorkflowFieldFocus } from './WorkflowScrollView';
import { apiFetch } from '../services/api';
import { ThemeColors } from '../theme/colors';
import { BookingKycScreen } from '../screens/BookingKycScreen';

type Unit = { id: string; unit_no: string; project_name: string };
type Lead = { id: string; name?: string; phone?: string };
type Request = { id: string; unit_no: string; tower?: string; project_name: string; lead_name?: string; lead_phone?: string; status: string; booking_date: string; created_at: string; review_note: string; employee_name?: string; deal_amount?: string };
const bookingDate = (value: string) => String(value || '').slice(0, 10).split('-').reverse().join('/');

export function InventoryRequestForm({ unit, theme, onClose, onChanged, onContinue }: { unit: Unit | null; theme: ThemeColors; onClose: () => void; onChanged: () => void; onContinue?: (leadId: string) => void }) {
  const [leads, setLeads] = useState<Lead[]>([]), [leadId, setLeadId] = useState('');
  const [search, setSearch] = useState(''), [keyword, setKeyword] = useState('');
  const [page, setPage] = useState(1), [pages, setPages] = useState(1);
  const [date, setDate] = useState(''), [amount, setAmount] = useState('');
  const [loading, setLoading] = useState(false), [saving, setSaving] = useState(false), [error, setError] = useState('');
  const busy = useRef(false);
  useEffect(() => {
    if (!unit) return;
    setLeadId(''); setLeads([]); setSearch(''); setKeyword(''); setPage(1); setAmount(''); setError('');
    setDate(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }));
  }, [unit?.id]);
  useEffect(() => { const timer = setTimeout(() => { setKeyword(search.trim()); setPage(1); }, 300); return () => clearTimeout(timer); }, [search]);
  useEffect(() => {
    if (!unit) return;
    let active = true; setLoading(true); setError('');
    apiFetch<{ rows: Lead[]; totalPages: number }>(`/inventories/${unit.id}/booking-leads?${new URLSearchParams({ keyword, page: String(page) })}`)
      .then(data => { if (active) { setLeads(data.rows); setPages(data.totalPages); } })
      .catch(e => { if (active) { setLeads([]); setError(e.message); } }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [unit?.id, keyword, page]);
  async function submit() {
    if (!unit || busy.current) return;
    if (onContinue) { if (!leadId) { setError('Select your assigned lead first.'); return; } onContinue(leadId); return; }
    if (!leadId || !date || !amount) { setError('Select your lead, booking date and deal amount.'); return; }
    busy.current = true; setSaving(true); setError('');
    try {
      await apiFetch(`/inventories/${unit.id}/booking-requests`, { method: 'POST', body: JSON.stringify({ lead_id: leadId, booking_date: date, deal_amount: amount }) });
      onChanged(); onClose();
    } catch (e) { setError(e instanceof Error ? e.message : 'Booking request failed'); onChanged(); }
    finally { busy.current = false; setSaving(false); }
  }
  return <LeadPopupSheet visible={Boolean(unit)} title="Request Booking" theme={theme} onClose={onClose} busy={saving} footer={<Button label={saving ? 'Submitting...' : onContinue ? 'Continue to Booking & KYC' : 'Submit for Approval'} disabled={saving || !leadId} theme={theme} onPress={() => void submit()} />}>
    <WorkflowScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
      <Text style={{ color: theme.text, fontWeight: '700' }}>{unit?.project_name} · {unit?.unit_no}</Text>
      <Text style={{ color: theme.textMuted }}>{onContinue ? 'Select your customer, then complete Booking & KYC. The unit is held when you submit that form for approval.' : 'After submission this unit stays locked until the administrator approves or rejects your request.'}</Text>
      <BookingField label="Search your assigned leads" value={search} onChange={setSearch} theme={theme} />
      {leadId && <Text style={{ color: theme.success }}>Customer selected</Text>}
      {loading ? <Text style={{ color: theme.textMuted }}>Loading leads...</Text> : leads.length ? leads.map(lead => <Pressable key={lead.id} disabled={saving} accessibilityRole="radio" accessibilityState={{ checked: leadId === lead.id }} onPress={() => setLeadId(lead.id)} style={{ padding: 12, borderRadius: 10, borderWidth: 1, borderColor: leadId === lead.id ? theme.primary : theme.surfaceBorder }}><Text style={{ color: theme.text }}>{leadId === lead.id ? '● ' : '○ '}{lead.name || 'Unnamed lead'}</Text><Text style={{ color: theme.textMuted }}>{lead.phone}</Text></Pressable>) : <Text style={{ color: theme.textMuted }}>No assigned leads for this project.</Text>}
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'space-between' }}><Button label="Previous" disabled={loading || page <= 1} theme={theme} onPress={() => setPage(value => value - 1)} /><Text style={{ color: theme.textMuted }}>{page}/{pages}</Text><Button label="Next" disabled={loading || page >= pages} theme={theme} onPress={() => setPage(value => value + 1)} /></View>
      {!onContinue && <><BookingField label="Booking Date (YYYY-MM-DD)" value={date} onChange={setDate} theme={theme} />
      <BookingField label="Proposed Deal Amount" value={amount} onChange={setAmount} numeric theme={theme} /></>}
      {!!error && <Text accessibilityRole="alert" style={{ color: theme.danger }}>{error}</Text>}
    </WorkflowScrollView>
  </LeadPopupSheet>;
}

export function InventoryRequestsPanel({ theme, admin, reload, onChanged }: { theme: ThemeColors; admin: boolean; reload: number; onChanged: () => void }) {
  const [rows, setRows] = useState<Request[]>([]), [status, setStatus] = useState('');
  const [page, setPage] = useState(1), [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true), [error, setError] = useState('');
  const [review, setReview] = useState<{ row: Request; decision: string } | null>(null), [note, setNote] = useState('');
  const [saving, setSaving] = useState(false), [reviewError, setReviewError] = useState('');
  const busy = useRef(false);
  useEffect(() => {
    let active = true; setLoading(true); setError('');
    apiFetch<{ rows: Request[]; totalPages: number }>(`/inventories/booking-requests?${new URLSearchParams({ status, page: String(page) })}`)
      .then(data => { if (active) { setRows(data.rows); setPages(data.totalPages); } })
      .catch(e => { if (active) { setError(e.message); setRows([]); } }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [status, page, reload]);
  async function decide() {
    if (!review || busy.current) return;
    busy.current = true; setSaving(true); setReviewError('');
    try {
      await apiFetch(`/inventories/booking-requests/${review.row.id}/review`, { method: 'POST', body: JSON.stringify({ decision: review.decision, note }) });
      setReview(null); onChanged();
    } catch (e) { setReviewError(e instanceof Error ? e.message : 'Review failed'); onChanged(); }
    finally { busy.current = false; setSaving(false); }
  }
  return <>
    <BookingKycScreen embedded externalReload={reload} theme={theme} onBack={() => {}} additionalFilter={<Select label={admin ? 'Booking Requests' : 'My Booking Requests'} theme={theme} value={status} options={[{ value: '', label: 'All requests' }, ...['Pending', 'Approved', 'Rejected'].map(value => ({ value, label: value }))]} onChange={value => { setStatus(value); setPage(1); }} />} />
    {!loading && rows.length > 0 && <Text style={{ color: theme.textMuted, fontWeight: '700' }}>Earlier Inventory Requests</Text>}
    {loading && <Text style={{ color: theme.textMuted }}>Loading requests...</Text>}
    {!!error && <><Text style={{ color: theme.danger }}>{error}</Text><Button label="Try Again" theme={theme} onPress={onChanged} /></>}
    {!loading && rows.map(row => <Card key={row.id} theme={theme}>
      <Text style={{ color: theme.text, fontWeight: '700', fontSize: 17 }}>{row.unit_no} · {row.status === 'Pending' ? 'Pending Approval' : row.status}</Text>
      <Text style={{ color: theme.textMuted }}>{row.project_name}{row.tower ? ' · ' + row.tower : ''}</Text>
      <Text style={{ color: theme.text }}>Customer: {row.lead_name || '—'}</Text>
      <Text style={{ color: theme.text }}>Mobile No.: {row.lead_phone || '—'}</Text>
      <Text style={{ color: theme.text }}>Booking Date: {bookingDate(row.booking_date)}</Text>
      <Text style={{ color: theme.textMuted }}>Requested: {bookingDate(row.created_at)}</Text>
      {admin && <><Text style={{ color: theme.text }}>Employee: {row.employee_name || '—'}</Text><Text style={{ color: theme.text }}>Deal: ₹{Number(row.deal_amount || 0).toLocaleString('en-IN')}</Text></>}
      {!!row.review_note && <Text style={{ color: theme.textMuted }}>Admin note: {row.review_note}</Text>}
      {admin && row.status === 'Pending' && <View style={{ flexDirection: 'row', gap: 10 }}>{['Approved', 'Rejected'].map(decision => <Button key={decision} label={decision === 'Approved' ? 'Approve' : 'Reject'} theme={theme} onPress={() => { setReview({ row, decision }); setNote(''); setReviewError(''); }} />)}</View>}
    </Card>)}
    {(rows.length > 0 || page > 1) && <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><Button label="Previous" disabled={loading || page <= 1} theme={theme} onPress={() => setPage(value => value - 1)} /><Text style={{ color: theme.textMuted }}>{page}/{pages}</Text><Button label="Next" disabled={loading || page >= pages} theme={theme} onPress={() => setPage(value => value + 1)} /></View>}
    <LeadPopupSheet visible={Boolean(review)} title={review?.decision === 'Approved' ? 'Approve Booking' : 'Reject Booking'} theme={theme} busy={saving} onClose={() => setReview(null)} footer={<Button label={saving ? 'Saving...' : 'Confirm'} disabled={saving} theme={theme} onPress={() => void decide()} />}>
      <WorkflowScrollView contentContainerStyle={{ padding: 16, gap: 12 }}><Text style={{ color: theme.text }}>{review?.row.project_name} · {review?.row.unit_no}</Text><Text style={{ color: theme.textMuted }}>{review?.decision === 'Approved' ? 'This unit will become Booked for the requesting employee.' : 'This unit will become Available for a new request.'}</Text><BookingField label="Review note (optional)" value={note} onChange={setNote} theme={theme} />{!!reviewError && <Text style={{ color: theme.danger }}>{reviewError}</Text>}</WorkflowScrollView>
    </LeadPopupSheet>
  </>;
}
function BookingField({ label, value, onChange, theme, numeric }: { label: string; value: string; onChange: (value: string) => void; theme: ThemeColors; numeric?: boolean }) {
  const field = useRef<View>(null), focus = useWorkflowFieldFocus();
  return <View ref={field} collapsable={false} style={{ gap: 6 }}><Text style={{ color: theme.textMuted }}>{label}</Text><TextInput accessibilityLabel={label} value={value} onChangeText={onChange} onFocus={() => focus(field.current)} keyboardType={numeric ? 'decimal-pad' : 'default'} style={{ borderWidth: 1, borderColor: theme.surfaceBorder, color: theme.text, backgroundColor: theme.surface, minHeight: 46, borderRadius: 10, paddingHorizontal: 12 }} /></View>;
}
