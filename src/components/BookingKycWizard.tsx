import { useEffect, useRef, useState } from 'react';
import { Image, Platform, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { Text, TextInput } from '../font/AppTypography';
import { Button, Card, Select } from './NativePage';
import { LeadPopupSheet } from './LeadPopupSheet';
import { WorkflowScrollView, useWorkflowFieldFocus } from './WorkflowScrollView';
import { apiFetch } from '../services/api';
import { uploadBookingKycFile } from '../services/account-files';
import { amountInWords, entryId, KycData, KycSubmission, kycTotal, kycFinal, withKycPricing, newApplicant, kycPaymentTypes, kycPaymentStages, paymentReferenceFields } from '../services/booking-kyc';
import { DashboardCalendar } from './DashboardCalendar';
import { KycFilePreview } from './KycFilePreview';
import { cleanApplicantInput } from '../services/booking-kyc';
import { ThemeColors } from '../theme/colors';
type Props = { leadId?: string; submissionId?: string; inventoryUnitId?: string; paymentOnly?: boolean; theme: ThemeColors; onClose: () => void; onChanged?: () => void };
const appFields = [['name','Customer Name *'],['mobile','Mobile No. * (+91)'],['email','Email'],['alternate_mobile','Alternate Mobile (+91)'],['aadhaar','Aadhaar Number'],['pan','PAN Number'],['dob','Date of Birth'],['nationality','Nationality'],['address','Address'],['remarks','Applicant Remarks']];
const projectFields = [['booking_date','Booking Date'],['tower','Tower / Block'],['floor','Floor'],['unit_type','Unit Type'],['unit_no','Unit Number'],['carpet_area','Carpet Area'],['super_area','Super Area'],['area_unit','Area Unit'],['facing','Facing / Side'],['parking','Parking'],['address','Project Address'],['bsp_amount','BSP Amount'],['incentive_amount','Incentive amount (₹)'],['other_charges','Other Charges'],['discount_percent','Discount (%)'],['final_deal_amount','Final Deal Amount'],['amenities','Amenities']];
const paymentFields = [['amount','Amount'],['receiver','Amount Receiver Name'],['remarks','Remarks']];
export function BookingKycWizard({ leadId, submissionId, inventoryUnitId, paymentOnly = false, theme, onClose, onChanged }: Props) {
  const [sub, setSub] = useState<KycSubmission | null>(null), [data, setRawData] = useState<KycData | null>(null);
  const [projects, setProjects] = useState<{ id: string; name: string; property_type: string; address: string }[]>([]);
  const [step, setStep] = useState(paymentOnly ? 2 : 0), [busy, setBusy] = useState(false), [loading, setLoading] = useState(true);
  const [error, setError] = useState(''), [message, setMessage] = useState(''), [attempt, setAttempt] = useState(0);
  const [note, setNote] = useState(''), [applyMaster, setApplyMaster] = useState(false), [decision, setDecision] = useState('');
  const [preview, setPreview] = useState<{ path: string; name: string; mime: string } | null>(null);
  const [confirmRefill, setConfirmRefill] = useState(false);
  const [aadhaarMode, setAadhaarMode] = useState<Record<string, 'single' | 'sides'>>({});
  const [aadhaarPhotos, setAadhaarPhotos] = useState<Record<string, { front?: string; back?: string }>>({});
  const [aadhaarSide, setAadhaarSide] = useState<Record<string, 'front' | 'back'>>({});
  const setData = (value: KycData | null) => setRawData(value ? withKycPricing(value) : null);
  const task = useRef(false);
  const editable = Boolean(sub?.can_edit) && !busy && !loading;
  const paymentRequest = sub?.kind === 'PAYMENT' || paymentOnly;
  const accept = (value: KycSubmission) => { setSub(value); setData(value.data); if (value.kind === 'PAYMENT') setStep(current => Math.max(2, current)); };
  useEffect(() => {
    let active = true; setLoading(true); setError('');
    Promise.all([submissionId ? apiFetch<KycSubmission>(`/booking-kyc/submissions/${submissionId}`) : apiFetch<KycSubmission>(paymentOnly ? '/booking-kyc/payments' : '/booking-kyc/submissions', { method: 'POST', body: JSON.stringify({ lead_id: leadId, inventory_unit_id: inventoryUnitId }) }), apiFetch<{ projects: typeof projects }>('/booking-kyc/options')])
      .then(async ([initial, options]) => {
        const value = initial.status === 'Draft' && initial.can_edit && initial.kind !== 'PAYMENT' ? await apiFetch<KycSubmission>(`/booking-kyc/submissions/${initial.id}/prefill-project`, { method: 'POST', body: JSON.stringify({ revision: initial.revision }) }) : initial;
        if (active) { accept(value); setProjects(options.projects); if (inventoryUnitId && value.data.project.inventory_unit_id !== inventoryUnitId) setMessage('An existing active form was resumed. Review its unit selection in the Project step before submitting.'); } })
      .catch(e => { if (active) setError(e.message || 'Booking & KYC could not be loaded'); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [leadId, submissionId, inventoryUnitId, paymentOnly, attempt]);
  async function persist(completeStep?: number) {
    if (!sub || !data) throw new Error('Form is not ready');
    if (!sub.can_edit) return sub;
    const value = await apiFetch<KycSubmission>(`/booking-kyc/submissions/${sub.id}`, { method: 'PATCH', body: JSON.stringify({ revision: sub.revision, data, complete_step: completeStep }) }); accept(value); return value;
  }
  async function run(action: () => Promise<void>) {
    if (task.current) return; task.current = true; setBusy(true); setError(''); setMessage('');
    try { await action(); } catch (e) { setError(e instanceof Error ? e.message : 'Action failed. Reload the form before trying again if it changed in another session.'); }
    finally { task.current = false; setBusy(false); }
  }
  const unlockedStep = (() => {
    if (!sub || !data) return 0;
    if (['Submitted', 'Approved', 'Rejected'].includes(sub.status)) return 3;
    let unlocked = sub.completed_steps || 0;
    if (JSON.stringify(data.applicants) !== JSON.stringify(sub.data.applicants)) unlocked = 0;
    else if (JSON.stringify([data.project, data.charges]) !== JSON.stringify([sub.data.project, sub.data.charges])) unlocked = Math.min(unlocked, 1);
    else if (JSON.stringify([data.payments, data.dues]) !== JSON.stringify([sub.data.payments, sub.data.dues])) unlocked = Math.min(unlocked, 2);
    return unlocked;
  })();
  const next = () => run(async () => {
    if (sub?.can_edit) await persist(step);
    setStep(value => Math.min(3, value + 1));
    setMessage('Step saved. You can continue to the next section.');
    onChanged?.();
  });
  const save = () => run(async () => { await persist(); setMessage('Draft saved. Original CRM records have not changed.'); onChanged?.(); });
  const submit = () => run(async () => { const saved = await persist(); const value = await apiFetch<KycSubmission>(`/booking-kyc/submissions/${saved.id}/submit`, { method: 'POST', body: JSON.stringify({ revision: saved.revision }) }); accept(value); setMessage(paymentRequest ? 'Payment submitted to Accounts/Admin. Totals and inventory will change only after approval.' : 'Submitted to Accounts/Admin. The selected inventory unit is on hold.'); onChanged?.(); });
  async function review() {
    await run(async () => { const saved = await persist(); const value = await apiFetch<KycSubmission>(`/booking-kyc/submissions/${saved.id}/review`, { method: 'POST', body: JSON.stringify({ revision: saved.revision, decision, note, apply_inventory_changes: applyMaster }) }); accept(value); setDecision(''); setMessage(value.status === 'Approved' ? paymentRequest ? 'Payment approved. Received total and inventory status updated.' : 'Approved. Customer, booking, payments and inventory are updated.' : value.status); onChanged?.(); });
  }
  const upload = (applicant: string, kind: string, document = '') => run(async () => {
    const saved = await persist();
    const value = await uploadBookingKycFile<KycSubmission>(saved.id, { revision: String(saved.revision), applicant_id: applicant, kind, document_key: document });
    if (value) { accept(value); setMessage('Document saved securely.'); }
  });
  const capture = async (applicant: string, kind: 'PHOTO' | 'PAN') => {
    if (task.current) return;
    task.current = true; setBusy(true); setError(''); setMessage('');
    try {
      if (Platform.OS !== 'web') {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) throw new Error('Camera permission is required to take a photo.');
      }
      const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 });
      if (result.canceled || !result.assets[0]) return;
      const saved = await persist();
      const value = await uploadBookingKycFile<KycSubmission>(saved.id, { revision: String(saved.revision), applicant_id: applicant, kind, document_key: '' }, result.assets[0]);
      if (value) { accept(value); setMessage('Document saved securely.'); }
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to capture or upload the document.'); }
    finally { task.current = false; setBusy(false); }
  };
  const projectChange = (key: string, value: string) => data && setData({ ...data, project: { ...data.project, [key]: value } });
  const dueChange = (index: number, key: string, value: string) => data && setData({ ...data, dues: data.dues.map((d, i) => i === index ? { ...d, [key]: value } : d) });
  const paymentChange = (index: number, key: string, value: string) => data && setData({ ...data, payments: data.payments.map((p, i) => i === index ? { ...p, [key]: value } : p) });
  const applicantChange = (index: number, key: string, value: string) => data && setData({ ...data, applicants: data.applicants.map((a, i) => i === index ? { ...a, [key]: cleanApplicantInput(key, value) } : a) });
  const numeric = (key: string) => ['carpet_area','super_area','bsp_amount','incentive_amount','other_charges','discount_percent','final_deal_amount','amount'].includes(key);
  const chooseAadhaarPhoto = (applicantId: string, side: 'front' | 'back', source: 'camera' | 'gallery') => run(async () => {
      if (source === 'camera' && Platform.OS !== 'web') {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) throw new Error('Camera permission is required to take a photo.');
      }
      const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.8 };
      const result = await (source === 'camera' ? ImagePicker.launchCameraAsync(options) : ImagePicker.launchImageLibraryAsync(options));
      if (result.canceled || !result.assets[0]) return;
      const image = result.assets[0];
      if (image.fileSize && image.fileSize > 10 * 1024 * 1024) throw new Error('Choose an image no larger than 10 MB.');
      const saved = await persist();
      const value = await uploadBookingKycFile<KycSubmission>(saved.id, { revision: String(saved.revision), applicant_id: applicantId, kind: 'AADHAAR', document_key: side }, image);
      if (value) { accept(value); setAadhaarPhotos(current => ({ ...current, [applicantId]: { ...current[applicantId], [side]: image.uri } })); setMessage('Aadhaar photo saved securely.'); }
  });
  const fileSlot = (applicantId: string, kind: string, label: string, document = '', captureKind?: 'PHOTO' | 'PAN') => {
    const file = sub?.files.find(f => f.applicant_id === applicantId && f.kind === kind && f.document_key === document);
    const legacyAadhaarImage = kind === 'AADHAAR' && !document && file && file.mime !== 'application/pdf';
    return <View key={kind + document} style={{ gap: 6, paddingVertical: 6 }}>
      <Text style={{ color: legacyAadhaarImage ? theme.warning : theme.text }} fontCategory="label">{label}{legacyAadhaarImage ? ' — Existing image: upload PDF or both photos' : file ? ' ✓' : ' — Not uploaded'}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{editable && <Button label={file ? 'Replace' : 'Upload'} theme={theme} onPress={() => void upload(applicantId, kind, document)} />}{editable && captureKind && <Button label="Capture" variant="secondary" theme={theme} onPress={() => void capture(applicantId, captureKind)} />}{file && <Button label="Preview" disabled={busy || loading} theme={theme} onPress={() => setPreview({ path: `/booking-kyc/submissions/${sub!.id}/files/${file.id}`, name: file.name, mime: file.mime })} />}</View>
    </View>;
  };
  const aadhaarUpload = (applicantId: string) => {
    const mode = aadhaarMode[applicantId] || (sub?.files.some(file => file.applicant_id === applicantId && file.kind === 'AADHAAR' && ['front', 'back'].includes(file.document_key)) ? 'sides' : 'single');
    return <View style={{ gap: 10, paddingVertical: 8 }}>
      <Text style={{ color: theme.text, fontWeight: '700' }}>Aadhaar Document *</Text>
      <View accessibilityRole="tablist" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {([['single', 'PDF'], ['sides', 'Front & Back Photo']] as const).map(([value, label]) => <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: mode === value }} onPress={() => setAadhaarMode(current => ({ ...current, [applicantId]: value }))} style={{ paddingHorizontal: 12, paddingVertical: 9, borderRadius: 20, backgroundColor: mode === value ? theme.primary : theme.surfaceRaised, borderWidth: 1, borderColor: mode === value ? theme.primary : theme.surfaceBorder }}><Text style={{ color: mode === value ? '#fff' : theme.text, fontWeight: '600', fontSize: 12 }}>{label}</Text></Pressable>)}
      </View>
      {mode === 'single' ? <View style={{ borderWidth: 1, borderColor: theme.surfaceBorder, borderRadius: 12, padding: 14, gap: 6, alignItems: 'center' }}>
        <Ionicons name="document-text-outline" size={26} color={theme.primary} />
        {fileSlot(applicantId, 'AADHAAR', 'Aadhaar Document *')}
      </View> : <>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {([['front', 'Front Side'], ['back', 'Back Side']] as const).map(([side, label]) => { const savedFile = sub?.files.find(file => file.applicant_id === applicantId && file.kind === 'AADHAAR' && file.document_key === side); return <Pressable key={side} accessibilityRole="button" accessibilityLabel={`Select Aadhaar ${label}`} accessibilityState={{ selected: aadhaarSide[applicantId] === side }} onPress={() => setAadhaarSide(current => ({ ...current, [applicantId]: side }))} style={{ flexGrow: 1, flexBasis: 135, borderWidth: 1, borderColor: aadhaarSide[applicantId] === side ? theme.primary : theme.surfaceBorder, borderRadius: 12, padding: 10, gap: 8, alignItems: 'center', backgroundColor: theme.surface }}>
            {aadhaarPhotos[applicantId]?.[side] ? <Image source={{ uri: aadhaarPhotos[applicantId][side] }} resizeMode="contain" style={{ width: '100%', height: 105 }} /> : <View style={{ width: '100%', minHeight: 105, borderWidth: 1, borderStyle: 'dashed', borderColor: theme.textMuted, borderRadius: 8, backgroundColor: theme.surfaceRaised, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              {side === 'front' && <Ionicons name="person-circle" size={38} color={theme.textMuted} />}
              <View style={{ flex: 1, gap: 7 }}>{[1, 2, 3].map(line => <View key={line} style={{ height: 6, borderRadius: 4, backgroundColor: theme.surfaceBorder, width: line === 3 ? '65%' : '90%' }} />)}</View>
              {side === 'back' && <Ionicons name="qr-code" size={28} color={theme.textMuted} />}
            </View>}
            <Text style={{ color: theme.text, fontWeight: '600' }}>{label} *</Text>
            {savedFile && <Text style={{ color: theme.success, fontSize: 11 }}>Uploaded</Text>}
            {savedFile && <Button label="Preview" disabled={busy || loading} theme={theme} onPress={() => setPreview({ path: `/booking-kyc/submissions/${sub!.id}/files/${savedFile.id}`, name: savedFile.name, mime: savedFile.mime })} />}
          </Pressable>; })}
        </View>
        {editable && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Button label="Upload" theme={theme} disabled={!aadhaarSide[applicantId]} onPress={() => { const side = aadhaarSide[applicantId]; if (side) void chooseAadhaarPhoto(applicantId, side, 'gallery'); }} />
          <Button label="Capture" theme={theme} variant="secondary" disabled={!aadhaarSide[applicantId]} onPress={() => { const side = aadhaarSide[applicantId]; if (side) void chooseAadhaarPhoto(applicantId, side, 'camera'); }} />
        </View>}
      </>}
    </View>;
  };
  return <><LeadPopupSheet visible title={paymentRequest ? "Add Payment" : "Booking & KYC"} theme={theme} busy={busy} onClose={onClose} footer={<View style={{ gap: 8 }}>
    {!!error && <><Text accessibilityRole="alert" style={{ color: theme.danger }}>{error}</Text>{sub && <Button label="Reload Saved Form" theme={theme} disabled={busy || loading} onPress={() => setAttempt(value => value + 1)} />}</>}
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between' }}>
      {step > (paymentRequest ? 2 : 0) && <Button label="Previous" theme={theme} disabled={busy || loading} onPress={() => setStep(value => value - 1)} />}
      {sub?.can_edit && <Button label={busy ? 'Working...' : 'Save Draft'} theme={theme} disabled={busy || loading} onPress={() => void save()} />}
      {sub && step < 3 && <Button label={sub.can_edit ? "Save & Next" : "Next"} theme={theme} disabled={busy || loading} onPress={() => void next()} />}
      {sub?.can_submit && step === 3 && <Button label="Submit for Approval" disabled={busy || loading} theme={theme} onPress={() => void submit()} />}
    </View>
  </View>}>
    <WorkflowScrollView contentContainerStyle={{ padding: 16, gap: 14 }} keyboardShouldPersistTaps="handled">
      {loading && <Text style={{ color: theme.textMuted }}>Loading form...</Text>}
      {!loading && !sub && <Button label="Try Again" theme={theme} onPress={() => setAttempt(value => value + 1)} />}
      {!!message && <Text style={{ color: theme.success }}>{message}</Text>}
      {sub && data && <>
        <Text style={{ color: theme.primary, fontWeight: '700' }}>{sub.status} · Revision {sub.revision}</Text>
        {!!sub.review_note && <Text style={{ color: theme.warning }}>Accounts/Admin: {sub.review_note}</Text>}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>{!paymentRequest && ['1. KYC','2. Project','3. Payment','4. Review'].map((label, i) => <Pressable key={label} accessibilityState={{ disabled: busy || loading || i > unlockedStep }} disabled={busy || loading || i > unlockedStep} onPress={() => setStep(i)} style={{ opacity: i > unlockedStep ? 0.4 : 1, padding: 8, borderWidth: 1, borderRadius: 8, borderColor: step === i ? theme.primary : theme.surfaceBorder }}><Text style={{ color: step === i ? theme.primary : theme.textMuted, fontSize: 12 }}>{label}</Text></Pressable>)}</View>
        {paymentRequest && <><Text style={{ color: theme.textMuted }}>Approved customer, KYC, project and existing payments are locked. Only new payment details can be submitted.</Text><Text style={{ color: theme.text }}>{data.applicants[0]?.name} - Unit {data.project.unit_no}</Text>{sub.payment_summary && <Text style={{ color: theme.primary }}>Final Deal: INR {sub.payment_summary.total} | Approved Received: INR {sub.payment_summary.received} | Outstanding: INR {sub.payment_summary.outstanding}</Text>}</>}
        {!paymentRequest && sub.can_edit && step < 3 && <Text style={{ color: theme.textMuted }}>Complete required fields and uploads, then tap Save & Next to unlock the next section. Save Draft keeps incomplete work.</Text>}
        {!sub.can_edit && <Text style={{ color: theme.textMuted }}>This form is locked. Approved/Rejected records cannot be edited. Submitted records must be returned for correction by Accounts/Admin.</Text>}
        {step === 0 && <>
          {data.applicants.map((a, index) => <Card key={a.id} theme={theme}>
            <Text style={{ color: theme.text, fontWeight: '700', fontSize: 18 }}>{index ? `Co-applicant ${index}` : 'Primary Applicant'}</Text>
            {appFields.map(([key, label]) => key === 'dob' ? <KycDateField key={key} label={label} value={a.dob} editable={editable} theme={theme} onChange={value => applicantChange(index, key, value)} /> : <KycField key={key} label={index ? label.replace(' *', '') : label} value={String(a[key as keyof typeof a] || '')} editable={editable} theme={theme} onChange={value => applicantChange(index, key, value)} multiline={['address','remarks'].includes(key)} />)}
            {fileSlot(a.id, 'PHOTO', 'Applicant Photo (image only)', '', 'PHOTO')}{aadhaarUpload(a.id)}{fileSlot(a.id, 'PAN', 'PAN Document (front)', '', 'PAN')}
            {a.documents.map((doc, d) => <Card key={doc.id} theme={theme}>
              {['type','number'].map(key => <KycField key={key} label={'Additional Document ' + key} value={doc[key as 'type' | 'number']} editable={editable} theme={theme} onChange={value => setData({ ...data, applicants: data.applicants.map((item, i) => i === index ? { ...item, documents: item.documents.map((document, n) => n === d ? { ...document, [key]: value } : document) } : item) })} />)}
              {fileSlot(a.id, 'EXTRA', doc.type || 'Additional Document', doc.id)}
              {editable && <Button label="Remove Document" theme={theme} onPress={() => setData({ ...data, applicants: data.applicants.map((item, i) => i === index ? { ...item, documents: item.documents.filter(document => document.id !== doc.id) } : item) })} />}
            </Card>)}
            {editable && <Button label="Add Document +" theme={theme} onPress={() => setData({ ...data, applicants: data.applicants.map((item, i) => i === index ? { ...item, documents: [...item.documents, { id: entryId(), type: '', number: '' }] } : item) })} />}
            {editable && index > 0 && <Button label="Remove Co-applicant" theme={theme} onPress={() => setData({ ...data, applicants: data.applicants.filter(item => item.id !== a.id) })} />}
          </Card>)}
          {editable && data.applicants.length < 8 && <Button label="Co-applicant +" theme={theme} onPress={() => setData({ ...data, applicants: [...data.applicants, newApplicant()] })} />}
        </>}
        {step === 1 && <>
          {editable && sub.status === 'Draft' && <>
            <Button label="Re-fill Project from Success / Inventory" theme={theme} onPress={() => setConfirmRefill(true)} />
            {confirmRefill && <><Text style={{ color: theme.warning }}>Replace Project fields with the saved Success/booking and matching inventory details? Your customer/KYC and payment details will remain.</Text><Button label="Confirm Re-fill" theme={theme} onPress={() => void run(async () => { const saved = await persist(); accept(await apiFetch<KycSubmission>(`/booking-kyc/submissions/${saved.id}/prefill-project`, { method: 'POST', body: JSON.stringify({ revision: saved.revision, replace: true }) })); setConfirmRefill(false); setMessage('Project re-filled from saved Success/booking and matching inventory. Please verify the details.'); onChanged?.(); })} /><Button label="Cancel Re-fill" theme={theme} onPress={() => setConfirmRefill(false)} /></>}
          </>}
          {editable ? <Select label="Project" value={data.project.project_id} options={[{ value: '', label: 'Select Project' }, ...projects.map(p => ({ value: p.id, label: p.name }))]} theme={theme} onChange={value => { const p = projects.find(item => item.id === value); setData({ ...data, project: { ...data.project, project_id: value, inventory_unit_id: '', address: p?.address || '', property_type: p?.property_type || data.project.property_type } }); }} /> : <Text style={{ color: theme.text }}>Project: {projects.find(p => p.id === data.project.project_id)?.name || '—'}</Text>}
          {editable && data.project.project_id && <KycUnitPicker projectId={data.project.project_id} theme={theme} onSelect={unit => { const sameUnit = data.project.project_id === unit.project_id && data.project.unit_no?.trim().toUpperCase() === unit.unit_no?.trim().toUpperCase(); setData({ ...data, charges: Number(unit.other_charges) > 0 ? [{ id: entryId(), name: 'Other Charges', amount: unit.other_charges }] : [], project: { ...data.project, ...unit, ...(sameUnit && data.project.booking_value ? { booking_value: data.project.booking_value, deal_source: 'booking' } : {}) } }); }} />}
          <Text style={{ color: theme.textMuted }}>Inventory unit: {data.project.inventory_unit_id ? 'Linked — details below can be verified and corrected' : 'Manual unit — select from inventory to pre-fill available details'}</Text>
          {editable ? <Select label="Property Type" value={data.project.property_type} options={[{ value: '', label: 'Select Property Type' }, ...['Flat','Villa','Plot','Commercial'].map(value => ({ value, label: value }))]} theme={theme} onChange={value => projectChange('property_type', value)} /> : <KycField label="Property Type" value={data.project.property_type} theme={theme} editable={false} onChange={() => {}} />}
          {projectFields.filter(([key]) => !['parking','other_charges','discount_percent','final_deal_amount'].includes(key)).map(([key, label]) => key === 'booking_date' ? <KycDateField key={key} label={label} birthDate={false} allowFuture value={data.project[key] || ''} editable={editable} theme={theme} onChange={value => projectChange(key, value)} /> : <KycField key={key} label={label} value={data.project[key] || ''} editable={editable} numeric={numeric(key)} multiline={['address','amenities'].includes(key)} theme={theme} onChange={value => projectChange(key, value)} />)}
          {editable ? <Select label="Parking" value={data.project.parking} options={[{ value: '', label: 'Select Parking' }, ...['Bike','Car','No'].map(value => ({ value, label: value }))]} theme={theme} onChange={value => projectChange('parking', value)} /> : <KycField label="Parking" value={data.project.parking} editable={false} theme={theme} onChange={() => {}} />}
          <Card theme={theme}>
            <Text style={{ color: theme.text, fontWeight: '700' }}>Other Charges</Text>
            {(data.charges || []).map((charge, index) => <View key={charge.id} style={{ gap: 6 }}>
              <KycField label="Charge Name" value={charge.name} editable={editable} theme={theme} onChange={value => setData({ ...data, charges: data.charges!.map((item, i) => i === index ? { ...item, name: value } : item) })} />
              <KycField label="Charge Amount" value={charge.amount} editable={editable} numeric theme={theme} onChange={value => setData({ ...data, charges: data.charges!.map((item, i) => i === index ? { ...item, amount: value } : item) })} />
              {editable && <Button label="Remove Charge" theme={theme} onPress={() => setData({ ...data, charges: data.charges!.filter((_, i) => i !== index) })} />}
            </View>)}
            {editable && (data.charges || []).length < 30 && <Button label="Add Charge +" theme={theme} onPress={() => setData({ ...data, charges: [...(data.charges || []), { id: entryId(), name: '', amount: '' }] })} />}
            <Text style={{ color: theme.text }}>Other Charges Total: INR {data.project.other_charges || '0'}</Text>
          </Card>
          <Card theme={theme}>
            <Text style={{ color: theme.primary, fontWeight: '700' }}>Total Price: INR {kycTotal(data.project)} (BSP + Other Charges)</Text>
            {editable ? <Select label="Discount Type" value={data.project.discount_type || 'percent'} options={[{ value: 'amount', label: 'Amount (INR)' }, { value: 'percent', label: 'Percentage (%)' }]} theme={theme} onChange={value => projectChange('discount_type', value)} /> : <Text style={{ color: theme.text }}>Discount Type: {data.project.discount_type === 'amount' ? 'Amount (INR)' : 'Percentage (%)'}</Text>}
            <KycField label={data.project.discount_type === 'amount' ? 'Discount Amount (INR)' : 'Discount (%)'} value={(data.project.discount_type === 'amount' ? data.project.discount_amount : data.project.discount_percent) || '0'} editable={editable} numeric theme={theme} onChange={value => projectChange(data.project.discount_type === 'amount' ? 'discount_amount' : 'discount_percent', value)} />
            <Text style={{ color: theme.text }}>After Discount: INR {kycFinal(data.project)} (Total Price - Discount)</Text>
            {!!data.project.booking_value && <Text style={{ color: theme.text }}>Saved Booking Value: INR {data.project.booking_value}</Text>}
            {editable ? <Select label="Final Deal Amount From" value={data.project.deal_source || 'manual'} options={[{ value: 'calculated', label: 'Total Price - Discount' }, ...(data.project.booking_value ? [{ value: 'booking', label: 'Saved Booking Value' }] : []), { value: 'manual', label: 'Enter Final Deal Amount' }]} theme={theme} onChange={value => projectChange('deal_source', value)} /> : <Text style={{ color: theme.textMuted }}>Final Deal From: {data.project.deal_source || 'manual'}</Text>}
            <KycField label="Final Deal Amount" value={data.project.final_deal_amount || ''} editable={editable && (!data.project.deal_source || data.project.deal_source === 'manual')} numeric theme={theme} onChange={value => projectChange('final_deal_amount', value)} />
          </Card>
        </>}
        {step === 2 && <>
          {data.payments.map((payment, index) => <Card key={payment.id || String(index)} theme={theme}>
            <Text style={{ color: theme.text, fontWeight: '700' }}>Payment {index + 1}</Text>
            <KycDateField label="Payment Date" birthDate={false} value={payment.date || ''} editable={editable} theme={theme} onChange={value => paymentChange(index, 'date', value)} />
            {editable ? <Select label="Payment Type" value={payment.type || ''} options={[{ value: '', label: 'Select Payment Type' }, ...kycPaymentTypes, ...(payment.type && !kycPaymentTypes.some(type => type.value === payment.type) ? [{ value: payment.type, label: payment.type.replace(/_/g, ' ') }] : [])]} theme={theme} onChange={value => paymentChange(index, 'type', value)} /> : <KycField label="Payment Type" value={kycPaymentTypes.find(type => type.value === payment.type)?.label || payment.type || ''} editable={false} theme={theme} onChange={() => {}} />}
            {payment.type === 'OTHER' && <KycField label="Other Payment Type" value={payment.type_other || ''} editable={editable} theme={theme} onChange={value => paymentChange(index, 'type_other', value)} />}
            {editable ? <Select label="Payment Mode" value={payment.mode} options={[{ value: '', label: 'Select Payment Mode' }, ...['UPI','Bank Transfer','Cheque','Cash','Card','Other'].map(value => ({ value, label: value }))]} theme={theme} onChange={value => { if (value !== payment.mode) setData({ ...data, payments: data.payments.map((p, i) => i === index ? { ...p, mode: value, reference: '', bank: '' } : p) }); }} /> : <KycField label="Payment Mode" value={payment.mode} editable={false} theme={theme} onChange={() => {}} />}
            {paymentReferenceFields(payment.mode).map(field => <KycField key={field.key} label={field.label.replace(' *', '')} value={payment[field.key] || ''} editable={editable} theme={theme} onChange={value => paymentChange(index, field.key, value)} />)}
            {paymentFields.map(([key, label]) => <KycField key={key} label={key === 'amount' && paymentRequest ? 'Amount *' : label} value={payment[key] || ''} editable={editable} numeric={key === 'amount'} theme={theme} onChange={value => paymentChange(index, key, value)} />)}
            {fileSlot('', 'PAYMENT_PROOF', 'Payment Proof (optional: screenshot / PDF)', payment.id)}
            <Text style={{ color: theme.textMuted }}>Amount in Words: {amountInWords(payment.amount || '') || '—'}</Text>
            {editable && <Button label="Remove Payment" theme={theme} onPress={() => setData({ ...data, payments: data.payments.filter((_, i) => i !== index) })} />}
          </Card>)}
          {editable && <Button label="Add Payment +" theme={theme} onPress={() => setData({ ...data, payments: [...data.payments, { id: entryId(), date: paymentRequest ? new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10) : data.project.booking_date || '', type: paymentRequest ? 'INSTALLMENT' : 'TOKEN_MONEY', mode: 'UPI', reference: '', bank: '', amount: '', receiver: '', remarks: '' }] })} />}
          {!paymentRequest && <><Text style={{ color: theme.text, fontWeight: '700' }}>Next Due Details</Text>
          {data.dues.map((due, index) => <Card key={due.id || String(index)} theme={theme}>
            <KycField label="Next Due Amount" value={due.amount || ''} numeric editable={editable} theme={theme} onChange={value => dueChange(index, 'amount', value)} />
            <KycDateField label="Next Due Date" birthDate={false} allowFuture value={due.date || ''} editable={editable} theme={theme} onChange={value => dueChange(index, 'date', value)} />
            {editable ? <Select label="Payment Stage" value={due.stage || ''} options={[{ value: '', label: 'Select Payment Stage' }, ...kycPaymentStages, ...(due.stage && !kycPaymentStages.some(stage => stage.value === due.stage) ? [{ value: due.stage, label: due.stage.replace(/_/g, ' ') }] : [])]} theme={theme} onChange={value => dueChange(index, 'stage', value)} /> : <KycField label="Payment Stage" value={kycPaymentStages.find(stage => stage.value === due.stage)?.label || due.stage || ''} editable={false} theme={theme} onChange={() => {}} />}
            <KycField label="Remarks" value={due.remarks || ''} multiline editable={editable} theme={theme} onChange={value => dueChange(index, 'remarks', value)} />
            {editable && <Button label="Remove Due" theme={theme} onPress={() => setData({ ...data, dues: data.dues.filter((_, i) => i !== index) })} />}
          </Card>)} 
          {editable && <Button label="Add Next Due +" theme={theme} onPress={() => setData({ ...data, dues: [...data.dues, { id: entryId(), date: '', amount: '', stage: '', remarks: '' }] })} />}</>}
        </>}
        {step === 3 && <>
          <Card theme={theme}><Text style={{ color: theme.text, fontWeight: '700' }}>Review Before Submission / Approval</Text><Text style={{ color: theme.text }}>Customer: {data.applicants[0]?.name} · {data.applicants[0]?.mobile}</Text><Text style={{ color: theme.text }}>Project: {projects.find(p => p.id === data.project.project_id)?.name} · Unit {data.project.unit_no}</Text><Text style={{ color: theme.text }}>Final Deal: ₹{(paymentRequest ? sub.payment_summary?.total : data.project.final_deal_amount) || '—'}</Text><Text style={{ color: theme.textMuted }}>{data.applicants.length} applicant(s), {sub.files.length} active file(s), {data.payments.length} payment(s), {data.dues.length} due stage(s)</Text><Text style={{ color: theme.textMuted }}>{paymentRequest ? "Only the new payments will be added after approval. Existing approved details stay locked." : "Submitting reserves the selected unit. CRM customer/payment records change only after approval."}</Text></Card>
          {sub.can_review && sub.status === 'Submitted' && <Card theme={theme}>
            <Text style={{ color: theme.text, fontWeight: '700' }}>Accounts / Admin Review</Text>
            <Text style={{ color: theme.textMuted }}>Original customer: {String(sub.current_lead?.name || '—')} · {String(sub.current_lead?.phone || '—')}</Text>
            {!paymentRequest && sub.inventory_snapshot && <><Text style={{ color: theme.textMuted }}>Current inventory: {sub.inventory_snapshot.unit_no}, {sub.inventory_snapshot.unit_type}; BSP ₹{sub.inventory_snapshot.bsp_amount}, charges ₹{sub.inventory_snapshot.other_charges}</Text>{projectFields.filter(([key]) => !['booking_date','final_deal_amount','discount_percent'].includes(key) && sub.inventory_snapshot![key] !== undefined && String(data.project[key] || '') !== String(sub.inventory_snapshot![key] || '')).map(([key, label]) => <Text key={key} style={{ color: theme.warning }}>{label.replace(' *', '')}: {sub.inventory_snapshot![key] || '(blank)'} to {data.project[key] || '(blank)'}</Text>)}<Pressable disabled={busy || loading} accessibilityRole="checkbox" accessibilityState={{ checked: applyMaster }} onPress={() => setApplyMaster(value => !value)}><Text style={{ color: theme.primary }}>{applyMaster ? '☑' : '☐'} Explicitly approve proposed inventory master changes</Text></Pressable></>}
            <KycField label="Review note (required for corrections/rejection)" value={note} editable={!busy} multiline onChange={setNote} theme={theme} />
            <View style={{ gap: 8 }}>{['Approved','Correction Required','Rejected'].map(value => <Button key={value} label={value === 'Approved' ? 'Approve' : value === 'Rejected' ? 'Reject' : 'Request Correction'} theme={theme} disabled={busy || loading} onPress={() => setDecision(value)} />)}</View>
            {!!decision && <><Text style={{ color: theme.warning }}>Confirm decision: {decision}. {paymentRequest ? decision === 'Approved' ? 'This will add approved payments and recalculate the inventory status.' : 'Existing approved payments and inventory status will remain unchanged.' : decision === 'Approved' ? 'This will update the original customer, booking and payment records.' : decision === 'Rejected' ? 'The unit will be released.' : 'The inventory hold will remain while the employee corrects the form.'}</Text><Button label="Confirm Decision" theme={theme} disabled={busy || loading} onPress={() => void review()} /><Button label="Cancel Decision" theme={theme} disabled={busy || loading} onPress={() => setDecision('')} /></>}
          </Card>}
          <KycField label="Overall Remarks" value={data.remarks} editable={editable} multiline theme={theme} onChange={value => setData({ ...data, remarks: value })} />
          <Text style={{ color: theme.text, fontWeight: '700' }}>Activity History</Text>
          {sub.events.map(event => <Text key={event.id} style={{ color: theme.textMuted }}>{new Date(event.created_at).toLocaleString('en-IN')} · {event.action}{event.actor_name ? ' - ' + event.actor_name : ''} · v{event.revision}{event.note ? ' · ' + event.note : ''}</Text>)}
        </>}
      </>}
    </WorkflowScrollView>
  </LeadPopupSheet>{preview && <KycFilePreview {...preview} theme={theme} onClose={() => setPreview(null)} />}</>;
}
export function KycField({ label, value, onChange, editable, theme, numeric, multiline }: { label: string; value: string; onChange: (value: string) => void; editable: boolean; theme: ThemeColors; numeric?: boolean; multiline?: boolean }) {
  const view = useRef<View>(null), focus = useWorkflowFieldFocus();
  return <View ref={view} collapsable={false} style={{ gap: 5 }}><Text style={{ color: theme.textMuted }} fontCategory="label">{label}</Text>{editable ? <TextInput accessibilityLabel={label} value={value} onChangeText={onChange} onFocus={() => focus(view.current)} keyboardType={label.startsWith('Aadhaar Number') || label.startsWith('Mobile No.') || label.startsWith('Alternate Mobile') ? 'phone-pad' : numeric ? 'decimal-pad' : label.includes('Email') ? 'email-address' : 'default'} autoCapitalize={label.startsWith("PAN Number") ? "characters" : "none"} multiline={multiline} maxLength={label.startsWith("PAN Number") ? 10 : undefined} style={{ minHeight: multiline ? 76 : 44, borderWidth: 1, borderRadius: 10, borderColor: theme.surfaceBorder, backgroundColor: theme.surface, color: theme.text, padding: 11, textAlignVertical: multiline ? 'top' : 'center' }} /> : <Text style={{ color: theme.text }}>{value || '—'}</Text>}</View>;
}
function KycUnitPicker({ projectId, theme, onSelect }: { projectId: string; theme: ThemeColors; onSelect: (unit: Record<string, string>) => void }) {
  const [search, setSearch] = useState(''), [keyword, setKeyword] = useState(''), [page, setPage] = useState(1), [pages, setPages] = useState(1);
  const [units, setUnits] = useState<Record<string, string>[]>([]), [error, setError] = useState(''), [loading, setLoading] = useState(false);
  useEffect(() => { const timer = setTimeout(() => { setKeyword(search.trim()); setPage(1); }, 300); return () => clearTimeout(timer); }, [search]);
  useEffect(() => { setPage(1); setSearch(''); setKeyword(''); }, [projectId]);
  useEffect(() => {
    let active = true; setLoading(true); setError('');
    apiFetch<{ rows: Record<string, string>[]; totalPages: number }>(`/booking-kyc/units?${new URLSearchParams({ project_id: projectId, page: String(page), keyword })}`).then(data => { if (active) { setUnits(data.rows); setPages(data.totalPages); } }).catch(e => { if (active) { setError(e.message); setUnits([]); } }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [projectId, page, keyword]);
  return <Card theme={theme}><Text style={{ color: theme.text }}>Pre-fill from Available Inventory</Text><TextInput value={search} onChangeText={setSearch} placeholder="Search unit / tower" placeholderTextColor={theme.textMuted} style={{ minHeight: 44, color: theme.text }} />{loading ? <Text style={{ color: theme.textMuted }}>Loading units...</Text> : units.map(unit => <Button key={unit.inventory_unit_id} label={`${unit.unit_no} · ${unit.tower || unit.unit_type}`} theme={theme} onPress={() => onSelect(unit)} />)}{!loading && !units.length && !error && <Text style={{ color: theme.textMuted }}>No available units. You can enter a manual unit below.</Text>}{!!error && <Text style={{ color: theme.danger }}>{error}</Text>}<View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><Button label="Previous" theme={theme} disabled={loading || page <= 1} onPress={() => setPage(value => value - 1)} /><Text style={{ color: theme.textMuted }}>{page}/{pages}</Text><Button label="Next" theme={theme} disabled={loading || page >= pages} onPress={() => setPage(value => value + 1)} /></View></Card>;
}

function KycDateField({ value, onChange, editable, theme, label = 'Date of Birth *', birthDate = true, allowFuture = false }: { allowFuture?: boolean; label?: string; birthDate?: boolean; value: string; onChange: (value: string) => void; editable: boolean; theme: ThemeColors }) {
  const [open, setOpen] = useState(false);
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(value + 'T12:00:00') : birthDate ? new Date(new Date().getFullYear() - 25, 0, 1) : new Date();
  const selected = Number.isFinite(parsed.getTime()) ? parsed : new Date(2000, 0, 1);
  return <View style={{ gap: 5 }}><Text style={{ color: theme.textMuted }}>{label}</Text>{editable ? <Pressable accessibilityRole="button" accessibilityLabel={"Select " + label.replace(" *", "")} onPress={() => setOpen(true)} style={{ padding: 12, borderWidth: 1, borderRadius: 10, borderColor: theme.surfaceBorder, backgroundColor: theme.surface }}><Text style={{ color: value ? theme.text : theme.textMuted }}>{value || 'Select ' + label.replace(' *', '')}</Text></Pressable> : <Text style={{ color: theme.text }}>{value || '-'}</Text>}{open && <DashboardCalendar visible selectedDate={selected} maxDate={allowFuture ? undefined : new Date()} selectYear title={label.replace(" *", "")} subtitle={birthDate ? "Select birth year, month and day" : "Select a date"} theme={theme} onClose={() => setOpen(false)} onSelect={date => onChange([date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-'))} />}</View>;
}
