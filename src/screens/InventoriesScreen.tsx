import { InventoryRequestForm, InventoryRequestsPanel } from '../components/InventoryBookings';
import { Ionicons } from '@expo/vector-icons';
import { DashboardCalendar } from '../components/DashboardCalendar';
import { InventoryCustomerPicker } from '../components/InventoryCustomerPicker';
import { BookingKycWizard } from '../components/BookingKycWizard';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Text, TextInput } from '../font/AppTypography';
import { Button, Card, NativePage, Select } from '../components/NativePage';
import { LeadPopupSheet } from '../components/LeadPopupSheet';
import { WorkflowScrollView, useWorkflowFieldFocus } from '../components/WorkflowScrollView';
import { apiFetch } from '../services/api';
import { ThemeColors } from '../theme/colors';

type Choice = { id: string; name: string };
type Options = { can_manage: boolean; projects: Choice[]; sellers: Choice[]; property_types: string[]; statuses: string[] };
type Unit = {
  id: string; project_id: string; project_name: string; property_type: string; unit_no: string; tower: string; floor: string;
  unit_type: string; area: string | null; area_unit: string; facing: string; bsp_amount: string; other_charges: string;
  total_price: string; status: string; booking_date: string | null; sale_date: string | null;
  seller_id?: string | null; seller_name?: string | null; deal_amount?: string | null; price_difference?: string | null;
  customer_lead_id?: string | null; customer_name?: string; customer_phone?: string;
  can_update?: boolean; pending_approval?: boolean; revision: number; updated_at: string;
};
type Page = { rows: Unit[]; total: number; page: number; totalPages: number; can_manage: boolean; counts?: Record<string, number> };
const blank = { project_id: '', property_type: 'Flat', unit_no: '', tower: '', floor: '', unit_type: '', area: '', area_unit: 'sq.ft.', facing: '', bsp_amount: '', other_charges: '0', status: 'Available', booking_date: '', sale_date: '', seller_id: '', deal_amount: '', customer_lead_id: '' };
const money = (value: string | null | undefined) => value == null ? '—' : `₹${Number(value).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const dateLabel = (value: string | null) => value ? value.split('-').reverse().join('/') : '—';

export function InventoriesScreen({ theme, onBack }: { theme: ThemeColors; onBack: () => void }) {
  const [options, setOptions] = useState<Options | null>(null);
  const [data, setData] = useState<Page>({ rows: [], total: 0, page: 1, totalPages: 1, can_manage: false });
  const [project, setProject] = useState(''), [property, setProperty] = useState(''), [status, setStatus] = useState('Available');
  const hasInventoryFilter = Boolean(project || property);
  const effectiveStatus = hasInventoryFilter ? status : 'Available';
  const [page, setPage] = useState(1), [reload, setReload] = useState(0);
  const [loading, setLoading] = useState(true), [error, setError] = useState('');
  const [optionsError, setOptionsError] = useState('');
  const [expanded, setExpanded] = useState('');
  const [panel, setPanel] = useState<'units' | 'requests'>('units');
  const [bookingUnit, setBookingUnit] = useState<Unit | null>(null);
  const [kycBooking, setKycBooking] = useState<{ leadId: string; unitId: string } | null>(null);
  const [draft, setDraft] = useState<typeof blank | null>(null), [editing, setEditing] = useState<Unit | null>(null);
  const [saving, setSaving] = useState(false), [formError, setFormError] = useState('');
  const request = useRef(0), saveBusy = useRef(false);
  const canManage = options?.can_manage === true && data.can_manage;

  useEffect(() => {
    let active = true;
    setOptionsError('');
    apiFetch<Options>('/inventories/options').then(value => { if (active) setOptions(value); }).catch(e => { if (active) setOptionsError(e.message || 'Inventory filters could not be loaded'); });
    return () => { active = false; };
  }, [reload]);
  const load = useCallback(async () => {
    const version = ++request.current;
    setLoading(true); setError('');
    const query = new URLSearchParams({ page: String(page) });
    if (project) query.set('project_id', project);
    if (property) query.set('property_type', property);
    if (effectiveStatus) query.set('status', effectiveStatus);
    try {
      const value = await apiFetch<Page>(`/inventories?${query}`);
      if (version === request.current) { setData(value); setExpanded(''); }
    } catch (e) { if (version === request.current) { setError(e instanceof Error ? e.message : 'Inventory could not be loaded'); setData(current => ({ ...current, rows: [], total: 0 })); } }
    finally { if (version === request.current) setLoading(false); }
  }, [page, project, property, effectiveStatus, reload]);
  useEffect(() => { void load(); return () => { request.current++; }; }, [load]);
  function openForm(unit?: Unit) {
    if (unit && !unit.can_update) return;
    setEditing(unit || null); setFormError('');
    setDraft(unit ? Object.fromEntries(Object.keys(blank).map(key => [key, unit[key as keyof Unit] ?? ''])) as typeof blank : { ...blank, project_id: project });
  }
  async function save() {
    if (!draft || saveBusy.current) return;
    if (!draft.project_id || !draft.unit_no.trim() || !draft.bsp_amount.trim()) { setFormError('Project, Unit number and BSP amount are required.'); return; }
    saveBusy.current = true; setSaving(true); setFormError('');
    try {
      await apiFetch(editing ? `/inventories/${editing.id}` : '/inventories', { method: editing ? 'PATCH' : 'POST', body: JSON.stringify({ ...draft, ...(editing ? { revision: editing.revision } : {}) }) });
      setDraft(null); setEditing(null); setReload(value => value + 1);
    } catch (e) { setFormError(e instanceof Error ? e.message : 'Inventory could not be saved'); }
    finally { saveBusy.current = false; setSaving(false); }
  }
  const choices = (rows: Choice[], all: string) => [{ value: '', label: all }, ...rows.map(row => ({ value: row.id, label: row.name }))];
  const change = (setter: (value: string) => void) => (value: string) => { setter(value); setStatus('Available'); setPage(1); };
  const statusCount = (value: string) => value ? data.counts?.[value] : data.counts ? Object.values(data.counts).reduce((sum, count) => sum + count, 0) : undefined;
  const color = (value: string) => value === 'Available' ? theme.success : value === 'Hold' ? theme.warning : value === 'Sold Out' ? theme.danger : theme.primary;
  return <>
    <NativePage title="Inventories" theme={theme} onBack={onBack} loading={loading} error={error || optionsError} onRefresh={() => setReload(value => value + 1)}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Button label="Units" selected={panel === 'units'} theme={theme} onPress={() => setPanel('units')} />
        <Button label={canManage ? 'Booking Requests' : 'My Requests'} selected={panel === 'requests'} theme={theme} onPress={() => setPanel('requests')} />
        <View style={{ flex: 1 }} />
        {canManage && <Button label="Add Unit" variant="secondary" theme={theme} disabled={!options?.projects.length} onPress={() => openForm()} />}
      </View>
      {panel === 'requests' ? <InventoryRequestsPanel theme={theme} admin={canManage} reload={reload} onChanged={() => setReload(value => value + 1)} /> : <>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1, minWidth: 0 }}><Select label="Property Type" value={property} options={[{ value: '', label: 'All properties' }, ...(options?.property_types || ['Flat', 'Villa', 'Plot', 'Commercial']).map(value => ({ value, label: value }))]} onChange={change(setProperty)} theme={theme} /></View>
        <View style={{ flex: 1, minWidth: 0 }}><Select label="Project" value={project} options={choices(options?.projects || [], 'All projects')} onChange={change(setProject)} theme={theme} /></View>
      </View>
      <View style={{ flexDirection: 'row', gap: 5 }}>
        {['', 'Available', 'Sold Out', 'Booked', 'Hold'].map(value => <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: effectiveStatus === value, disabled: !hasInventoryFilter && value !== 'Available' }} accessibilityLabel={(value || 'All') + ': ' + (statusCount(value) ?? 0) + ' units'} disabled={!hasInventoryFilter && value !== 'Available'} onPress={() => { setStatus(value); setPage(1); }} style={{ flex: 1, minWidth: 0, minHeight: 42, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: 9, paddingHorizontal: 3, opacity: !hasInventoryFilter && value !== 'Available' ? 0.45 : 1, backgroundColor: effectiveStatus === value ? color(value) + '20' : theme.surface, borderColor: effectiveStatus === value ? color(value) : theme.surfaceBorder }}>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ color: color(value), fontSize: 11, fontWeight: '700' }}>{value === 'Sold Out' ? 'Sold' : value || 'All'} {loading ? '...' : statusCount(value) ?? '-'}</Text>
        </Pressable>)}
      </View>
      <View style={{ flexDirection: 'row', paddingHorizontal: 12, gap: 8 }}>
        <Text style={{ flex: 1.1, color: theme.textMuted, fontSize: 12 }}>Flat No.</Text>
        <Text style={{ flex: 0.8, color: theme.textMuted, fontSize: 12 }}>Side</Text>
        <Text style={{ flex: 1.2, color: theme.textMuted, fontSize: 12 }}>Employee</Text>
        <Text style={{ width: 74, textAlign: 'right', color: theme.textMuted, fontSize: 12 }}>Status</Text>
      </View>
      {!loading && !data.rows.length && <Text style={{ color: theme.textMuted }} fontCategory="content">No inventory units found for these filters.{canManage ? options?.projects.length ? ' Add a unit to get started.' : ' Create a project before adding inventory.' : ''}</Text>}
      {!loading && data.rows.map(unit => <Card key={unit.id} theme={theme}>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: expanded === unit.id }} accessibilityLabel={'Unit ' + unit.unit_no + ' details'} onPress={() => setExpanded(expanded === unit.id ? '' : unit.id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40 }}>
          <View style={{ flex: 1.1, minWidth: 0, gap: 4 }}>
            <Text style={{ color: theme.text, fontSize: 16, fontWeight: '700' }} fontCategory="content">{unit.unit_no}</Text>
          </View>
          <Text style={{ color: theme.textMuted, flex: 0.8, minWidth: 0, fontSize: 12 }} numberOfLines={2} fontCategory="content">{unit.facing || '-'}</Text>
          <Text style={{ color: theme.text, flex: 1.2, minWidth: 0, fontSize: 12 }} numberOfLines={2} fontCategory="content">{unit.seller_name || '-'}</Text>
          <Text style={{ color: color(unit.status), width: 74, textAlign: 'right', fontWeight: '700', fontSize: 12 }}>{unit.pending_approval ? 'Pending' : unit.status === 'Sold Out' ? 'Sold' : unit.status} {expanded === unit.id ? '-' : '+'}</Text>
        </Pressable>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginTop: 6 }}>
          <Text style={{ flex: 1, minWidth: 0, color: theme.textMuted, fontSize: 12 }} fontCategory="label">{unit.project_name || 'Project not specified'}</Text>
          <View style={{ minWidth: 96, alignItems: 'flex-end', gap: 2 }} accessibilityLabel={'Booking Date: ' + (unit.booking_date ? dateLabel(unit.booking_date) : 'Not set')}>
            <Text style={{ color: theme.textMuted, fontSize: 11 }} fontCategory="label">Booking Date</Text>
            <Text style={{ color: theme.text, fontSize: 12, fontWeight: '600' }} fontCategory="content">{dateLabel(unit.booking_date)}</Text>
          </View>
        </View>
        {expanded === unit.id && <View style={{ gap: 10, marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: theme.divider }}>
          <Info label="Project" value={unit.project_name} theme={theme} />
          <Info label="Total Price" value={money(unit.total_price)} theme={theme} />
          <Info label="Booking Date" value={dateLabel(unit.booking_date)} theme={theme} />
          <Info label="Sale Date" value={dateLabel(unit.sale_date)} theme={theme} />
          <Info label="Customer Name" value={unit.customer_name} theme={theme} />
          <Info label="Mobile No." value={unit.customer_phone} theme={theme} />
          {([['Tower / Block', unit.tower], ['Floor', unit.floor], ['Property Type', unit.property_type], ['Unit Type', unit.unit_type], ['Area', unit.area ? `${unit.area} ${unit.area_unit}` : ''], ['Facing / Side', unit.facing], ['BSP Amount', money(unit.bsp_amount)], ['Other Charges', money(unit.other_charges)]] as [string, string][]).map(([label, value]) => <Info key={label} label={label} value={value} theme={theme} />)}
          {!canManage && <Button label={unit.pending_approval ? 'Pending Approval' : unit.status === 'Available' ? 'Request Booking' : 'Booking Unavailable'} disabled={unit.pending_approval || unit.status !== 'Available'} theme={theme} onPress={() => setBookingUnit(unit)} />}
          <Info label="Selling Employee" value={unit.seller_name} theme={theme} />
          {canManage && <>
            <Info label="Final Deal Amount" value={money(unit.deal_amount)} theme={theme} />
            <Info label="Discount (+) / Premium (−)" value={money(unit.price_difference)} theme={theme} />
            {unit.status === 'Sold Out' ? <Text style={{ color: theme.textMuted }} fontCategory="label">Sold unit · details locked</Text> : unit.can_update ? <Button label="Update Unit" disabled={unit.pending_approval} theme={theme} onPress={() => openForm(unit)} /> : <Text style={{ color: theme.textMuted }} fontCategory="label">Unit details locked · update already used</Text>}
          </>}
        </View>}
      </Card>)}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <Button label="Previous" theme={theme} disabled={loading || page <= 1} onPress={() => setPage(value => value - 1)} />
        <Text style={{ color: theme.textMuted }} fontCategory="label">{page} / {data.totalPages}</Text>
        <Button label="Next" theme={theme} disabled={loading || page >= data.totalPages} onPress={() => setPage(value => value + 1)} />
      </View>
      </>}
    </NativePage>
    <InventoryRequestForm unit={bookingUnit} theme={theme} onClose={() => setBookingUnit(null)} onChanged={() => setReload(value => value + 1)} onContinue={leadId => { if (bookingUnit) { setKycBooking({ leadId, unitId: bookingUnit.id }); setBookingUnit(null); } }} />
    {kycBooking && <BookingKycWizard leadId={kycBooking.leadId} inventoryUnitId={kycBooking.unitId} theme={theme} onClose={() => setKycBooking(null)} onChanged={() => setReload(value => value + 1)} />}
    <LeadPopupSheet title={editing ? 'Update Inventory Unit' : 'Add Inventory Unit'} visible={draft !== null} theme={theme} busy={saving} onClose={() => setDraft(null)} footer={<Button label={saving ? 'Saving…' : editing ? 'Update Unit' : 'Add Unit'} theme={theme} disabled={saving} onPress={() => void save()} />}>
      {draft && <WorkflowScrollView contentContainerStyle={{ padding: 16, gap: 14 }} keyboardShouldPersistTaps="handled">
        <Select label="Project *" value={draft.project_id} options={choices(options?.projects || [], 'Select project')} onChange={value => setDraft({ ...draft, project_id: value, customer_lead_id: '' })} theme={theme} />
        <Select label="Property Type" value={draft.property_type} options={(options?.property_types || []).map(value => ({ value, label: value }))} onChange={value => setDraft({ ...draft, property_type: value })} theme={theme} />
        {([['unit_no', 'Unit / Flat No. *'], ['tower', 'Tower / Block'], ['floor', 'Floor'], ['unit_type', 'Unit Type (e.g. 2 BHK)'], ['area', 'Area'], ['area_unit', 'Area Unit'], ['facing', 'Facing / Side'], ['bsp_amount', 'BSP Amount *'], ['other_charges', 'Other Charges']] as [keyof typeof blank, string][]).map(([key, label]) => <InventoryField key={key} label={label} value={draft[key]} numeric={['area', 'bsp_amount', 'other_charges'].includes(key)} theme={theme} onChange={value => setDraft({ ...draft, [key]: value })} />)}
        <Text style={{ color: theme.primary, fontWeight: '700' }} fontCategory="content">Total: {money(String((Number(draft.bsp_amount) || 0) + (Number(draft.other_charges) || 0)))}</Text>
        <Select label="Status" value={draft.status} options={(options?.statuses || []).map(value => ({ value, label: value }))} onChange={value => setDraft({ ...draft, status: value })} theme={theme} />
        <InventoryBookingDate value={draft.booking_date} disabled={saving} onChange={value => setDraft({ ...draft, booking_date: value })} theme={theme} />
        <Select label="Selling Employee (admin only)" value={draft.seller_id} options={choices(options?.sellers || [], 'Select seller')} onChange={value => setDraft({ ...draft, seller_id: value, customer_lead_id: '' })} theme={theme} />
        {draft.status !== 'Available' && <InventoryCustomerPicker project={draft.project_id} seller={draft.seller_id} value={draft.customer_lead_id} customerName={editing?.customer_name} customerPhone={editing?.customer_phone} theme={theme} onChange={value => setDraft({ ...draft, customer_lead_id: value })} />}
        <InventoryField label="Final Deal Amount (admin only)" numeric value={draft.deal_amount} onChange={value => setDraft({ ...draft, deal_amount: value })} theme={theme} />
        {!!formError && <Text accessibilityRole="alert" style={{ color: theme.danger }} fontCategory="content">{formError}</Text>}
      </WorkflowScrollView>}
    </LeadPopupSheet>
  </>;
}
function Info({ label, value, theme }: { label: string; value?: string | null; theme: ThemeColors }) {
  return <View style={{ flexDirection: 'row', gap: 12 }}><Text style={{ color: theme.textMuted, flex: 1 }} fontCategory="label">{label}</Text><Text style={{ color: theme.text, flex: 1, textAlign: 'right' }} fontCategory="content">{value || '—'}</Text></View>;
}
function InventoryBookingDate({ value, onChange, theme, disabled }: { value: string; onChange: (value: string) => void; theme: ThemeColors; disabled: boolean }) {
  const [open, setOpen] = useState(false);
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(value + 'T12:00:00') : new Date();
  const selected = Number.isFinite(parsed.getTime()) ? parsed : new Date();
  return <View style={{ gap: 6 }}>
    <Text style={{ color: theme.textMuted }} fontCategory="label">Booking Date</Text>
    <Pressable accessibilityRole="button" accessibilityLabel="Select Booking Date" disabled={disabled} onPress={() => setOpen(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46, paddingHorizontal: 12, borderWidth: 1, borderRadius: 10, borderColor: theme.surfaceBorder, backgroundColor: theme.surface }}>
      <Ionicons name="calendar-outline" size={20} color={theme.primary} />
      <Text style={{ color: value ? theme.text : theme.textMuted }} fontCategory="input">{value || 'Select booking date'}</Text>
    </Pressable>
    {!!value && <Pressable accessibilityRole="button" accessibilityLabel="Clear Booking Date" disabled={disabled} onPress={() => onChange('')}><Text style={{ color: theme.primary }} fontCategory="label">Clear date</Text></Pressable>}
    {open && <DashboardCalendar visible selectYear title="Booking Date" subtitle="Select booking year, month and day" theme={theme} selectedDate={selected} onClose={() => setOpen(false)} onSelect={date => onChange([date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-'))} />}
  </View>;
}
function InventoryField({ label, value, onChange, theme, numeric }: { label: string; value: string; onChange: (value: string) => void; theme: ThemeColors; numeric?: boolean }) {
  const field = useRef<View>(null), focus = useWorkflowFieldFocus();
  return <View ref={field} collapsable={false} style={{ gap: 6 }}><Text style={{ color: theme.textMuted }} fontCategory="label">{label}</Text><TextInput accessibilityLabel={label} value={value} onChangeText={onChange} onFocus={() => focus(field.current)} keyboardType={numeric ? 'decimal-pad' : 'default'} style={{ borderWidth: 1, borderColor: theme.surfaceBorder, backgroundColor: theme.surface, color: theme.text, minHeight: 46, borderRadius: 10, paddingHorizontal: 12 }} fontCategory="input" /></View>;
}
