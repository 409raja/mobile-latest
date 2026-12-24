import { Text } from '../font/AppTypography';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { Badge, Button, Card, Field, Label, MonthFilter, NativePage, Select, ui } from '../components/NativePage';
import { apiFetch } from '../services/api';
import { exportCsv } from '../services/export-csv';
import { StoredUser } from '../services/session';
import { ThemeColors } from '../theme/colors';
import { AppTab } from '../types/navigation';

type RecordRow = { id: string; date: string; user_id: string; name?: string; punch_in?: string; punch_out?: string; working_minutes?: number; in_lat?: string; in_lng?: string; out_lat?: string; out_lng?: string };
type Summary = { total_days: number; present_days: number; completed_days: number; working_days: number; absent_days: number; records?: RecordRow[]; salary_working_days?: number; salary_per_day?: number; total_salary?: number };
type User = { id: string; name?: string; email?: string; employee_id?: string };
type Leave = { id: string; name?: string; user_id: string; from_date: string; to_date: string; leave_type: string; reason: string; status: string; action_remark?: string };
type Props = { tab: AppTab; theme: ThemeColors; user: StoredUser | null; onBack: () => void };
const titles: Partial<Record<AppTab, string>> = { AttendanceReport: 'Attendance Report', EmployeeAttendance: 'Employee Attendance', AttendanceCalendar: 'Attendance Calendar', AttendanceGraph: 'Attendance Graph', LiveAttendance: 'Live Attendance', Salary: 'Salary Calculation' };

export function AttendancePages({ tab, theme, user, onBack }: Props) {
  const [date, setDate] = useState(() => new Date());
  const [employeeId, setEmployeeId] = useState(user?.id || 'me');
  const [users, setUsers] = useState<User[]>([]);
  const [records, setRecords] = useState<RecordRow[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);
  const [monthlySalary, setMonthlySalary] = useState('30000');
  const [workingDays, setWorkingDays] = useState('');
  const request = useRef(0);
  const employeeSelection = tab === 'EmployeeAttendance' || tab === 'Salary';
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  useEffect(() => {
    let active = true;
    if (employeeSelection) void apiFetch<User[]>('/users').then(data => { if (active) setUsers(data); }).catch(failure => { if (active) setError(String(failure.message)); });
    return () => { active = false; };
  }, [employeeSelection]);
  const load = useCallback(async () => {
    const id = ++request.current;
    setLoading(true); setError(''); setRecords([]); setSummary(null);
    try {
      if (tab === 'LiveAttendance') {
        const rows = await apiFetch<RecordRow[]>('/attendance/live');
        if (id === request.current) setRecords(rows);
      } else {
        const [rows, totals] = await Promise.all([apiFetch<RecordRow[]>(`/attendance/my/${encodeURIComponent(employeeId)}/${year}/${month}`), apiFetch<Summary>(`/attendance/summary/${encodeURIComponent(employeeId)}?year=${year}&month=${month}`)]);
        if (id === request.current) { setRecords(rows); setSummary(totals); }
      }
    } catch (failure) { if (id === request.current) setError(failure instanceof Error ? failure.message : 'Unable to load attendance.'); }
    finally { if (id === request.current) setLoading(false); }
  }, [tab, employeeId, year, month]);
  useEffect(() => { setSelectedDay(null); void load(); const timer = tab === 'LiveAttendance' ? setInterval(() => void load(), 60000) : undefined; return () => { ++request.current; if (timer) clearInterval(timer); }; }, [load, tab]);
  async function download() {
    setExporting(true);
    try { await exportCsv(`attendance-${year}-${String(month).padStart(2, '0')}.csv`, [['Employee', 'Date', 'Punch In', 'Punch Out', 'Working Minutes'], ...records.map(row => [row.name || '', row.date, row.punch_in || '', row.punch_out || '', row.working_minutes || 0])]); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Unable to export.'); }
    finally { setExporting(false); }
  }
  async function calculate() {
    const days = workingDays || String(new Date(year, month, 0).getDate());
    if (!Number.isFinite(Number(monthlySalary)) || Number(monthlySalary) < 0 || !Number.isInteger(Number(days)) || Number(days) < 1 || Number(days) > 31) { setError('Enter a valid salary and working days between 1 and 31.'); return; }
    const id = ++request.current;
    setLoading(true); setError('');
    try { const result = await apiFetch<Summary>(`/attendance/salary/${encodeURIComponent(employeeId)}?year=${year}&month=${month}&monthlySalary=${Number(monthlySalary)}&workingDays=${Number(days)}`); if (id === request.current) setSummary(result); }
    catch (failure) { if (id === request.current) setError(failure instanceof Error ? failure.message : 'Unable to calculate salary.'); }
    finally { if (id === request.current) setLoading(false); }
  }
  const calendar = tab === 'AttendanceCalendar';
  const graph = tab === 'AttendanceGraph';
  const maxMinutes = Math.max(1, ...records.map(row => Number(row.working_minutes || 0)));
  return <NativePage title={titles[tab] || 'Attendance'} subtitle={tab === 'LiveAttendance' ? 'Today’s attendance · refreshes every minute' : 'Attendance records and monthly summary'} theme={theme} onBack={onBack} loading={loading} error={error} onRefresh={() => void load()}>
    {employeeSelection && <Card theme={theme}><Select theme={theme} label="Employee" value={employeeId} options={[{ value: user?.id || 'me', label: user?.employee_name || user?.name || 'My attendance' }, ...users.filter(item => item.id !== user?.id).map(item => ({ value: item.id, label: item.name || item.email || item.id }))]} onChange={setEmployeeId} /></Card>}
    {tab !== 'LiveAttendance' && <MonthFilter theme={theme} date={date} onChange={setDate} />}
    {tab === 'Salary' && <Card theme={theme}><Field theme={theme} label="Monthly salary (₹)" value={monthlySalary} onChange={setMonthlySalary} numeric /><Field theme={theme} label="Working days" value={workingDays || String(new Date(year, month, 0).getDate())} onChange={setWorkingDays} numeric /><Button theme={theme} label="Calculate salary" onPress={() => void calculate()} disabled={loading} /></Card>}
    {summary && <View style={[ui.row, { alignItems: 'stretch' }]}>{[['Total days', summary.total_days], ['Present', summary.present_days], ['Completed', summary.completed_days], ['Working', summary.working_days], ['Absent', summary.absent_days], ...(summary.total_salary !== undefined ? [['Salary / day', `₹${Number(summary.salary_per_day || 0).toFixed(2)}`], ['Total payable', `₹${Number(summary.total_salary).toFixed(2)}`]] : [])].map(([label, value]) => <View key={String(label)} style={{ width: '29%', flexGrow: 1, padding: 12, borderRadius: 12, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.surfaceBorder }}><Text style={{ color: theme.textMuted, fontSize: 14 }} fontCategory="content">{label}</Text><Text style={{ color: theme.text, fontSize: 23, fontWeight: '700', marginTop: 6 }} fontCategory="content">{value}</Text></View>)}</View>}
    {calendar && <Card theme={theme}><View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => <Text key={day} style={{ width: '14.28%', textAlign: 'center', color: theme.textMuted, fontSize: 14, paddingVertical: 10 }} fontCategory="content">{day}</Text>)}{Array.from({ length: new Date(year, month - 1, 1).getDay() }, (_, index) => <View key={`blank-${index}`} style={{ width: '14.28%' }} />)}{Array.from({ length: new Date(year, month, 0).getDate() }, (_, index) => { const day = index + 1; const row = records.find(item => Number(item.date.slice(-2)) === day); return <Pressable key={day} accessibilityRole="button" accessibilityLabel={`${day}, ${row ? row.punch_out ? 'Completed' : 'Working' : 'No record'}`} onPress={() => setSelectedDay(day)} style={{ width: '14.28%', minHeight: 58, alignItems: 'center', justifyContent: 'center', borderRadius: 8, backgroundColor: selectedDay === day ? theme.primarySoft : 'transparent' }}><Text style={{ color: theme.text }} fontCategory="content">{day}</Text><View style={{ width: 6, height: 6, borderRadius: 3, marginTop: 6, backgroundColor: row ? row.punch_out ? theme.success : theme.warning : theme.surfaceBorder }} /></Pressable>; })}</View><Label theme={theme}>● Completed · Working days shown in orange</Label></Card>}
    {graph && <Card theme={theme}><Label theme={theme}>Daily working time</Label>{records.map(row => <View key={row.id} style={{ gap: 5 }}><Text style={{ color: theme.textMuted, fontSize: 14 }} fontCategory="content">{row.date} · {row.working_minutes || 0} min</Text><View style={{ height: 12, backgroundColor: theme.surfaceRaised, borderRadius: 6 }}><View style={{ width: `${Number(row.working_minutes || 0) / maxMinutes * 100}%`, height: 12, borderRadius: 6, backgroundColor: theme.primary }} /></View></View>)}</Card>}
    {!graph && tab !== 'Salary' && <Button theme={theme} variant="secondary" label={exporting ? 'Exporting…' : 'Export CSV'} disabled={!records.length || loading || exporting} onPress={() => void download()} />}
    {!loading && !graph && tab !== 'Salary' && (!calendar || selectedDay !== null) && (calendar ? records.filter(row => Number(row.date.slice(-2)) === selectedDay) : records).map(row => <AttendanceCard key={row.id} row={row} theme={theme} onError={setError} />)}
    {!loading && !error && (records.length === 0 || calendar && selectedDay !== null && !records.some(row => Number(row.date.slice(-2)) === selectedDay)) && <Card theme={theme}><Label theme={theme}>No attendance records for this period.</Label></Card>}
  </NativePage>;
}

function AttendanceCard({ row, theme, onError }: { row: RecordRow; theme: ThemeColors; onError: (value: string) => void }) {
  const minutes = Number(row.working_minutes || 0);
  const date = new Date(row.date.slice(0, 10) + 'T00:00:00');
  return <Card theme={theme}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><View style={{ backgroundColor: theme.primarySoft, borderRadius: 10, padding: 10, minWidth: 50, alignItems: 'center' }}><Text style={{ color: theme.primary, fontSize: 20, fontWeight: '700' }} fontCategory="content">{date.getDate()}</Text><Text style={{ color: theme.textMuted, fontSize: 14 }} fontCategory="content">{date.toLocaleDateString('en-IN', { month: 'short' }).toUpperCase()}</Text></View><View style={{ flex: 1, gap: 5 }}><Text style={{ color: theme.text, fontWeight: '600', fontSize: 14 }} fontCategory="content">{row.name || date.toLocaleDateString('en-IN', { weekday: 'long' })}</Text><Text style={{ color: theme.textMuted, fontSize: 14 }} fontCategory="content">{row.date}</Text></View><Badge theme={theme} label={row.punch_out ? 'Completed' : 'Working'} tone={row.punch_out ? 'success' : 'warning'} /></View><View style={{ flexDirection: 'row', paddingTop: 12, borderTopWidth: 1, borderTopColor: theme.divider }}>{[['Punch in', row.punch_in || '--'], ['Punch out', row.punch_out || '--'], ['Duration', Math.floor(minutes / 60) + 'h ' + minutes % 60 + 'm']].map(([label, value]) => <View key={label} style={{ flex: 1, gap: 6 }}><Text style={{ color: theme.textMuted, fontSize: 14 }} fontCategory="content">{label}</Text><Text style={{ color: theme.text, fontSize: 14, fontWeight: '600' }} fontCategory="content">{value}</Text></View>)}</View>{row.in_lat && row.in_lng && <Button theme={theme} variant="text" label="View location" onPress={() => { void Linking.openURL('https://www.google.com/maps?q=' + encodeURIComponent(row.out_lat || row.in_lat || '') + ',' + encodeURIComponent(row.out_lng || row.in_lng || '')).catch(() => onError('Unable to open the map.')); }} />}</Card>;

}

export function LeavePages({ tab, theme, onBack }: Props) {
  const admin = tab === 'LeaveRequests';
  const [status, setStatus] = useState('all');
  const [rows, setRows] = useState<Leave[]>([]);
  const [form, setForm] = useState({ from_date: '', to_date: '', leave_type: 'casual', reason: '' });
  const [remarks, setRemarks] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const request = useRef(0);
  const load = useCallback(async () => { const id = ++request.current; setLoading(true); setError(''); setRows([]); try { const data = await apiFetch<Leave[]>(admin ? `/leaves?status=${encodeURIComponent(status)}` : '/leaves/my'); if (id === request.current) setRows(data); } catch (failure) { if (id === request.current) setError(failure instanceof Error ? failure.message : 'Unable to load leave requests.'); } finally { if (id === request.current) setLoading(false); } }, [admin, status]);
  useEffect(() => { void load(); return () => { ++request.current; }; }, [load]);
  async function save(id?: string, next?: string) {
    if (!id && (!validDate(form.from_date) || !validDate(form.to_date) || form.to_date < form.from_date || !form.reason.trim())) { setError('Enter valid dates (YYYY-MM-DD), an end date on or after the start date, and a reason.'); return; }
    setSaving(true); setError(''); setMessage('');
    try { await apiFetch(id ? `/leaves/${encodeURIComponent(id)}/status` : '/leaves', { method: id ? 'PATCH' : 'POST', body: JSON.stringify(id ? { status: next, remark: remarks[id] || '' } : form) }); setMessage(id ? `Leave ${next}.` : 'Leave request submitted.'); if (!id) setForm({ from_date: '', to_date: '', leave_type: 'casual', reason: '' }); await load(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Unable to save leave request.'); }
    finally { setSaving(false); }
  }
  return <NativePage title={admin ? 'Leave Requests' : 'Apply Leave'} subtitle={admin ? 'Review employee leave requests' : 'Submit leave and track approvals'} theme={theme} onBack={onBack} loading={loading} error={error} onRefresh={() => void load()}>
    {message && <Text style={{ color: theme.success }} fontCategory="content">{message}</Text>}
    {admin ? <Card theme={theme}><Select theme={theme} label="Status" value={status} onChange={setStatus} options={['all', 'pending', 'approved', 'rejected'].map(value => ({ value, label: value }))} /></Card> : <Card theme={theme}><Field theme={theme} label="From date (YYYY-MM-DD)" value={form.from_date} onChange={value => setForm({ ...form, from_date: value })} /><Field theme={theme} label="To date (YYYY-MM-DD)" value={form.to_date} onChange={value => setForm({ ...form, to_date: value })} /><Select theme={theme} label="Leave type" value={form.leave_type} onChange={value => setForm({ ...form, leave_type: value })} options={['casual', 'sick', 'earned', 'unpaid'].map(value => ({ value, label: value }))} /><Field theme={theme} label="Reason" value={form.reason} onChange={value => setForm({ ...form, reason: value })} multiline /><Button theme={theme} label={saving ? 'Submitting…' : 'Submit request'} disabled={saving} onPress={() => void save()} /></Card>}
    {rows.map(row => <Card theme={theme} key={row.id}><Label theme={theme}>{row.name || 'Leave request'}</Label><Text style={{ color: theme.primary, fontWeight: '700' }} fontCategory="content">{row.status.toUpperCase()}</Text><Label theme={theme}>{row.from_date} → {row.to_date}{'\n'}{row.leave_type}{'\n'}{row.reason}</Label>{!!row.action_remark && <Label theme={theme}>Remark: {row.action_remark}</Label>}{admin && row.status === 'pending' && <><Field theme={theme} label="Remark" value={remarks[row.id] || ''} onChange={value => setRemarks({ ...remarks, [row.id]: value })} /><View style={ui.row}><Button theme={theme} label="Approve" disabled={saving} onPress={() => void save(row.id, 'approved')} /><Button theme={theme} label="Reject" danger disabled={saving} onPress={() => void save(row.id, 'rejected')} /></View></>}</Card>)}
    {!loading && !error && !rows.length && <Card theme={theme}><Label theme={theme}>No leave requests found.</Label></Card>}
  </NativePage>;
}

export function validDate(value: string) { if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false; const date = new Date(`${value}T00:00:00Z`); return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value; }
