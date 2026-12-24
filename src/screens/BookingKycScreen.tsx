import { useEffect, useState, type ReactNode } from 'react';
import { Text } from '../font/AppTypography';
import { View } from 'react-native';
import { Button, Card, NativePage, Select } from '../components/NativePage';
import { BookingKycWizard } from '../components/BookingKycWizard';
import { apiFetch } from '../services/api';
import { ThemeColors } from '../theme/colors';
type Row = { kind?: string; id: string; status: string; customer_name: string; unit_no: string; employee_name: string; review_note: string; updated_at: string };
type SubmissionTab = 'draft' | 'submitted' | 'approved' | 'approvals';
function submissionStatus(status: string, theme: ThemeColors) {
  if (status === 'Submitted') return { label: 'Pending approval', color: theme.warning };
  if (status === 'Approved') return { label: 'Approved', color: theme.success };
  if (status === 'Rejected') return { label: 'Rejected', color: theme.danger };
  if (status === 'Correction Required') return { label: 'Correction required', color: theme.warning };
  return { label: status || 'Unknown', color: theme.textMuted };
}
export function BookingKycScreen({ theme, onBack, embedded = false, externalReload = 0, additionalFilter, requestedSubmissionId, onRequestConsumed }: { theme: ThemeColors; onBack: () => void; embedded?: boolean; externalReload?: number; additionalFilter?: ReactNode; requestedSubmissionId?: string | null; onRequestConsumed?: () => void }) {
  const [rows, setRows] = useState<Row[]>([]), [canReview, setCanReview] = useState(false), [status, setStatus] = useState('');
  const [tab, setTab] = useState<SubmissionTab>('submitted');
  const [page, setPage] = useState(1), [pages, setPages] = useState(1), [reload, setReload] = useState(0);
  const [loading, setLoading] = useState(true), [error, setError] = useState(''), [selected, setSelected] = useState('');
  useEffect(() => { if (requestedSubmissionId && /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(requestedSubmissionId)) { setSelected(requestedSubmissionId); onRequestConsumed?.(); } }, [requestedSubmissionId, onRequestConsumed]);
  useEffect(() => {
    let active = true; setLoading(true); setError('');
    const params = new URLSearchParams({ status: tab === 'draft' ? 'Draft' : tab === 'approved' ? 'Approved' : tab === 'approvals' ? 'Submitted' : status, scope: tab === 'approvals' ? 'all' : 'own', page: String(page) });
    if (tab === 'submitted') { params.set('exclude_draft', 'true'); params.set('exclude_approved', 'true'); }
    apiFetch<{ rows: Row[]; can_review: boolean; totalPages: number }>(`/booking-kyc/submissions?${params}`).then(data => { if (active) { setRows(data.rows); setCanReview(data.can_review); setPages(data.totalPages); } }).catch(e => { if (active) { setError(e.message); setRows([]); } }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [status, page, reload, externalReload, tab]);
  const content = <>
      {embedded && loading && <Text style={{ color: theme.textMuted }}>Loading Booking & KYC requests...</Text>}
      {embedded && !!error && <Text style={{ color: theme.danger }}>{error}</Text>}
      <View accessibilityRole="tablist" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {([['draft', 'Draft'], ['submitted', 'Submitted'], ['approved', 'Approved'], ...(canReview ? [['approvals', 'Approval Requests'] as const] : [])] as const).map(([value, label]) => <Button key={value} label={label} selected={tab === value} theme={theme} onPress={() => { setTab(value); setStatus(''); setPage(1); }} />)}
      </View>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
        {tab === 'submitted' && <View style={{ flex: 1, minWidth: 0 }}><Select label="Status" value={status} theme={theme} options={[{ value: '', label: 'All review statuses' }, ...['Submitted','Correction Required','Rejected'].map(value => ({ value, label: value }))]} onChange={value => { setStatus(value); setPage(1); }} /></View>}
        {additionalFilter && <View style={{ flex: 1, minWidth: 0 }}>{additionalFilter}</View>}
      </View>
      {!loading && !rows.length && !error && <Text style={{ color: theme.textMuted }}>No submissions found. Open a lead and tap Booking & KYC to start.</Text>}
      {!!error && <Button label="Try Again" theme={theme} onPress={() => setReload(value => value + 1)} />}
      {!loading && rows.map(row => {
        const displayStatus = submissionStatus(row.status, theme);
        return <Card key={row.id} theme={theme}>
          <Text style={{ color: theme.text, fontWeight: '700', fontSize: 18 }}>{row.customer_name || 'Customer draft'}</Text>
          <Text style={{ color: theme.primary }}>{row.kind === 'PAYMENT' ? 'Add Payment' : 'Booking & KYC'} · Unit {row.unit_no || '—'}</Text>
          {tab === 'approvals' && <Text style={{ color: theme.textMuted }}>Employee: {row.employee_name || '—'}</Text>}
          <Text style={{ color: theme.textMuted }}>Updated: {new Date(row.updated_at).toLocaleString('en-IN')}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
            <Button label={tab === 'approvals' && row.status === 'Submitted' && canReview ? 'Review Submission' : 'Open Submission'} theme={theme} onPress={() => setSelected(row.id)} />
            <View accessibilityLabel={`Status: ${displayStatus.label}`} style={{ marginLeft: 'auto', maxWidth: '100%', paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8, backgroundColor: `${displayStatus.color}18` }}><Text style={{ color: displayStatus.color, fontWeight: '700' }}>{displayStatus.label}</Text></View>
          </View>
          {!!row.review_note && <View style={{ borderTopWidth: 1, borderTopColor: theme.surfaceBorder, paddingTop: 10, gap: 4 }}><Text style={{ color: theme.textMuted, fontWeight: '600', fontSize: 12 }}>{row.status === 'Rejected' ? 'Rejection remark' : row.status === 'Correction Required' ? 'Correction remark' : 'Review remark'}</Text><Text style={{ color: row.status === 'Rejected' ? theme.danger : theme.text }}>{row.review_note}</Text></View>}
        </Card>;
      })}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><Button label="Previous" theme={theme} disabled={loading || page <= 1} onPress={() => setPage(value => value - 1)} /><Text style={{ color: theme.textMuted }}>{page}/{pages}</Text><Button label="Next" theme={theme} disabled={loading || page >= pages} onPress={() => setPage(value => value + 1)} /></View>
  </>;
  return <>
    {embedded ? <View style={{ gap: 14 }}>{content}</View> : <NativePage title={tab === 'approvals' ? 'Approval Requests' : 'My Submissions'} subtitle="Booking & KYC" theme={theme} onBack={onBack} error={error} loading={loading} onRefresh={() => setReload(value => value + 1)}>{content}</NativePage>}

    {!!selected && <BookingKycWizard submissionId={selected} theme={theme} onClose={() => setSelected('')} onChanged={() => setReload(value => value + 1)} />}
  </>;
}
