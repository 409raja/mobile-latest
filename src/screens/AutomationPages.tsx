import { Text } from '../font/AppTypography';
import { ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, Switch, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFontSettings } from '../font/FontSettingsContext';
import { Button, Card, Field, Label, NativePage, Select, ui } from '../components/NativePage';
import { useNestedBack } from '../hooks/useNestedBack';
import { apiFetch } from '../services/api';
import { ThemeColors } from '../theme/colors';
import { DataRow, DetailFields, readable, rowName } from './ResourcePages';
import { ChatScreen } from './ChatScreen';
import { StoredUser } from '../services/session';
import { AppTab } from '../types/navigation';
import { validDate } from './AttendancePages';

type Props = { theme: ThemeColors; onBack: () => void };
type FormField = { key: string; label: string; boolean?: boolean; numeric?: boolean; multiline?: boolean; options?: string[]; required?: boolean; default?: unknown; secure?: boolean };
type Section = { label: string; path: string; fields?: FormField[]; create?: boolean; singleton?: boolean };
const text = (key: string, extra: Partial<FormField> = {}): FormField => ({ key, label: readable(key), ...extra });
const sections: Record<string, Section> = {
  jobs: { label: 'Jobs', path: '/automation/jobs?limit=100' },
  rules: { label: 'Rules', path: '/automation/rules', create: true, fields: [text('name', { required: true }), text('event', { required: true, default: 'new_lead' }), text('active', { boolean: true, default: true }), text('priority', { numeric: true, default: 100 })] },
  templates: { label: 'Templates', path: '/automation/templates', create: true, fields: [text('name', { required: true }), text('key', { required: true }), text('channel', { options: ['multi', 'whatsapp', 'email', 'sms'], default: 'multi' }), text('language', { default: 'en' }), text('subject'), text('body', { multiline: true, required: true }), text('active', { boolean: true, default: true })] },
  channels: { label: 'Channels', path: '/notification-center/channels', fields: [text('enabled', { boolean: true }), text('default_provider')] },
  providers: { label: 'Providers', path: '/notification-center/providers', fields: [text('enabled', { boolean: true }), text('priority', { numeric: true }), text('failover_enabled', { boolean: true }), text('fallback_provider')] },
  campaigns: { label: 'Campaigns', path: '/notification-center/campaigns', create: true, fields: [text('name', { required: true }), text('channel', { options: ['whatsapp', 'email', 'sms'], default: 'whatsapp' }), text('subject'), text('message', { multiline: true, required: true }), text('recipients', { label: 'Recipients (one per line)', multiline: true, required: true }), text('scheduled_at', { label: 'Schedule (ISO date and time, optional)' })] },
  logs: { label: 'Automation logs', path: '/automation/logs?limit=100' },
  notificationLogs: { label: 'Delivery logs', path: '/notification-center/logs?limit=100' },
  audit: { label: 'Audit logs', path: '/notification-center/audit-logs?limit=100' },
  variables: { label: 'Template variables', path: '/automation/variables' },
  metaTemplates: { label: 'WhatsApp templates', path: '/notification-center/whatsapp/templates' },
  settings: { label: 'Settings', path: '/notification-center/settings', singleton: true, fields: [text('retry_count', { numeric: true }), text('quiet_hours_enabled', { boolean: true }), text('quiet_hours_start'), text('quiet_hours_end'), text('business_hours_enabled', { boolean: true }), text('business_hours_start'), text('business_hours_end'), text('timezone'), text('default_language'), text('rate_limit_per_minute', { numeric: true }), text('log_retention_days', { numeric: true }), ...['chatbot_enabled', 'ai_assistant_enabled', 'smart_followup_enabled', 'agent_sla_enabled'].map(key => text(key, { boolean: true }))] },
};

export function Metrics({ data, theme, prefix = '' }: { data: DataRow; theme: ThemeColors; prefix?: string }) { return <>{Object.entries(data).filter(([, value]) => value !== null && value !== undefined).map(([key, value]) => typeof value === 'object' && !Array.isArray(value) ? <Card key={key} theme={theme}><Label theme={theme}>{readable(key)}</Label><Metrics theme={theme} data={value as DataRow} prefix={`${prefix}${key} `} /></Card> : Array.isArray(value) ? null : <View key={key} style={[ui.row, { justifyContent: 'space-between', minHeight: 36 }]}><Text style={{ color: theme.textMuted, flex: 1 }} fontCategory="content">{readable(key)}</Text><Text style={{ color: theme.text, fontWeight: '800', fontSize: 18 }} fontCategory="content">{String(value)}</Text></View>)}</>; }

function AutomationRecordCard({ row, theme, title, children }: { row: DataRow; theme: ThemeColors; title: string; children: ReactNode }) {
  const [expanded, setExpanded] = useState(false);
  const { size } = useFontSettings();
  return <Card theme={theme}><Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ expanded }} onPress={() => setExpanded(!expanded)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44, opacity: pressed ? .7 : 1 })}><Text style={{ flex: 1, color: theme.text, fontSize: size('cardTitle', 16), fontWeight: '700', lineHeight: size('cardTitle', 23) }}>{title}</Text><Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={24} color={theme.primary} /></Pressable>{expanded && <View style={{ gap: 12, borderTopWidth: 1, borderTopColor: theme.divider, paddingTop: 12 }}>{children}</View>}</Card>;
}

function TemplateCard({ row, theme, onEdit, disabled }: { row: DataRow; theme: ThemeColors; onEdit?: () => void; disabled?: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const { size } = useFontSettings();
  const components = Array.isArray(row.components) ? row.components as DataRow[] : [];
  return <Card theme={theme}><Pressable accessibilityRole="button" accessibilityLabel={rowName(row)} accessibilityState={{ expanded }} onPress={() => setExpanded(!expanded)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44, opacity: pressed ? .7 : 1 })}><Text style={{ flex: 1, color: theme.text, fontSize: size('cardTitle', 16), fontWeight: '700', lineHeight: size('cardTitle', 23) }}>{rowName(row)}</Text><Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={24} color={theme.primary} /></Pressable>{expanded && <><View style={{ borderTopWidth: 1, borderTopColor: theme.divider, paddingTop: 12, gap: 12 }}><DetailFields theme={theme} row={Object.fromEntries(Object.entries(row).filter(([key]) => key !== 'name'))} />{components.map((component, index) => <View key={index} style={{ gap: 6 }}><Text style={{ color: theme.textMuted, fontSize: 14 }} fontCategory="content">{readable(String(component.type || 'Content'))}</Text>{!!component.text && <Label theme={theme}>{String(component.text)}</Label>}{!!component.format && <Label theme={theme}>{String(component.format)}</Label>}{(Array.isArray(component.buttons) ? component.buttons as DataRow[] : []).map((button, buttonIndex) => <View key={buttonIndex} style={{ gap: 4 }}><DetailFields theme={theme} row={button} /></View>)}</View>)}</View>{onEdit && <Button theme={theme} variant="secondary" label="Edit" disabled={disabled} onPress={onEdit} />}</>}</Card>;
}

export function AutomationPage({ theme, onBack, isDark, user, onNavigate }: Props & { isDark: boolean; user: StoredUser | null; onNavigate: (tab: AppTab) => void }) {
  const [inboxOpen, setInboxOpen] = useState(false);
  const [section, setSection] = useState('metaTemplates');
  const [summary, setSummary] = useState<DataRow>({});
  const [rows, setRows] = useState<DataRow[]>([]);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<DataRow | null>(null);
  const [form, setForm] = useState<DataRow | null>(null);
  const [actionRule, setActionRule] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const request = useRef(0);
  const config = sections[section];
  const close = () => { if (!saving) { setForm(null); setEditing(null); setActionRule(null); } };
  useNestedBack(!!form, 'Automation', 'automation-form', close);
  const actionFields: FormField[] = [text('audience', { options: ['customer', 'agent', 'admin'], default: 'customer' }), text('channels', { label: 'Channels (comma separated)', default: 'whatsapp', required: true }), text('delay_minutes', { numeric: true, default: 0 }), text('template_key'), text('priority', { numeric: true, default: 100 }), text('active', { boolean: true, default: true })];
  const providerSchema = editing?.schema as { fields?: FormField[] } | undefined;
  const fields = actionRule ? actionFields : [...(config.fields || []), ...(section === 'providers' ? (providerSchema?.fields || []).map(item => ({ ...item, key: `config:${item.key}`, secure: !!(item as FormField & { secret?: boolean }).secret })) : [])];
  const load = useCallback(async () => { const id = ++request.current; setLoading(true); setError(''); setRows([]); try { const [totals, data] = await Promise.all([apiFetch<DataRow>('/automation/summary'), apiFetch<DataRow[] | DataRow>(config.path)]); if (id === request.current) { setSummary(totals); setRows(Array.isArray(data) ? data : [data]); } } catch (failure) { if (id === request.current) setError(failure instanceof Error ? failure.message : 'Unable to load automation.'); } finally { if (id === request.current) setLoading(false); } }, [config]);
  useEffect(() => { void load(); return () => { ++request.current; }; }, [load]);
  function edit(row?: DataRow, ruleId?: string) { setEditing(row || null); setActionRule(ruleId || null); const spec = ruleId ? actionFields : config.fields || []; const values = Object.fromEntries(spec.map(item => [item.key, Array.isArray(row?.[item.key]) ? (row?.[item.key] as unknown[]).join(item.key === 'recipients' ? '\n' : ',') : row?.[item.key] ?? item.default ?? (item.boolean ? false : '')])); if (section === 'providers') for (const item of (row?.schema as { fields?: FormField[] } | undefined)?.fields || []) values[`config:${item.key}`] = (row?.config as DataRow | undefined)?.[item.key] || ''; setForm(values); setError(''); setMessage(''); }
  async function mutate(path: string, method: string, body?: DataRow) { setSaving(true); setError(''); setMessage(''); try { await apiFetch(path, { method, ...(body ? { body: JSON.stringify(body) } : {}) }); setForm(null); setEditing(null); setActionRule(null); setMessage('Changes saved.'); await load(); } catch (failure) { setError(failure instanceof Error ? failure.message : 'Unable to save changes.'); } finally { setSaving(false); } }
  function save() {
    if (!form) return;
    const body: DataRow = {};
    const provider: DataRow = {};
    for (const item of fields) {
      const value = form[item.key];
      if (item.required && !String(value || '').trim()) { setError(`${item.label} is required.`); return; }
      if (item.numeric && !Number.isFinite(Number(value))) { setError(`${item.label} must be a number.`); return; }
      if (item.key.startsWith('config:')) { if (value && !/^\*+$/.test(String(value))) provider[item.key.slice(7)] = value; }
      else body[item.key] = item.numeric ? Number(value) : item.boolean ? !!value : value;
    }
    if (section === 'providers') body.config = { ...(editing?.config as DataRow || {}), ...provider };
    if (body.recipients !== undefined) body.recipients = String(body.recipients).split(/[\n,]/).map(value => value.trim()).filter(Boolean);
    if (actionRule) body.channels = String(body.channels).split(',').map(value => value.trim()).filter(Boolean);
    if (body.scheduled_at) { const value = new Date(String(body.scheduled_at)); if (Number.isNaN(value.getTime())) { setError('Enter a valid schedule date and time.'); return; } body.scheduled_at = value.toISOString(); } else delete body.scheduled_at;
    const path = actionRule ? editing ? `/automation/rule-actions/${encodeURIComponent(String(editing.id))}` : `/automation/rules/${encodeURIComponent(actionRule)}/actions` : config.singleton ? config.path : editing ? `${config.path}/${encodeURIComponent(String(editing.id))}` : config.path;
    void mutate(path, editing || config.singleton ? 'PATCH' : 'POST', body);
  }
  if (inboxOpen) return <ChatScreen initialInboxOpen inboxTab="Automation" onInboxClose={() => setInboxOpen(false)} isDark={isDark} user={user} theme={theme} onNavigate={onNavigate} />;
  return <NativePage title={form ? actionRule ? 'Rule action' : `${editing ? 'Edit' : 'Add'} ${config.label}` : 'Automation Center'} subtitle="Rules, messages and delivery activity" theme={theme} onBack={form ? close : onBack} loading={loading} error={error} onRefresh={form ? undefined : () => void load()}>{message && <Text style={{ color: theme.success }} fontCategory="content">{message}</Text>}{form ? <Card theme={theme}>{fields.map(item => item.boolean ? <View key={item.key} style={[ui.row, { justifyContent: 'space-between' }]}><Label theme={theme}>{item.label}</Label><Switch accessibilityLabel={item.label} value={!!form[item.key]} onValueChange={value => setForm({ ...form, [item.key]: value })} /></View> : item.options ? <Select key={item.key} theme={theme} label={item.label} value={String(form[item.key] || '')} options={item.options.map(value => ({ value, label: value }))} onChange={value => setForm({ ...form, [item.key]: value })} /> : <Field key={item.key} theme={theme} label={item.label} value={String(form[item.key] ?? '')} onChange={value => setForm({ ...form, [item.key]: value })} numeric={item.numeric} multiline={item.multiline} secure={item.secure} />)}<Button theme={theme} label={saving ? 'Saving…' : 'Save'} disabled={saving} onPress={save} /><Button theme={theme} variant="secondary" label="Cancel" disabled={saving} onPress={close} /></Card> : <><Card theme={theme}><Text style={{ color: theme.text, fontSize: 16, fontWeight: '600' }} fontCategory="content">WhatsApp Inbox</Text><Text style={{ color: theme.textMuted, fontSize: 14 }} fontCategory="content">Customer conversations, replies and agent requests</Text><Button theme={theme} label="Open WhatsApp Inbox" onPress={() => setInboxOpen(true)} /></Card><Card theme={theme}><Metrics theme={theme} data={summary} /></Card><Card theme={theme}><Select highlighted theme={theme} label="View" value={section} options={Object.entries(sections).map(([value, item]) => ({ value, label: item.label }))} onChange={value => { setSection(value); setQuery(''); setMessage(''); }} /><Field theme={theme} label="Search" value={query} onChange={setQuery} />{config.create && <Button theme={theme} label={`Add ${config.label}`} disabled={loading} onPress={() => edit()} />}</Card>{rows.filter(row => JSON.stringify(row).toLowerCase().includes(query.toLowerCase())).map((row, index) => section === 'templates' || section === 'metaTemplates' ? <TemplateCard key={`${section}:${row.id || index}`} row={row} theme={theme} onEdit={config.fields ? () => edit(row) : undefined} disabled={saving || loading} /> : <AutomationRecordCard key={`${section}:${row.id || index}`} row={row} theme={theme} title={String(row.name || row.template_key || row.key || row.event || row.provider || row.channel || (config.singleton ? config.label : rowName(row)))}><DetailFields theme={theme} row={row} />{config.fields && <Button theme={theme} variant="secondary" label="Edit" disabled={saving || loading} onPress={() => edit(row)} />}{section === 'rules' && <><Button theme={theme} label="Add action" disabled={saving} onPress={() => edit(undefined, String(row.id))} />{(row.actions as DataRow[] || []).map(action => <Card key={action.id} theme={theme}><DetailFields row={action} theme={theme} /><Label theme={theme}>Channels: {(action.channels as string[] || []).join(', ')}</Label><Button theme={theme} label="Edit action" disabled={saving} onPress={() => edit(action, String(row.id))} /></Card>)}</>}{section === 'jobs' && row.status === 'failed' && <Button theme={theme} label="Retry job" disabled={saving} onPress={() => void mutate(`/automation/jobs/${encodeURIComponent(String(row.id))}/retry`, 'POST')} />}{section === 'jobs' && ['pending', 'queued', 'scheduled'].includes(String(row.status)) && <Button theme={theme} label="Cancel job" danger disabled={saving} onPress={() => void mutate(`/automation/jobs/${encodeURIComponent(String(row.id))}/cancel`, 'PATCH')} />}{section === 'campaigns' && <><Label theme={theme}>Recipients: {(row.recipients as string[] || []).length}</Label>{!['sent', 'sending', 'processing'].includes(String(row.status)) && <Button theme={theme} label="Send campaign" disabled={saving} onPress={() => void mutate(`/notification-center/campaigns/${encodeURIComponent(String(row.id))}/send`, 'POST')} />}</>}</AutomationRecordCard>)}{!loading && !error && !rows.length && <Label theme={theme}>No records found.</Label>}</>}</NativePage>;
}

export function WhatsAppAnalyticsPage({ theme, onBack }: Props) {
  const [draft, setDraft] = useState({ fromDate: '', toDate: '' });
  const [filters, setFilters] = useState(draft);
  const [overview, setOverview] = useState<DataRow>({});
  const [funnel, setFunnel] = useState<DataRow[]>([]);
  const [agents, setAgents] = useState<DataRow[]>([]);
  const [activities, setActivities] = useState<DataRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const request = useRef(0);
  const load = useCallback(async () => { const id = ++request.current; setLoading(true); setError(''); setOverview({}); setFunnel([]); setAgents([]); setActivities([]); const params = new URLSearchParams(Object.fromEntries(Object.entries(filters).filter(([, value]) => value))); try { const [totals, stages, people, activity] = await Promise.all([apiFetch<DataRow>(`/analytics/whatsapp/overview?${params}`), apiFetch<{ funnel: DataRow[] }>(`/analytics/whatsapp/funnel?${params}`), apiFetch<DataRow[]>(`/analytics/whatsapp/agent-performance?${params}`), apiFetch<DataRow[]>(`/analytics/whatsapp/activity-breakdown?${params}`)]); if (id === request.current) { setOverview(totals); setFunnel(stages.funnel || []); setAgents(people); setActivities(activity); } } catch (failure) { if (id === request.current) setError(failure instanceof Error ? failure.message : 'Unable to load analytics.'); } finally { if (id === request.current) setLoading(false); } }, [filters]);
  useEffect(() => { void load(); return () => { ++request.current; }; }, [load]);
  function apply() { if (Object.values(draft).some(value => value && !validDate(value)) || draft.fromDate && draft.toDate && draft.toDate < draft.fromDate) { setError('Enter valid dates and an end date on or after the start.'); return; } setFilters({ ...draft }); }
  return <NativePage title="WhatsApp & AI Analytics" subtitle="Lead engagement, conversion and team performance" theme={theme} onBack={onBack} loading={loading} error={error} onRefresh={() => void load()}><Card theme={theme}><Field theme={theme} label="From date (YYYY-MM-DD)" value={draft.fromDate} onChange={value => setDraft({ ...draft, fromDate: value })} /><Field theme={theme} label="To date (YYYY-MM-DD)" value={draft.toDate} onChange={value => setDraft({ ...draft, toDate: value })} /><Button theme={theme} label="Apply dates" disabled={loading} onPress={apply} /></Card><Metrics theme={theme} data={overview} />{[['Conversion funnel', funnel], ['Agent performance', agents], ['Activity breakdown', activities]].map(([title, rows]) => <Card key={String(title)} theme={theme}><Text style={{ color: theme.text, fontWeight: '800', fontSize: 16 }} fontCategory="content">{String(title)}</Text>{(rows as DataRow[]).map((row, index) => <Card key={index} theme={theme}><DetailFields theme={theme} row={row} /></Card>)}{!loading && !(rows as DataRow[]).length && <Label theme={theme}>No data for this period.</Label>}</Card>)}</NativePage>;
}
