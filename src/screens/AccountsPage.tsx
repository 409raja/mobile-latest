import { Text } from '../font/AppTypography';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Modal, View } from 'react-native';
import { Button, Card, Field, Label, NativePage, Select, ui } from '../components/NativePage';
import { useNestedBack } from '../hooks/useNestedBack';
import { apiFetch } from '../services/api';
import { exportCsv } from '../services/export-csv';
import { ThemeColors } from '../theme/colors';
import { DataRow, DetailFields, readable } from './ResourcePages';
import { Metrics } from './AutomationPages';
import { validDate } from './AttendancePages';
import accountFields from '../data/account-fields.json';
import { calculatePricing, NativeBookingFields } from '../components/NativeBookingFields';
import { downloadAccountFile, uploadAccountFiles } from '../services/account-files';

type AccountRow = { lead: DataRow & { id: string }; bookings: number; totalValue: number; latestBooking?: DataRow };
type Booking = { booking: DataRow & { id: string }; payments: DataRow[]; documents: DataRow[]; loan?: DataRow; totals: DataRow };
type Account = { lead: DataRow; bookings: Booking[]; records: DataRow[]; totals: DataRow };
type Editor = { type: 'record' | 'payment' | 'booking'; record?: DataRow };
const categories = ['OVERVIEW', 'BOOKING_FORM', 'KYC', 'AGREEMENT', 'REGISTRATION', 'NOMINEE', 'POSSESSION', 'CANCELLATION', 'REFUND', 'INTERNAL_NOTE', 'OTHER_DOCUMENT'];

function bookingPrefill(account: Account, bookingId: string): Record<string, string> {
  const item = account.bookings.find(row => row.booking.id === bookingId);
  const kyc = account.records.find(row => row.category === 'KYC' && row.booking_id === bookingId) || account.records.find(row => row.category === 'KYC' && !row.booking_id);
  const data = kyc?.data as DataRow || {};
  const payment = item?.payments.find(row => row.status === 'PAID' && row.payment_type === 'TOKEN_MONEY');
  const lead = account.lead;
  const value = (input: unknown) => input == null ? '' : String(input);
  return calculatePricing({ template: 'digital-v2', booking_reference: bookingId, project: value(item?.booking.project_name), project_address: value(data.project_address), booking_date: value(item?.booking.booking_date), unit: value(item?.booking.unit_no), unit_type: value(item?.booking.unit_type), property_type: value(data.property_type || lead.property_type), a1_name: value(lead.name), a1_mobile: value(lead.phone), a1_email: value(lead.email), a1_dob: value(data.date_of_birth || lead.dob), a1_relation: value(data.father_or_spouse_name), a1_pan: value(data.pan_number), a1_address: value(data.address), a1_nationality: value(data.nationality), a1_profession: value(data.occupation || lead.profession), a1_company: value(data.employer_name), amount: value(payment?.amount || item?.booking.booking_amount), reference: value(payment?.reference_no), bank: value(payment?.bank_name), payment_date: value(payment?.paid_date || item?.booking.booking_date), price_0_total: value(item?.totals.dealValue), applicant_count: '1', booked_by: value(lead.assigned_to_name) });
}

export function AccountsPage({ theme, onBack }: { theme: ThemeColors; onBack: () => void }) {
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [rows, setRows] = useState<AccountRow[]>([]);
  const [leadId, setLeadId] = useState('');
  const [account, setAccount] = useState<Account | null>(null);
  const [category, setCategory] = useState('OVERVIEW');
  const [editor, setEditor] = useState<Editor | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [deleting, setDeleting] = useState<DataRow | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const request = useRef(0);
  const submitting = useRef(false);
  const intents = useRef(new Map<string, string>());
  const closeEditor = () => { if (!saving) setEditor(null); };
  useNestedBack(!!leadId, 'Accounts', 'customer', () => { setLeadId(''); setAccount(null); setEditor(null); });
  useNestedBack(!!editor, 'Accounts', 'account-form', closeEditor);
  const load = useCallback(async () => { const id = ++request.current; setLoading(true); setError(''); try { if (leadId) { const data = await apiFetch<Account>(`/booking-lifecycle/accounts/${encodeURIComponent(leadId)}`); if (id === request.current) setAccount(data); } else { const params = new URLSearchParams({ search, status, scope: 'account' }); const data = await apiFetch<AccountRow[]>(`/booking-lifecycle/accounts?${params}`); if (id === request.current) setRows(data); } } catch (failure) { if (id === request.current) setError(failure instanceof Error ? failure.message : 'Unable to load customer accounts.'); } finally { if (id === request.current) setLoading(false); } }, [leadId, search, status]);
  useEffect(() => { setAccount(null); setRows([]); void load(); return () => { ++request.current; }; }, [load]);
  function start(type: Editor['type'], record?: DataRow) {
    setEditor({ type, record }); setError(''); setMessage('');
    if (type === 'record') {
      const bookingId = String(record?.booking_id || account?.bookings[0]?.booking.id || '');
      const data = record?.data || (category === 'BOOKING_FORM' && account ? bookingPrefill(account, bookingId) : {});
      setForm({ title: String(record?.title || ''), status: String(record?.status || (category === 'BOOKING_FORM' ? 'SAVED' : 'ACTIVE')), booking_id: category === 'BOOKING_FORM' ? bookingId : String(record?.booking_id || ''), ...Object.fromEntries(Object.entries(data as DataRow).map(([key, value]) => [category === 'BOOKING_FORM' ? key : `data:${key}`, String(value)])) });
    }
    else if (type === 'payment') setForm({ booking_id: account?.bookings[0]?.booking.id || '', payment_type: 'INSTALLMENT', status: 'DUE', amount: '', payment_mode: 'UPI', bank_name: '', due_date: '', paid_date: '', reference_no: '', notes: '', scheduled_payment_id: '' });
    else setForm({ project_name: String(account?.lead.project || ''), unit_no: '', unit_type: '', total_value: '', booking_amount: '0', booking_date: '', notes: '' });
  }
  const fields = (accountFields as Record<string, string[][]>)[category] || [['notes', 'Details']];
  async function save() {
    if (!editor || submitting.current) return;
    for (const [key, value] of Object.entries(form)) { const fieldName = key.split(':').at(-1)!; if ((fieldName.endsWith('_date') || fieldName.endsWith('_dob') || fieldName === 'date_of_birth') && value && !validDate(value)) { setError(`${readable(fieldName)} must be a valid date (YYYY-MM-DD).`); return; } }
    let body: DataRow;
    let path: string;
    let method = 'POST';
    if (editor.type === 'record') {
      const bookingForm = category === 'BOOKING_FORM';
      const title = bookingForm ? `Booking Form · ${form.project || ''} · ${form.unit || form.a1_name || ''}`.slice(0, 180) : form.title?.trim();
      if (!title || bookingForm && (!form.booking_id || !form.project?.trim() || !form.a1_name?.trim())) { setError('Enter a title, or select a booking and enter project and applicant names for a booking form.'); return; }
      const values = bookingForm ? calculatePricing(form) : form;
      if (bookingForm && Object.entries(values).some(([key, value]) => (key.startsWith('price_') || ['amount', 'super_area', 'carpet_area', 'applicant_count'].includes(key)) && value !== '' && (!Number.isFinite(Number(value)) || Number(value) < 0))) { setError('Enter valid non-negative pricing, amounts and areas. Discount cannot exceed the basic price.'); return; }
      if (bookingForm && JSON.stringify(values).length > 49000) { setError('Booking form is too large. Use shorter details.'); return; }
      body = { title, status: bookingForm ? 'SAVED' : form.status, data: Object.fromEntries(bookingForm ? Object.entries(values).filter(([key]) => !['title', 'status', 'booking_id'].includes(key)) : Object.entries(values).filter(([key]) => key.startsWith('data:')).map(([key, value]) => [key.slice(5), value])) };
      if (editor.record) { path = `/booking-lifecycle/records/${encodeURIComponent(String(editor.record.id))}`; method = 'PATCH'; }
      else { path = `/booking-lifecycle/accounts/${encodeURIComponent(leadId)}/records`; body = { ...body, category, booking_id: form.booking_id || null }; }
    } else if (editor.type === 'payment') {
      if (!form.booking_id || !Number.isFinite(Number(form.amount)) || Number(form.amount) <= 0 || form.status === 'PAID' && !form.reference_no?.trim()) { setError('Select a booking, enter a positive amount, and provide a reference number for a paid payment.'); return; }
      const { booking_id, ...values } = form;
      body = { ...Object.fromEntries(Object.entries(values).filter(([, value]) => !!value)), amount: Number(form.amount) };
      if (form.status !== 'PAID') delete body.scheduled_payment_id;
      path = `/booking-lifecycle/bookings/${encodeURIComponent(booking_id)}/payments`;
    } else {
      if (!Number.isFinite(Number(form.total_value)) || Number(form.total_value) <= 0 || !Number.isFinite(Number(form.booking_amount)) || Number(form.booking_amount) < 0 || Number(form.booking_amount) > Number(form.total_value)) { setError('Enter a positive total value and a booking amount within that value.'); return; }
      body = { ...Object.fromEntries(Object.entries(form).filter(([, value]) => !!value)), lead_id: leadId, total_value: Number(form.total_value), booking_amount: Number(form.booking_amount || 0) };
      path = '/booking-lifecycle/bookings';
    }
    const signature = JSON.stringify([path, body]);
    if (editor.type !== 'record') { let key = intents.current.get(signature); if (!key) { key = `mobile-${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`; intents.current.set(signature, key); } body.idempotency_key = key; }
    submitting.current = true; setSaving(true); setError('');
    try { await apiFetch(path, { method, body: JSON.stringify(body) }); intents.current.delete(signature); setEditor(null); setMessage('Saved successfully.'); await load(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Unable to save account details.'); }
    finally { submitting.current = false; setSaving(false); }
  }
  async function remove() { if (!deleting?.id) return; setSaving(true); try { await apiFetch(`/booking-lifecycle/records/${encodeURIComponent(deleting.id)}`, { method: 'DELETE' }); setDeleting(null); await load(); } catch (failure) { setError(failure instanceof Error ? failure.message : 'Unable to delete record.'); setDeleting(null); } finally { setSaving(false); } }
  async function downloadLedger() { if (!account) return; try { await exportCsv('payments-ledger.csv', [['Booking', 'Type', 'Amount', 'Status', 'Due date', 'Paid date', 'Reference', 'Receipt'], ...account.bookings.flatMap(item => item.payments.map(payment => [item.booking.unit_no, payment.payment_type, payment.amount, payment.status, payment.due_date, payment.paid_date, payment.reference_no, payment.receipt_no]))]); } catch (failure) { setError(failure instanceof Error ? failure.message : 'Unable to export ledger.'); } }
  function back() { if (editor) closeEditor(); else if (leadId) { setLeadId(''); setAccount(null); setMessage(''); } else onBack(); }
  return <NativePage title={editor ? editor.type === 'record' ? readable(category) : readable(editor.type) : account ? String(account.lead.name || 'Customer account') : 'Customer Details'} subtitle="Customer accounts, bookings and payments" theme={theme} onBack={back} loading={loading} error={error} onRefresh={editor ? undefined : () => void load()}>{message && <Text style={{ color: theme.success }} fontCategory="content">{message}</Text>}{editor && account ? <Card theme={theme}>
    {editor.type === 'record' && <>
      {category !== 'BOOKING_FORM' && <><Field theme={theme} label="Record title" value={form.title || ''} onChange={value => setForm({ ...form, title: value })} /><Field theme={theme} label="Status" value={form.status || ''} onChange={value => setForm({ ...form, status: value })} /></>}
      {editor.record ? <Label theme={theme}>Booking: {account.bookings.find(item => item.booking.id === form.booking_id)?.booking.unit_no as string || 'No booking'}</Label> : <Select theme={theme} label="Booking" value={form.booking_id || ''} options={[{ value: '', label: 'No booking' }, ...account.bookings.map(item => ({ value: item.booking.id, label: String(item.booking.project_name || 'Booking') + ' · ' + String(item.booking.unit_no || '') }))]} onChange={value => setForm(category === 'BOOKING_FORM' ? { title: '', status: 'SAVED', booking_id: value, ...bookingPrefill(account, value) } : { ...form, booking_id: value })} />}
      {category === 'BOOKING_FORM' ? <NativeBookingFields theme={theme} form={form} onChange={setForm} /> : fields.map(([key, label]) => <Field key={key} theme={theme} label={label} value={form[`data:${key}`] || ''} onChange={value => setForm({ ...form, [`data:${key}`]: value })} multiline={['remarks', 'notes', 'note_text', 'address'].includes(key)} />)}
    </>}
    {editor.type === 'payment' && <><Select theme={theme} label="Booking" value={form.booking_id || ''} options={account.bookings.map(item => ({ value: item.booking.id, label: String(item.booking.project_name || 'Booking') + ' · ' + String(item.booking.unit_no || '') }))} onChange={value => setForm({ ...form, booking_id: value, scheduled_payment_id: '' })} /><Select theme={theme} label="Status" value={form.status} options={['DUE', 'PAID'].map(value => ({ value, label: value }))} onChange={value => setForm({ ...form, status: value })} />{form.status === 'PAID' && <Select theme={theme} label="Scheduled installment (optional)" value={form.scheduled_payment_id || ''} options={[{ value: '', label: 'New payment' }, ...(account.bookings.find(item => item.booking.id === form.booking_id)?.payments || []).filter(row => ['DUE', 'OVERDUE'].includes(String(row.status))).map(row => ({ value: String(row.id), label: `${row.payment_type} · ₹${row.amount} · ${row.due_date || ''}` }))]} onChange={value => { const row = account.bookings.flatMap(item => item.payments).find(row => row.id === value); setForm({ ...form, scheduled_payment_id: value, amount: row ? String(row.amount) : form.amount }); }} />}<Select theme={theme} label="Payment mode" value={form.payment_mode} options={['UPI', 'Bank Transfer', 'Cheque', 'Cash', 'Card', 'Other'].map(value => ({ value, label: value }))} onChange={value => setForm({ ...form, payment_mode: value })} />{['payment_type', 'amount', 'due_date', 'paid_date', 'bank_name', 'reference_no', 'notes'].map(key => <Field key={key} theme={theme} label={readable(key) + (key.endsWith('_date') ? ' (YYYY-MM-DD)' : '')} value={form[key] || ''} onChange={value => setForm({ ...form, [key]: value })} numeric={key === 'amount'} multiline={key === 'notes'} />)}</>}
    {editor.type === 'booking' && ['project_name', 'unit_no', 'unit_type', 'total_value', 'booking_amount', 'booking_date', 'notes'].map(key => <Field key={key} theme={theme} label={readable(key) + (key === 'booking_date' ? ' (YYYY-MM-DD)' : '')} value={form[key] || ''} onChange={value => setForm({ ...form, [key]: value })} numeric={['total_value', 'booking_amount'].includes(key)} multiline={key === 'notes'} />)}<Button theme={theme} label={saving ? 'Saving…' : 'Save'} disabled={saving} onPress={() => void save()} /><Button theme={theme} variant="secondary" label="Cancel" disabled={saving} onPress={closeEditor} />
  </Card> : account ? <><Card theme={theme}><DetailFields theme={theme} row={account.lead} /><Metrics theme={theme} data={account.totals} /></Card><Select theme={theme} label="Section" value={category} options={categories.map(value => ({ value, label: readable(value) }))} onChange={setCategory} />{category === 'OVERVIEW' ? <><Button theme={theme} label="Add booking" onPress={() => start('booking')} /><Button theme={theme} label="Add payment" disabled={!account.bookings.length} onPress={() => start('payment')} /><Button theme={theme} variant="secondary" label="Export payments ledger" disabled={!account.bookings.length} onPress={() => void downloadLedger()} />{account.bookings.map(item => <Card theme={theme} key={item.booking.id}><Label theme={theme}>Booking</Label><DetailFields theme={theme} row={item.booking} /><Metrics theme={theme} data={item.totals} /><Label theme={theme}>Payments</Label>{item.payments.map(row => <Card theme={theme} key={row.id}><DetailFields theme={theme} row={row} /></Card>)}<Label theme={theme}>Documents</Label>{item.documents.map(row => <Card theme={theme} key={row.id}><DetailFields theme={theme} row={row} /></Card>)}{item.loan && <Card theme={theme}><Label theme={theme}>Loan</Label><DetailFields theme={theme} row={item.loan} /></Card>}</Card>)}</> : <><Button theme={theme} label="Add record" onPress={() => start('record')} />{account.records.filter(row => row.category === category).map(row => <Card theme={theme} key={row.id}><DetailFields theme={theme} row={row} /><DetailFields theme={theme} row={row.data as DataRow || {}} /><View style={ui.row}><Button theme={theme} variant="secondary" label="Edit" onPress={() => start('record', row)} /><Button theme={theme} variant="secondary" label="Delete" danger onPress={() => setDeleting(row)} /></View></Card>)}{!account.records.some(row => row.category === category) && <Label theme={theme}>No records in this section.</Label>}</>}</> : !leadId && <><Card theme={theme}><Field theme={theme} label="Search customer" value={query} onChange={setQuery} /><Select theme={theme} label="Booking status" value={status} options={[{ value: '', label: 'All' }, ...['CONFIRMED', 'CANCELLED', 'REFUNDED'].map(value => ({ value, label: readable(value) }))]} onChange={setStatus} /><Button theme={theme} label="Search" onPress={() => setSearch(query.trim())} /></Card>{rows.map(row => <Card theme={theme} key={row.lead.id}><DetailFields theme={theme} row={row.lead} /><Label theme={theme}>{row.bookings} bookings · ₹{Number(row.totalValue || 0).toLocaleString('en-IN')}</Label><Button theme={theme} variant="secondary" label="Open account" onPress={() => { setLeadId(row.lead.id); setCategory('OVERVIEW'); }} /></Card>)}{!loading && !error && !rows.length && <Label theme={theme}>No customer accounts found.</Label>}</>}
    {!editor && account && category !== 'OVERVIEW' && account.records.filter(row => row.category === category).map(row => <AccountFiles key={row.id} row={row} theme={theme} onRefresh={() => void load()} onError={setError} />)}
    {!editor && account && category === 'OVERVIEW' && account.bookings.flatMap(item => item.payments).filter(row => (row.receipt_audit as { issued?: boolean } | undefined)?.issued).map(row => <Card key={row.id} theme={theme}><Label theme={theme}>Receipt {String(row.receipt_no || '')}</Label><Button theme={theme} label="Download receipt PDF" onPress={() => { void downloadAccountFile(`/booking-lifecycle/payments/${encodeURIComponent(String(row.id))}/receipt/pdf`, `receipt-${row.receipt_no || row.id}.pdf`, 'application/pdf').catch(failure => setError(String(failure.message))); }} /></Card>)}
    <Modal transparent visible={!!deleting} onRequestClose={() => { if (!saving) setDeleting(null); }}><View style={[ui.overlay, { justifyContent: 'center', padding: 24 }]}><Card theme={theme}><Label theme={theme}>Delete this account record?</Label><Button theme={theme} variant="secondary" label="Delete" danger disabled={saving} onPress={() => void remove()} /><Button theme={theme} variant="secondary" label="Cancel" disabled={saving} onPress={() => setDeleting(null)} /></Card></View></Modal>
  </NativePage>;
}

function AccountFiles({ row, theme, onRefresh, onError }: { row: DataRow; theme: ThemeColors; onRefresh: () => void; onError: (value: string) => void }) {
  const [busy, setBusy] = useState(false);
  async function upload() { setBusy(true); try { await uploadAccountFiles(String(row.id)); onRefresh(); } catch (failure) { onError(failure instanceof Error ? failure.message : 'Unable to upload files.'); } finally { setBusy(false); } }
  async function download(file?: DataRow) { setBusy(true); try { await downloadAccountFile(file ? `/booking-lifecycle/records/${encodeURIComponent(String(row.id))}/files/${encodeURIComponent(String(file.id))}` : `/booking-lifecycle/records/${encodeURIComponent(String(row.id))}/file`, String(file?.file_name || row.file_name || 'document'), String(file?.mime_type || 'application/octet-stream')); } catch (failure) { onError(failure instanceof Error ? failure.message : 'Unable to download document.'); } finally { setBusy(false); } }
  const files = row.files as DataRow[] || [];
  return <Card theme={theme}><Label theme={theme}>Files · {String(row.title || 'Account record')}</Label>{files.map(file => <Button key={file.id} theme={theme} label={`Download ${file.file_name}`} disabled={busy} onPress={() => void download(file)} />)}{row.hasFile && !files.length ? <Button theme={theme} label={`Download ${row.file_name || 'document'}`} disabled={busy} onPress={() => void download()} /> : null}<Button theme={theme} label={busy ? 'Please wait…' : 'Upload files'} disabled={busy} onPress={() => void upload()} /></Card>;
}
