import { Text, TextInput } from '../font/AppTypography';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useEmployeePermissions } from './EmployeePermissions';
import { apiFetch } from '../services/api';
import { ThemeColors } from '../theme/colors';
export function FollowupDeleteButton({ leadId, followupId, theme, onDeleted }: { leadId: string; followupId: string; theme: ThemeColors; onDeleted: () => void }) {
  const access = useEmployeePermissions();
  const [open, setOpen] = useState(false), [reason, setReason] = useState(''), [error, setError] = useState(''), [saving, setSaving] = useState(false);
  if (!access.right('deleteFollowups')) return null;
  async function remove() {
    setSaving(true); setError('');
    try { await apiFetch(`/leads/${leadId}/follow-ups/${followupId}`, { method: 'DELETE', body: JSON.stringify({ reason: reason.trim() }) }); onDeleted(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Unable to delete follow-up'); }
    finally { setSaving(false); }
  }
  return <View style={{ gap: 8, marginTop: 12 }}>{!open ? <Pressable onPress={() => setOpen(true)}><Text style={{ color: theme.danger }} fontCategory="content">Delete follow-up</Text></Pressable> : <><Text style={{ color: theme.textMuted }} fontCategory="content">Removes this history entry. Lead status stays unchanged; an audit copy is retained.</Text><TextInput accessibilityLabel="Deletion reason" placeholder="Reason for deleting" placeholderTextColor={theme.textMuted} value={reason} onChangeText={setReason} style={[{ color: theme.text, borderColor: theme.surfaceBorder, borderWidth: 1, padding: 10 }, { fontWeight: '500' }]} fontCategory="input" /><Pressable disabled={saving || reason.trim().length < 3} onPress={() => void remove()}><Text style={{ color: theme.danger }} fontCategory="content">{saving ? 'Deleting…' : 'Confirm delete'}</Text></Pressable><Pressable disabled={saving} onPress={() => setOpen(false)}><Text style={{ color: theme.primary }} fontCategory="content">Cancel</Text></Pressable>{!!error && <Text style={{ color: theme.danger }} fontCategory="content">{error}</Text>}</>}</View>;
}
