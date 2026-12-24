export type KycApplicant = { id: string; name: string; mobile: string; email: string; alternate_mobile: string; aadhaar: string; pan: string; dob: string; nationality: string; address: string; remarks: string; documents: { id: string; type: string; number: string }[] };
export type KycData = { applicants: KycApplicant[]; project: Record<string, string>; charges?: { id: string; name: string; amount: string }[]; payments: Record<string, string>[]; dues: Record<string, string>[]; remarks: string };
export type KycLeadStatus = { lead_id: string; status: string; submission_id: string; can_add_payment: boolean };
export type KycSubmission = { kind?: 'BOOKING' | 'PAYMENT'; parent_submission_id?: string; payment_summary?: { total: number; received: number; outstanding: number } | null; id: string; lead_id: string; employee_id: string; revision: number; status: string; data: KycData; review_note: string; booking_id?: string; completed_steps?: number; can_edit: boolean; can_review: boolean; can_submit?: boolean; inventory_snapshot?: Record<string, string> | null; current_lead?: Record<string, unknown>; files: { id: string; applicant_id: string; kind: string; document_key: string; name: string; mime: string }[]; events: { id: string; actor_name?: string; action: string; note: string; revision: number; created_at: string }[]; calculated_total: string };
export const entryId = () => 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const newApplicant = (): KycApplicant => ({ id: entryId(), name: '', mobile: '', email: '', alternate_mobile: '', aadhaar: '', pan: '', dob: '', nationality: 'Indian', address: '', remarks: '', documents: [] });
const ones = ['','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Eleven','Twelve','Thirteen','Fourteen','Fifteen','Sixteen','Seventeen','Eighteen','Nineteen'];
const tens = ['','','Twenty','Thirty','Forty','Fifty','Sixty','Seventy','Eighty','Ninety'];
function words(n: number): string {
  if (n < 20) return ones[n]; if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 ? ' ' + words(n % 10) : '');
  for (const [size, label] of [[10000000, 'Crore'], [100000, 'Lakh'], [1000, 'Thousand'], [100, 'Hundred']] as [number, string][]) if (n >= size) return words(Math.floor(n / size)) + ' ' + label + (n % size ? ' ' + words(n % size) : '');
  return '';
}
export function amountInWords(value: string): string {
  if (!/^\d{1,10}(\.\d{0,2})?$/.test(value)) return '';
  const cents = Math.round(Number(value) * 100), rupees = Math.floor(cents / 100), paise = cents % 100;
  return (words(rupees) || 'Zero') + ' Rupees' + (paise ? ' and ' + words(paise) + ' Paise' : '') + ' Only';
}
export function kycTotal(project: Record<string, string>) {
  const cents = Math.round(Number(project.bsp_amount || 0) * 100) + Math.round(Number(project.other_charges || 0) * 100);
  return Number.isFinite(cents) ? (cents / 100).toFixed(2) : '';
}
export function kycFinal(project: Record<string, string>) {
  const total = Math.round(Number(kycTotal(project)) * 100);
  const final = project.discount_type === 'amount' ? total - Math.round(Number(project.discount_amount || 0) * 100) : Math.round(total * (100 - Number(project.discount_percent || 0)) / 100);
  return Number.isFinite(final) ? (final / 100).toFixed(2) : '';
}
export function withKycPricing(data: KycData): KycData {
  const charges = data.charges ?? (Number(data.project.other_charges) > 0 ? [{ id: 'legacy-charges', name: 'Other Charges', amount: data.project.other_charges }] : []);
  const valid = charges.every(item => /^\d{1,10}(\.\d{1,2})?$/.test(item.amount));
  const project: Record<string, string> = { ...data.project, other_charges: valid ? (charges.reduce((sum, item) => sum + Math.round(Number(item.amount) * 100), 0) / 100).toFixed(2) : '' };
  project.total_price = kycTotal(project);
  if (project.deal_source === 'booking') project.final_deal_amount = project.booking_value || '';
  if (project.deal_source === 'calculated') project.final_deal_amount = kycFinal(project);
  return { ...data, project, charges, payments: (data.payments || []).map((payment, index) => ({ ...payment, id: payment.id || `p${index + 1}` })) };
}

export function cleanApplicantInput(key: string, value: string): string {
  if (key === 'name') return value.replace(/[^\p{L}\p{M} ]/gu, '');
  if (key === 'aadhaar') return value.replace(/\D/g, '').slice(0, 12);
  if (key === 'mobile' || key === 'alternate_mobile') {
    let digits = value.replace(/\D/g, '');
    if (value.trim().startsWith('+91') || digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
    return digits.slice(0, 10);
  }
  if (key === 'pan') return value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 10);
  return value;
}

export const kycPaymentTypes = [
  { value: 'TOKEN_MONEY', label: 'Token Money' },
  { value: 'BOOKING_AMOUNT', label: 'Booking Amount' },
  { value: 'DOWN_PAYMENT', label: 'Down Payment' },
  { value: 'INSTALLMENT', label: 'Installment' },
  { value: 'BALANCE_PAYMENT', label: 'Balance Payment' },
  { value: 'OTHER', label: 'Other' },
];
export function paymentReferenceFields(mode: string) {
  if (mode === 'UPI') return [{ key: 'reference', label: 'UPI Transaction ID / UTR *' }, { key: 'bank', label: 'Paid From Bank *' }];
  if (mode === 'Bank Transfer') return [{ key: 'reference', label: 'UTR / Bank Reference *' }, { key: 'bank', label: 'Bank Name *' }];
  if (mode === 'Cheque') return [{ key: 'reference', label: 'Cheque Number *' }, { key: 'bank', label: 'Bank Name *' }];
  if (mode === 'Card') return [{ key: 'reference', label: 'Card Transaction / Approval Reference *' }, { key: 'bank', label: 'Bank / Card Issuer (optional)' }];
  if (mode === 'Cash') return [{ key: 'reference', label: 'Cash Receipt Number (optional)' }];
  if (mode === 'Other') return [{ key: 'reference', label: 'Payment Reference *' }, { key: 'bank', label: 'Bank / Provider (optional)' }];
  return [];
}

export const kycPaymentStages = [
  { value: 'TOKEN_MONEY', label: 'Token Money' },
  { value: 'BOOKING_AMOUNT', label: 'Booking Amount' },
  { value: 'DOWN_PAYMENT', label: 'Down Payment' },
  { value: 'INSTALLMENT', label: 'Installment' },
  { value: 'ON_AGREEMENT', label: 'On Agreement' },
  { value: 'ON_POSSESSION', label: 'On Possession' },
  { value: 'BALANCE_PAYMENT', label: 'Balance Payment' },
  { value: 'OTHER', label: 'Other' },
];
