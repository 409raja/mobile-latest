import { LeadPopupSheet } from './LeadPopupSheet';
import { Text, TextInput } from '../font/AppTypography';
import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useNestedBack } from '../hooks/useNestedBack';
import { apiFetch } from '../services/api';
import { ThemeColors } from '../theme/colors';
import { LeadSearchItem } from '../types/lead';
import { AppTab } from '../types/navigation';

function customerFields(lead: LeadSearchItem) {
  const parts = (lead.name || '').trim().split(/\s+/).filter(Boolean);
  const title = /^(mr\.?|mrs\.?|ms\.?|dr\.?)$/i.test(parts[0] || '') ? parts.shift()! : '';
  const salutation = title ? title.charAt(0).toUpperCase() + title.slice(1).toLowerCase().replace(/\.?$/, '.') : '';
  return { salutation, first_name: parts.shift() || '', last_name: parts.join(' '), phone2: lead.phone2 || '', phone3: lead.phone3 || '', email: lead.email || '', alternate_email: lead.alternate_email || '', dob: lead.dob || '', anniversary: lead.anniversary || '' };
}

export function CustomerDetailsEditor({ lead, theme, backTab, onUpdated }: { lead: LeadSearchItem; theme: ThemeColors; backTab: AppTab; onUpdated: (lead: LeadSearchItem) => void }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(() => customerFields(lead));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useNestedBack(open, backTab, `edit-customer-${lead.id}`, () => { if (!saving) setOpen(false); });
  function show() { setDraft(customerFields(lead)); setError(''); setOpen(true); }
  async function save() {
    if (saving) return;
    if (!draft.first_name.trim()) { setError('Enter first name.'); return; }
    for (const [label, value] of [['DOB', draft.dob], ['Anniversary', draft.anniversary]]) {
      if (value && (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(new Date(value).getTime()) || new Date(value).toISOString().slice(0, 10) !== value)) { setError(`${label}: use a valid date in YYYY-MM-DD format.`); return; }
    }
    setSaving(true); setError('');
    const body = { name: [draft.salutation, draft.first_name.trim(), draft.last_name.trim()].filter(Boolean).join(' '), phone2: draft.phone2.trim(), phone3: draft.phone3.trim(), email: draft.email.trim(), alternate_email: draft.alternate_email.trim(), dob: draft.dob, anniversary: draft.anniversary };
    try {
      await apiFetch(`/leads/${lead.id}`, { method: 'PATCH', body: JSON.stringify(body) });
      onUpdated({ ...lead, ...body }); setOpen(false);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Customer update failed.'); }
    finally { setSaving(false); }
  }
  const field = (label: string, key: Exclude<keyof typeof draft, 'salutation'>, keyboardType: 'default' | 'phone-pad' | 'email-address' = 'default', placeholder?: string) => <View style={styles.field}><Text style={[styles.label, { color: theme.text }]} fontCategory="label">{label}</Text><TextInput accessibilityLabel={label} editable={!saving} value={draft[key]} keyboardType={keyboardType} autoCapitalize={keyboardType === 'email-address' ? 'none' : 'sentences'} placeholder={placeholder} placeholderTextColor={theme.textMuted} onChangeText={value => setDraft(current => ({ ...current, [key]: value }))} style={[styles.input, { backgroundColor: theme.background, borderColor: theme.surfaceBorder, color: theme.text }, { fontWeight: '500' }]} fontCategory="input" /></View>;
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel="Edit customer details" onPress={show} style={[styles.edit, { backgroundColor: theme.surface }]}><Ionicons name="pencil" size={19} color={theme.primary} /></Pressable>
    <LeadPopupSheet visible={open} title="Customer Details" theme={theme} busy={saving} onClose={() => setOpen(false)} footer={<Pressable accessibilityRole="button" accessibilityLabel="Update customer" disabled={saving} onPress={() => void save()} style={[styles.save, { backgroundColor: theme.primary, opacity: saving ? 0.7 : 1 }]}>{saving ? <ActivityIndicator color="#FFF" /> : <Text style={styles.saveText} fontCategory="label">UPDATE</Text>}</Pressable>}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled"><Text style={[styles.label, { color: theme.text }]} fontCategory="label">Salutation</Text><View style={styles.titles}>{['', 'Mr.', 'Mrs.', 'Ms.', 'Dr.'].map(title => <Pressable key={title} accessibilityRole="radio" accessibilityState={{ checked: draft.salutation === title }} disabled={saving} onPress={() => setDraft(current => ({ ...current, salutation: title }))} style={[styles.titleOption, { backgroundColor: draft.salutation === title ? theme.primarySoft : theme.surface, borderColor: draft.salutation === title ? theme.primary : theme.surfaceBorder }]}><Text style={{ color: theme.text }} fontCategory="content">{title || 'None'}</Text></Pressable>)}</View>
        {field('First Name *', 'first_name')}{field('Last Name', 'last_name')}
        {field('Mobile No. 2', 'phone2', 'phone-pad')}{field('Mobile No. 3', 'phone3', 'phone-pad')}
        {field('Email', 'email', 'email-address')}{field('Alternate Email', 'alternate_email', 'email-address')}
        {field('DOB', 'dob', 'default', 'YYYY-MM-DD')}{field('Anniversary', 'anniversary', 'default', 'YYYY-MM-DD')}
        {!!error && <Text style={{ color: theme.danger }} fontCategory="content">{error}</Text>}
      </ScrollView>
    </LeadPopupSheet>
  </>;
}

const styles = StyleSheet.create({
  edit: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  content: { padding: 16, gap: 12 }, field: { gap: 5 }, label: { fontSize: 12, fontWeight: '600' },
  input: { minHeight: 44, borderWidth: 1, borderRadius: 9, paddingHorizontal: 12, fontSize: 14 },
  titles: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, titleOption: { paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, borderRadius: 8 },
  save: { minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 10 }, saveText: { color: '#FFF', fontWeight: '700' },
});
