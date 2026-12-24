import { Text, TextInput } from '../font/AppTypography';
import { LeadPopupSheet } from './LeadPopupSheet';
import { WorkflowScrollView, useWorkflowFieldFocus } from './WorkflowScrollView';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View, type TextInputProps } from 'react-native';
import { apiFetch } from '../services/api';
import { loadWhatsappContent, messageWithLinks, type WhatsappCatalog } from '../services/whatsapp-content';
import { useNestedBack } from '../hooks/useNestedBack';
import type { LeadSearchItem } from '../types/lead';
import type { AppTab } from '../types/navigation';
import type { ThemeColors } from '../theme/colors';

type Template = { key: string; name: string; subject: string; body?: string; html: string; fields: { key: string; label: string }[] };
export function EmailComposer({ lead, visible, onClose, theme, backTab = 'Leads' }: { lead: LeadSearchItem; visible: boolean; onClose: () => void; theme: ThemeColors; backTab?: AppTab }) {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [templateKey, setTemplateKey] = useState('');
  const [catalog, setCatalog] = useState<WhatsappCatalog | null>(null);
  const [project, setProject] = useState('');
  const [to, setTo] = useState('');
  const [cc, setCc] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const busy = useRef(false);
  useNestedBack(visible, backTab, `email-compose-${lead.id}`, () => { if (!busy.current) onClose(); });
  useEffect(() => {
    if (!visible) return;
    let active = true;
    setTo(lead.email || ''); setCc(''); setSubject(''); setMessage(''); setTemplateKey(''); setSelected([]); setSuccess(false); setError(''); setLoading(true);
    void Promise.all([apiFetch<Template[]>('/email/templates'), loadWhatsappContent()]).then(([rows, content]) => {
      if (!active) return;
      setTemplates(rows); setCatalog(content); setProject(content.projects.find(p => p.name === lead.project)?.id || '');
    }).catch(e => { if (active) setError(e.message || 'Unable to load email content.'); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [lead, visible]);
  const projectName = catalog?.projects.find(p => p.id === project)?.name || lead.project || '';
  const files = [...new Map((catalog?.templates.flatMap(t => t.attachments) || []).filter(f => !f.project_id || f.project_id === project).map(f => [f.id, f])).values()];
  function useTemplate(template: Template, selectedProjectName = projectName) {
    setTemplateKey(template.key);
    const values: Record<string, string> = { name: lead.name || 'Customer', customerName: lead.name || 'Customer', projectName: selectedProjectName, senderName: catalog?.company.name || '', companyName: catalog?.company.name || '', projectAssets: '' };
    const fill = (text: string) => text.replace(/\{\{\s*(\w+)\s*\}\}/g, (token, key: string) => values[key] ?? token);
    setSubject(fill(template.subject));
    setMessage(fill(template.body || template.html.replace(/<br\s*\/?\s*>|<\/p>|<\/h\d>|<\/tr>/gi, '\n').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'").replace(/&quot;/g, '"')).trim());
    setSuccess(false);
  }
  async function send() {
    if (busy.current) return;
    const chosen = files.filter(f => selected.includes(f.id));
    const uploads = chosen.filter(f => !f.external_url);
    if (!to.trim() || !subject.trim() || !message.trim()) { setError('Enter recipient, subject and message.'); return; }
    if (/\{\{\s*\w+\s*\}\}/.test(subject + message)) { setError('Replace the remaining template placeholders before sending.'); return; }
    if (uploads.length > 8 || uploads.some(f => f.size > 10 * 1024 * 1024) || uploads.reduce((sum, f) => sum + f.size, 0) > 20 * 1024 * 1024) { setError('Select up to 8 files, 10 MB per file and 20 MB total.'); return; }
    busy.current = true; setSending(true); setError('');
    try {
      await apiFetch('/email/mobile-send', { method: 'POST', body: JSON.stringify({ leadId: lead.id, to: to.trim(), cc: cc.trim(), subject: subject.trim(), message: messageWithLinks(message, chosen.filter(f => f.external_url)), attachmentIds: uploads.map(f => f.id) }) }, 60000);
      setSuccess(true);
    } catch (e) { setError(e instanceof Error ? e.message : 'Email could not be sent.'); }
    finally { busy.current = false; setSending(false); }
  }
  const fieldStyle = { borderWidth: 1, borderColor: theme.surfaceBorder, backgroundColor: theme.surface, color: theme.text, borderRadius: 10, padding: 12 };
  return <LeadPopupSheet visible={visible} title="Send company email" theme={theme} busy={sending} onClose={onClose} footer={!loading && !success ? <Pressable accessibilityRole="button" disabled={sending} onPress={() => void send()} style={{ backgroundColor: theme.primary, padding: 15, alignItems: 'center', borderRadius: 10 }}>{sending ? <ActivityIndicator color="#fff" /> : <Text style={{ color: '#fff', fontWeight: '700' }} fontCategory="content">SEND EMAIL</Text>}</Pressable> : undefined}><WorkflowScrollView contentContainerStyle={{ padding: 18, paddingBottom: 24, gap: 12 }}>
    {loading ? <ActivityIndicator color={theme.primary} /> : success ? <Text style={{ color: theme.success }} fontCategory="content">Email sent successfully.</Text> : <>
      <Text style={{ color: theme.textMuted }} fontCategory="content">To</Text><EmailInput editable={!sending} autoCapitalize="none" accessibilityLabel="Customer email" keyboardType="email-address" value={to} onChangeText={setTo} placeholder="Customer email" placeholderTextColor={theme.textMuted} style={fieldStyle} />
      <Text style={{ color: theme.textMuted }} fontCategory="content">CC (optional)</Text><EmailInput editable={!sending} autoCapitalize="none" accessibilityLabel="CC" keyboardType="email-address" value={cc} onChangeText={setCc} style={fieldStyle} />
      <Text style={{ color: theme.textMuted }} fontCategory="content">Project</Text><ScrollView horizontal>{catalog?.projects.map(p => <Pressable disabled={sending} key={p.id} onPress={() => { setProject(p.id); setSelected([]); const activeTemplate = templates.find(t => t.key === templateKey); if (activeTemplate) useTemplate(activeTemplate, p.name); }} style={{ padding: 10, backgroundColor: project === p.id ? theme.primary : theme.surface, marginRight: 8, borderRadius: 8 }}><Text style={{ color: project === p.id ? '#fff' : theme.text }} fontCategory="content">{p.name}</Text></Pressable>)}</ScrollView>
      <Text style={{ color: theme.textMuted }} fontCategory="content">Email template (optional)</Text><ScrollView horizontal>{templates.map(t => <Pressable disabled={sending} key={t.key} onPress={() => useTemplate(t)} style={{ padding: 10, backgroundColor: theme.surface, marginRight: 8, borderRadius: 8 }}><Text style={{ color: theme.text }} fontCategory="content">{t.name}</Text></Pressable>)}</ScrollView>
      <Text style={{ color: theme.textMuted }} fontCategory="content">Subject</Text><EmailInput editable={!sending} accessibilityLabel="Subject" maxLength={200} value={subject} onChangeText={setSubject} style={fieldStyle} />
      <Text style={{ color: theme.textMuted }} fontCategory="content">Message</Text><EmailInput editable={!sending} accessibilityLabel="Message" multiline maxLength={20000} value={message} onChangeText={setMessage} style={[fieldStyle, { minHeight: 160, textAlignVertical: 'top' }]} />
      <Text style={{ color: theme.textMuted }} fontCategory="content">Project files and cloud links</Text>{files.map(f => <Pressable disabled={sending} key={f.id} onPress={() => setSelected(ids => ids.includes(f.id) ? ids.filter(id => id !== f.id) : [...ids, f.id])} style={{ padding: 12, backgroundColor: theme.surface, borderRadius: 8 }}><Text style={{ color: theme.text }} fontCategory="content">{selected.includes(f.id) ? '☑' : '☐'} {f.name}</Text><Text style={{ color: theme.textMuted }} fontCategory="content">{f.external_url ? 'Cloud link in message' : `${(f.size / 1024 / 1024).toFixed(1)} MB attachment`}</Text></Pressable>)}
    </>}{!!error && <Text style={{ color: theme.danger }} fontCategory="content">{error}</Text>}
  </WorkflowScrollView></LeadPopupSheet>;
}

function EmailInput(props: TextInputProps) {
  const field = useRef<View>(null);
  const focusField = useWorkflowFieldFocus();
  return <View ref={field} collapsable={false}><TextInput {...props} onFocus={event => { focusField(field.current); props.onFocus?.(event); }} style={[props.style, { fontWeight: '500' }]} fontCategory="input" /></View>;
}
