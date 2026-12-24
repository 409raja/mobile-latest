import { Text } from '../font/AppTypography';
import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { EmailComposer } from './EmailComposer';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { ThemeColors } from '../theme/colors';
import { LeadSearchItem } from '../types/lead';
import { formatLeadCreatedTime } from '../services/lead-created-time';

export function LeadSearchDetail({ lead, onBack, onFollowUp, theme }: { lead: LeadSearchItem; onBack: () => void; onFollowUp: () => void; theme: ThemeColors }) {
  const [emailOpen, setEmailOpen] = useState(false);
  const rows = [
    ['Mobile', lead.phone],
    ['Email', lead.email],
    ['Project', lead.project],
    ['Status', lead.status],
    ['Source', lead.source],
    ['Created By', lead.created_by_name || 'Unknown'],
    ['Created On', formatLeadCreatedTime(lead)],
    ['City', lead.city],
    ['Response', [lead.response, lead.sub_response].filter(Boolean).join(' · ')],
    ['Next follow-up', lead.next_followup],
  ].filter((row) => row[1]);

  return (
    <View style={styles.detail}>
      <Pressable onPress={onBack} style={styles.backRow}>
        <Ionicons name="chevron-back" size={20} color={theme.primary} />
        <Text style={[styles.backText, { color: theme.primary }]} fontCategory="content">Search results</Text>
      </Pressable>
      <View style={[styles.identity, { backgroundColor: theme.surfaceRaised, borderColor: theme.surfaceBorder }]}>
        <Text style={[styles.name, { color: theme.text }]} fontCategory="content">{lead.name || 'Unnamed Lead'}</Text>
        <Text style={[styles.id, { color: theme.textMuted }]} fontCategory="content">Lead #{String(lead.id).slice(0, 8)}</Text>
        <View style={styles.actions}>
          {!!lead.phone && <Action icon="call-outline" label="Call" onPress={() => void Linking.openURL(`tel:${lead.phone}`)} theme={theme} />}
          <Action icon="mail-outline" label="Email" onPress={() => setEmailOpen(true)} theme={theme} />
          <Action icon="create-outline" label="Follow Up" onPress={onFollowUp} theme={theme} />
        </View>
      </View>
      <View style={[styles.info, { borderColor: theme.surfaceBorder }]}>
        {rows.map(([label, value], index) => (
          <View key={label} style={[styles.infoRow, index > 0 && { borderTopColor: theme.divider, borderTopWidth: 1 }]}>
            <Text style={[styles.infoLabel, { color: theme.textMuted }]} fontCategory="label">{label}</Text>
            <Text selectable style={[styles.infoValue, { color: theme.text }]} fontCategory="content">{value}</Text>
          </View>
        ))}
      </View>
      {!!lead.remarks && <View style={[styles.remarks, { backgroundColor: theme.surfaceRaised }]}><Text style={[styles.remarksLabel, { color: theme.textMuted }]} fontCategory="input">Remarks</Text><Text style={[styles.remarksText, { color: theme.text }]} fontCategory="input">{lead.remarks}</Text></View>}
      <EmailComposer lead={lead} visible={emailOpen} onClose={() => setEmailOpen(false)} theme={theme} />
    </View>
  );
}

function Action({ icon, label, onPress, theme }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; theme: ThemeColors }) {
  return <Pressable onPress={onPress} style={[styles.action, { backgroundColor: theme.primary }]}><Ionicons name={icon} size={17} color="#FFFFFF" /><Text style={styles.actionText} fontCategory="label">{label}</Text></Pressable>;
}

const styles = StyleSheet.create({
  detail: { paddingTop: 4, paddingBottom: 8 },
  backRow: { alignSelf: 'flex-start', marginBottom: 10, flexDirection: 'row', alignItems: 'center' },
  backText: { fontSize: 14, fontWeight: '600' },
  identity: { padding: 15, borderRadius: 14, borderWidth: 1 },
  name: { fontSize: 19, fontWeight: '700' },
  id: { marginTop: 3, fontSize: 14 },
  actions: { marginTop: 13, flexDirection: 'row', gap: 9 },
  action: { minWidth: 88, height: 38, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 11 },
  actionText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  info: { marginTop: 12, borderRadius: 14, borderWidth: 1, overflow: 'hidden' },
  infoRow: { minHeight: 45, paddingHorizontal: 13, paddingVertical: 9, flexDirection: 'row', alignItems: 'center' },
  infoLabel: { width: 92, fontSize: 12 },
  infoValue: { flex: 1, fontSize: 14, fontWeight: '500' },
  remarks: { marginTop: 12, padding: 13, borderRadius: 13 },
  remarksLabel: { fontSize: 14, fontWeight: '700' },
  remarksText: { marginTop: 6, fontSize: 14, lineHeight: 19 },
});
