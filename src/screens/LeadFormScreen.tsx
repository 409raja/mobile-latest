import { WorkflowScrollView, useWorkflowFieldFocus } from '../components/WorkflowScrollView';
import { AppFeedback, FieldError } from '../components/AppFeedback';
import { Text, TextInput } from '../font/AppTypography';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, SafeAreaView, ScrollView, StyleSheet, TextInputProps, View } from 'react-native';

import { BottomNavigation } from '../components/BottomNavigation';
import { useNestedBack } from '../hooks/useNestedBack';
import { useFontSettings } from '../font/FontSettingsContext';
import { apiFetch } from '../services/api';
import { ThemeColors } from '../theme/colors';
import { AppTab } from '../types/navigation';

type Props = { isDark: boolean; onNavigate: (tab: AppTab) => void; theme: ThemeColors };
type LeadMode = 'In Bound' | 'Out Bound';

const sources = ['99 Acres', 'Magic Bricks', 'Housing', 'IVR', 'Website', 'WalkIn', 'Abhitosh Meta', 'Facebook', 'Google', 'Client Reference', 'Channel Partner', 'ACE CITY', 'Personal Reference', 'Happy Trails'];
const enquiryTypes = ['Cold', 'Warm', 'Hot'] as const;
const titles = ['None', 'Mr.', 'Mrs.', 'Ms.', 'Dr.'] as const;

export function LeadFormScreen({ isDark, onNavigate, theme }: Props) {
  const { size } = useFontSettings();
  const [mode, setMode] = useState<LeadMode>('In Bound');
  const [source, setSource] = useState('');
  const [enquiryType, setEnquiryType] = useState('');
  const [title, setTitle] = useState('None');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [remarks, setRemarks] = useState('');
  const [sourceOpen, setSourceOpen] = useState(false);
  const [sourceSearch, setSourceSearch] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [showValidation, setShowValidation] = useState(false);

  const filteredSources = useMemo(() => { const key = sourceSearch.trim().toLowerCase(); return sources.filter((item) => !key || item.toLowerCase().includes(key)); }, [sourceSearch]);
  const completeFields = [source, enquiryType, name.trim(), phone.trim(), remarks.trim()].filter(Boolean).length;

  useNestedBack(sourceOpen, 'Form', 'source-picker', () => setSourceOpen(false));

  function reset() { setShowValidation(false); setMode('In Bound'); setSource(''); setEnquiryType(''); setTitle('None'); setName(''); setPhone(''); setEmail(''); setRemarks(''); setError(''); }
  function validate() {
    setShowValidation(true);
    const missing: string[] = [];
    if (!source) missing.push('Source'); if (!enquiryType) missing.push('Enquiry Type'); if (!name.trim()) missing.push('Name'); if (!phone.trim()) missing.push('Mobile'); if (!remarks.trim()) missing.push('Remarks');
    if (missing.length) return `Please fill: ${missing.join(', ')}.`;
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 13) return 'Enter a valid mobile number.';
    if (email.trim() && !/^\S+@\S+\.\S+$/.test(email.trim())) return 'Enter a valid email address.';
    return '';
  }
  async function submit() {
    const validation = validate(); setError(validation); setSuccess(''); if (validation) return;
    setSubmitting(true);
    try {
      await apiFetch('/leads', { method: 'POST', body: JSON.stringify({ name: [title === 'None' ? '' : title, name.trim()].filter(Boolean).join(' '), phone: phone.replace(/[^\d+]/g, ''), email: email.trim(), source, enquiry_type: enquiryType, remarks: remarks.trim(), bound_type: mode, status: 'New' }) });
      reset(); setSuccess('Lead saved successfully.');
    } catch (saveError) { setError(saveError instanceof Error ? saveError.message : 'Lead could not be saved.'); }
    finally { setSubmitting(false); }
  }

  return <SafeAreaView style={[styles.safe, { backgroundColor: theme.page }]}><StatusBar style={isDark ? 'light' : 'dark'} /><KeyboardAvoidingView style={[styles.shell, { backgroundColor: theme.background }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <View style={[styles.header, { borderBottomColor: theme.surfaceBorder }]}><View><Text style={[styles.headerTitle, { color: theme.text }, { fontSize: size('header', 22) }]}>Add New Lead</Text><Text style={[styles.headerSubtitle, { color: theme.textMuted }, { fontSize: size('label', 12) }]}>Create a CRM enquiry</Text></View><View style={[styles.progress, { backgroundColor: theme.surface }]}><Text style={[styles.progressText, { color: theme.primary }, { fontSize: size('number', 12) }]}>{completeFields}/5</Text></View></View>
    <WorkflowScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={[styles.modeCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}><Text style={[styles.sectionLabel, { color: theme.textMuted }, { fontSize: size('label', 12) }]}>LEAD TYPE</Text><View style={[styles.segment, { backgroundColor: theme.background }]}>{(['In Bound', 'Out Bound'] as LeadMode[]).map((item) => <Pressable key={item} onPress={() => setMode(item)} style={[styles.segmentButton, mode === item && { backgroundColor: theme.primary }]}><Ionicons name={item === 'In Bound' ? 'arrow-down-circle-outline' : 'arrow-up-circle-outline'} size={17} color={mode === item ? '#FFF' : theme.textMuted} /><Text style={[styles.segmentText, { color: mode === item ? '#FFF' : theme.textMuted }, { fontSize: size('menu', 13) }]}>{item}</Text></Pressable>)}</View></View>

      <View style={[styles.formCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}><SectionTitle icon="information-circle-outline" title="Enquiry Information" theme={theme} />
        <FieldLabel label="Source" required theme={theme} /><Pressable onPress={() => { setSourceSearch(''); setSourceOpen(true); }} style={[styles.select, { backgroundColor: theme.surfaceRaised, borderColor: source ? theme.primary : theme.surfaceBorder }]}><Ionicons name="globe-outline" size={18} color={source ? theme.primary : theme.textMuted} /><Text style={[styles.selectText, { color: source ? theme.text : theme.textMuted }, { fontSize: size('input', 14) }]}>{source || 'Select lead source'}</Text><Ionicons name="chevron-down" size={17} color={theme.textMuted} /></Pressable>
        <FieldLabel label="Enquiry Type" required theme={theme} /><View style={styles.typeRow}>{enquiryTypes.map((item) => { const active = enquiryType === item; const color = item === 'Hot' ? '#F04455' : item === 'Warm' ? '#FF8A22' : '#367CFF'; return <Pressable key={item} onPress={() => setEnquiryType(item)} style={[styles.typeChip, { backgroundColor: active ? `${color}25` : theme.surfaceRaised, borderColor: active ? color : theme.surfaceBorder }]}><View style={[styles.typeDot, { backgroundColor: color }]} /><Text style={[styles.typeText, { color: active ? color : theme.textMuted }, { fontSize: size('label', 12) }]}>{item}</Text>{active && <Ionicons name="checkmark-circle" size={16} color={color} />}</Pressable>; })}</View>
      </View>

      <View style={[styles.formCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}><SectionTitle icon="person-outline" title="Contact Details" theme={theme} />
        <FieldLabel label="Name" required theme={theme} /><View style={styles.nameRow}><View style={[styles.titleBox, { backgroundColor: theme.surfaceRaised, borderColor: showValidation && !name.trim() ? theme.danger : theme.surfaceBorder }]}>{titles.map((item) => item === title && <Text key={item} style={[styles.titleText, { color: theme.text }, { fontSize: size('input', 14) }]}>{item}</Text>)}<Pressable onPress={() => setTitle(titles[(titles.indexOf(title as typeof titles[number]) + 1) % titles.length])}><Ionicons name="chevron-down" size={16} color={theme.textMuted} /></Pressable></View><FormInput value={name} onChangeText={setName} autoCapitalize="words" placeholder="Customer name" placeholderTextColor={theme.textMuted} style={[styles.input, styles.nameInput,  { backgroundColor: theme.surfaceRaised, borderColor: showValidation && !name.trim() ? theme.danger : theme.surfaceBorder, color: theme.text }, { fontWeight: '500' }, { fontSize: size('input', 14) }]} /></View>
        <FieldError theme={theme} message={showValidation && !name.trim() ? 'Customer name is required.' : undefined} /><FieldLabel label="Mobile" required theme={theme} /><View style={styles.phoneRow}><View style={[styles.country, { backgroundColor: theme.surfaceRaised, borderColor: showValidation && (phone.replace(/\D/g, '').length < 10 || phone.replace(/\D/g, '').length > 13) ? theme.danger : theme.surfaceBorder }]}><Text style={[styles.flag, { color: theme.text }]}>🇮🇳</Text><Text style={[styles.countryText, { color: theme.text }, { fontSize: size('input', 12) }]}>+91</Text></View><FormInput value={phone} onChangeText={(value) => setPhone(value.replace(/[^\d\s+-]/g, ''))} keyboardType="phone-pad" maxLength={15} placeholder="Mobile number" placeholderTextColor={theme.textMuted} style={[styles.input, styles.phoneInput, { backgroundColor: theme.surfaceRaised, borderColor: showValidation && (phone.replace(/\D/g, '').length < 10 || phone.replace(/\D/g, '').length > 13) ? theme.danger : theme.surfaceBorder, color: theme.text }, { fontWeight: '500' }, { fontSize: size('input', 14) }]} /></View>
        <FieldError theme={theme} message={showValidation && (phone.replace(/\D/g, '').length < 10 || phone.replace(/\D/g, '').length > 13) ? 'Enter a valid mobile number.' : undefined} /><FieldLabel label="Email" optional theme={theme} /><FormInput value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" placeholder="customer@example.com" placeholderTextColor={theme.textMuted} style={[styles.input, { backgroundColor: theme.surfaceRaised, borderColor: showValidation && email.trim() && !/^\S+@\S+\.\S+$/.test(email.trim()) ? theme.danger : theme.surfaceBorder, color: theme.text }, { fontWeight: '500' }, { fontSize: size('input', 14) }]} />
        <FieldError theme={theme} message={showValidation && email.trim() && !/^\S+@\S+\.\S+$/.test(email.trim()) ? 'Enter a valid email address.' : undefined} /><FieldLabel label="Remarks" required theme={theme} /><FormInput multiline value={remarks} onChangeText={setRemarks} maxLength={1000} placeholder="Add enquiry notes or customer requirement" placeholderTextColor={theme.textMuted} textAlignVertical="top" style={[styles.remarks, { backgroundColor: theme.surfaceRaised, borderColor: showValidation && !remarks.trim() ? theme.danger : theme.surfaceBorder, color: theme.text }, { fontWeight: '500' }, { fontSize: size('input', 14) }]} /><Text style={[styles.counter, { color: theme.textMuted }, { fontSize: size('label', 11) }]}>{remarks.length}/1000</Text>
      </View>
      <FieldError theme={theme} message={showValidation && !remarks.trim() ? 'Remarks are required.' : undefined} />{ !!error && <View style={[styles.message, { backgroundColor: `${theme.danger}18` }]}><Ionicons name="alert-circle-outline" size={18} color={theme.danger} /><Text style={[styles.messageText, { color: theme.danger }, { fontSize: size('content', 12) }]}>{error}</Text></View>}
      {!!success && <AppFeedback compact kind="success" theme={theme} message={success} onAction={() => setSuccess('')} actionLabel="Continue" />}
      <View style={styles.buttons}><Pressable disabled={submitting} onPress={reset} style={[styles.reset, { borderColor: theme.surfaceBorder }]}><Ionicons name="refresh-outline" size={18} color={theme.textMuted} /><Text style={[styles.resetText, { color: theme.textMuted }, { fontSize: size('label', 14) }]}>Reset</Text></Pressable><Pressable disabled={submitting} onPress={() => void submit()} style={[styles.save, { backgroundColor: theme.primary, opacity: submitting ? 0.7 : 1 }]}>{submitting ? <ActivityIndicator color="#FFF" /> : <><Ionicons name="save-outline" size={19} color="#FFF" /><Text style={[styles.saveText, { fontSize: size('label', 14) }]}>Save Lead</Text></>}</Pressable></View>
    </WorkflowScrollView>
    <BottomNavigation activeTab="Form" onSelect={onNavigate} theme={theme} />
    <Modal transparent animationType="fade" visible={sourceOpen} onRequestClose={() => setSourceOpen(false)}><SafeAreaView style={styles.overlay}><Pressable style={StyleSheet.absoluteFill} onPress={() => setSourceOpen(false)} /><View style={[styles.sourceSheet, { backgroundColor: theme.background, borderColor: theme.surfaceBorder }]}><View style={styles.sheetHead}><View><Text style={[styles.sheetTitle, { color: theme.text }, { fontSize: size('header', 22) }]}>Select Source</Text><Text style={[styles.sheetSubtitle, { color: theme.textMuted }, { fontSize: size('label', 12) }]}>Where did this enquiry come from?</Text></View><Pressable onPress={() => setSourceOpen(false)}><Ionicons name="close" size={24} color={theme.text} /></Pressable></View><View style={[styles.sourceSearch, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}><Ionicons name="search-outline" size={18} color={theme.textMuted} /><FormInput value={sourceSearch} onChangeText={setSourceSearch} placeholder="Search source" placeholderTextColor={theme.textMuted} style={[styles.sourceSearchInput, { color: theme.text }, { fontWeight: '500' }, { fontSize: size('input', 14) }]} /></View><ScrollView contentContainerStyle={styles.sourceList}>{filteredSources.map((item) => <Pressable key={item} onPress={() => { setSource(item); setSourceOpen(false); }} style={[styles.sourceRow, { backgroundColor: source === item ? `${theme.primary}18` : theme.surface, borderColor: source === item ? theme.primary : theme.surfaceBorder }]}><View style={[styles.sourceIcon, { backgroundColor: `${theme.primary}20` }]}><Ionicons name={sourceIcon(item)} size={18} color={theme.primary} /></View><Text style={[styles.sourceName, { color: theme.text }, { fontSize: size('content', 14) }]}>{item}</Text>{source === item && <Ionicons name="checkmark-circle" size={20} color={theme.primary} />}</Pressable>)}</ScrollView></View></SafeAreaView></Modal>
  </KeyboardAvoidingView></SafeAreaView>;
}

function FormInput(props: TextInputProps) {
  const field = useRef<View>(null);
  const focusField = useWorkflowFieldFocus();
  return <View ref={field} collapsable={false} style={{ flex: StyleSheet.flatten(props.style)?.flex }}><TextInput {...props} onFocus={(event) => { focusField(field.current); props.onFocus?.(event); }} /></View>;
}

function FieldLabel({ label, optional, required, theme }: { label: string; optional?: boolean; required?: boolean; theme: ThemeColors }) { const { size } = useFontSettings(); return <View style={styles.fieldLabel}><Text style={[styles.fieldLabelText, { color: theme.text }, { fontSize: size('label', 12) }]}>{label}</Text>{required && <Text style={{ color: theme.danger }}> *</Text>}{optional && <Text style={[styles.optional, { color: theme.textMuted }, { fontSize: size('label', 11) }]}>Optional</Text>}</View>; }
function SectionTitle({ icon, title, theme }: { icon: keyof typeof Ionicons.glyphMap; title: string; theme: ThemeColors }) { const { size } = useFontSettings(); return <View style={styles.sectionTitle}><View style={[styles.sectionIcon, { backgroundColor: `${theme.primary}20` }]}><Ionicons name={icon} size={18} color={theme.primary} /></View><Text style={[styles.sectionTitleText, { color: theme.text }, { fontSize: size('header', 17) }]}>{title}</Text></View>; }
function sourceIcon(source: string): keyof typeof Ionicons.glyphMap { const value = source.toLowerCase(); if (value.includes('facebook')) return 'logo-facebook'; if (value.includes('google')) return 'logo-google'; if (value.includes('ivr')) return 'call-outline'; if (value.includes('walk')) return 'walk-outline'; if (value.includes('reference') || value.includes('partner')) return 'people-outline'; return 'globe-outline'; }

const styles = StyleSheet.create({
  safe: { flex: 1, alignItems: 'center' }, shell: { flex: 1, width: '100%', maxWidth: 520 }, header: { minHeight: 76, paddingVertical: 12, paddingHorizontal: 17, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1 }, headerTitle: { fontSize: 22, fontWeight: '800' }, headerSubtitle: { marginTop: 2, fontSize: 12 }, progress: { width: 42, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: 11 }, progressText: { fontSize: 12, fontWeight: '800' }, content: { flexGrow: 1, padding: 14, paddingBottom: 40, gap: 11 }, modeCard: { padding: 12, borderWidth: 1, borderRadius: 16 }, sectionLabel: { marginBottom: 8, fontSize: 12, fontWeight: '800', letterSpacing: 1 }, segment: { height: 43, padding: 3, flexDirection: 'row', borderRadius: 12 }, segmentButton: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderRadius: 10 }, segmentText: { fontSize: 13, fontWeight: '700' },
  formCard: { padding: 14, borderWidth: 1, borderRadius: 17 }, sectionTitle: { marginBottom: 13, flexWrap: 'wrap', flexDirection: 'row', alignItems: 'center', gap: 9 }, sectionIcon: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 11 }, sectionTitleText: { flex: 1, fontSize: 17, fontWeight: '800' }, fieldLabel: { marginTop: 11, marginBottom: 6, flexDirection: 'row', alignItems: 'center' }, fieldLabelText: { fontSize: 12, fontWeight: '700' }, optional: { marginLeft: 'auto', fontSize: 11 }, select: { minHeight: 50, paddingVertical: 12, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 12 }, selectText: { flex: 1, fontSize: 14, fontWeight: '500' }, typeRow: { flexDirection: 'row', gap: 7 }, typeChip: { flex: 1, minHeight: 44, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, borderWidth: 1, borderRadius: 11 }, typeDot: { width: 7, height: 7, borderRadius: 4 }, typeText: { fontSize: 12, fontWeight: '700' },
  nameRow: { flexDirection: 'row', gap: 7 }, titleBox: { width: 80, minHeight: 50, paddingHorizontal: 9, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderRadius: 12 }, titleText: { fontSize: 14, fontWeight: '600' }, input: { minHeight: 50, paddingVertical: 12, paddingHorizontal: 12, borderWidth: 1, borderRadius: 12, fontSize: 14, fontWeight: '500', outlineColor: 'transparent', outlineStyle: 'solid', outlineWidth: 0 }, nameInput: { flex: 1 }, phoneRow: { flexDirection: 'row', gap: 7 }, country: { width: 88, minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, borderWidth: 1, borderRadius: 12 }, flag: { fontSize: 15 }, countryText: { fontSize: 12, fontWeight: '700' }, phoneInput: { flex: 1 }, remarks: { minHeight: 110, padding: 12, borderWidth: 1, borderRadius: 12, fontSize: 14, fontWeight: '500', outlineColor: 'transparent', outlineStyle: 'solid', outlineWidth: 0 }, counter: { marginTop: 4, alignSelf: 'flex-end', fontSize: 11 }, message: { padding: 11, flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12 }, messageText: { flex: 1, fontSize: 12, lineHeight: 18 }, buttons: { flexDirection: 'row', gap: 9 }, reset: { width: 105, height: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1, borderRadius: 12 }, resetText: { fontSize: 14, fontWeight: '700' }, save: { flex: 1, height: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderRadius: 12 }, saveText: { color: '#FFF', fontSize: 14, fontWeight: '800' },
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#00000080' }, sourceSheet: { height: '72%', width: '100%', maxWidth: 520, alignSelf: 'center', padding: 16, borderTopLeftRadius: 23, borderTopRightRadius: 23, borderWidth: 1 }, sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, sheetTitle: { fontSize: 22, fontWeight: '800' }, sheetSubtitle: { marginTop: 3, fontSize: 12 }, sourceSearch: { height: 50, marginVertical: 12, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 12 }, sourceSearchInput: { flex: 1, height: '100%', fontSize: 14, fontWeight: '500', borderWidth: 0, outlineColor: 'transparent', outlineStyle: 'solid', outlineWidth: 0 }, sourceList: { gap: 7, paddingBottom: 15 }, sourceRow: { minHeight: 51, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 9, borderWidth: 1, borderRadius: 13 }, sourceIcon: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 10 }, sourceName: { flex: 1, fontSize: 14, fontWeight: '600' },
});
