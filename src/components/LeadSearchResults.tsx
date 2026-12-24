import { AppFeedback, ErrorFeedback } from './AppFeedback';
import { Text } from '../font/AppTypography';
import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { ThemeColors } from '../theme/colors';
import { LeadSearchItem } from '../types/lead';

type LeadSearchResultsProps = {
  error: string;
  hasMore: boolean;
  loading: boolean;
  loadingMore: boolean;
  onLoadMore: () => void;
  onRetry: () => void;
  onClear?: () => void;
  onSelect: (lead: LeadSearchItem) => void;
  query: string;
  results: LeadSearchItem[];
  showAssignment?: boolean;
  theme: ThemeColors;
  total: number;
};

export function LeadSearchResults({ error, hasMore, loading, loadingMore, onLoadMore, onRetry, onClear, onSelect, query, results, showAssignment = false, theme, total }: LeadSearchResultsProps) {
  if (query.trim().length < 2) {
    return <SearchState icon="search-outline" message="Enter at least 2 characters to search leads." theme={theme} />;
  }
  if (loading) return <AppFeedback kind="loading" message="Searching leads..." theme={theme} />;
  if (error) return <ErrorFeedback error={error} theme={theme} onRetry={onRetry} />;
  if (!results.length) return <AppFeedback kind="search" message={'No leads match "' + query.trim() + '". Try different keywords.'} theme={theme} onAction={onClear} />;

  return (
    <View style={styles.results}>
      <Text style={[styles.resultCount, { color: theme.textMuted }]} fontCategory="content">{total} result{total === 1 ? '' : 's'}</Text>
      {results.map((lead) => (
        <Pressable
          key={lead.id}
          onPress={() => onSelect(lead)}
          style={({ pressed }) => [styles.resultCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }, pressed && styles.pressed]}
        >
          <View style={styles.identityRow}>
            <View style={[styles.initials, { backgroundColor: `${theme.primary}18` }]}>
              <Text style={[styles.initialText, { color: theme.primary }]} fontCategory="label">{initials(lead.name)}</Text>
            </View>
            <View style={styles.resultCopy}>
              <Text numberOfLines={1} style={[styles.resultName, { color: theme.text }]} fontCategory="content">{lead.name || 'Unnamed Lead'}</Text>
              {!!lead.phone && <Text numberOfLines={1} style={[styles.resultMeta, { color: theme.textMuted }]} fontCategory="label">{lead.phone}</Text>}
              {!!lead.email && <Text numberOfLines={1} style={[styles.resultMeta, { color: theme.textMuted }]} fontCategory="label">{lead.email}</Text>}
            </View>
            <View style={styles.resultRight}>
              {!!lead.status && <View style={[styles.statusPill, { backgroundColor: `${theme.primary}15` }]}><Text numberOfLines={1} style={[styles.statusText, { color: theme.primary }]} fontCategory="content">{lead.status}</Text></View>}
              <Ionicons name="chevron-forward" size={16} color={theme.textMuted} />
            </View>
          </View>
          <View style={[styles.detailsRow, { borderTopColor: theme.surfaceBorder }]}>
            <View style={styles.detailItem} accessibilityLabel={`Project: ${lead.project || 'No project'}`}>
              <Ionicons name="business-outline" size={14} color={theme.textMuted} />
              <Text numberOfLines={2} style={[styles.detailText, { color: theme.textMuted }]} fontCategory="label">{lead.project || 'No project'}</Text>
            </View>
            {showAssignment && <View style={styles.detailItem} accessibilityLabel={`Assigned to: ${employeeLabel(lead)}`}>
              <Ionicons name="person-outline" size={14} color={theme.textMuted} />
              <Text numberOfLines={2} style={[styles.detailText, { color: theme.textMuted }]} fontCategory="label">{employeeLabel(lead)}</Text>
            </View>}
            {showAssignment && !!lead.source && <View style={[styles.sourcePill, { backgroundColor: theme.surfaceRaised }]} accessibilityLabel={`Source: ${lead.source}`}>
              <Text numberOfLines={1} style={[styles.sourceText, { color: theme.textMuted }]} fontCategory="label">{lead.source}</Text>
            </View>}
          </View>
        </Pressable>
      ))}
      {hasMore && (
        <Pressable disabled={loadingMore} onPress={onLoadMore} style={[styles.loadMore, { borderColor: theme.surfaceBorder }]}>
          {loadingMore ? <ActivityIndicator color={theme.primary} size="small" /> : <Text style={[styles.loadMoreText, { color: theme.primary }]} fontCategory="content">Load more</Text>}
        </Pressable>
      )}
    </View>
  );
}

function SearchState({ icon, message, theme }: { icon: keyof typeof Ionicons.glyphMap; message: string; theme: ThemeColors }) {
  return <View style={styles.state}><Ionicons name={icon} size={30} color={theme.textMuted} /><Text style={[styles.stateText, { color: theme.textMuted }]} fontCategory="content">{message}</Text></View>;
}

function initials(name?: string) {
  return String(name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
}

function employeeLabel(lead: LeadSearchItem) {
  const name = String(lead.assigned_to_name || '').trim();
  if (name && !/^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(name)) return name;
  return lead.assigned_to ? 'Employee unavailable' : 'Unassigned';
}

const styles = StyleSheet.create({
  state: { minHeight: 150, padding: 20, alignItems: 'center', justifyContent: 'center', gap: 10 },
  stateText: { textAlign: 'center', fontSize: 14, lineHeight: 19 },
  retryButton: { marginTop: 3, paddingHorizontal: 18, paddingVertical: 8, borderRadius: 10 },
  retryText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  results: { paddingTop: 12, gap: 8 },
  resultCount: { marginBottom: 2, fontSize: 14 },
  resultCard: { padding: 12, borderRadius: 14, borderWidth: 1 },
  pressed: { opacity: 0.82, transform: [{ scale: 0.995 }] },
  identityRow: { flexDirection: 'row', alignItems: 'center', minWidth: 0 },
  initials: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 13 },
  initialText: { fontSize: 13, fontWeight: '800' },
  resultCopy: { flex: 1, minWidth: 0, marginLeft: 10 },
  resultName: { fontSize: 14, fontWeight: '700' },
  resultMeta: { marginTop: 3, fontSize: 12 },
  resultRight: { maxWidth: 104, marginLeft: 8, flexDirection: 'row', alignItems: 'center', gap: 3 },
  statusPill: { maxWidth: 80, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  statusText: { fontSize: 11, fontWeight: '700' },
  detailsRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 10, paddingTop: 9, borderTopWidth: StyleSheet.hairlineWidth },
  detailItem: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1, maxWidth: '45%' },
  detailText: { fontSize: 11, flexShrink: 1 },
  sourcePill: { marginLeft: 'auto', maxWidth: 95, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 7 },
  sourceText: { fontSize: 10, fontWeight: '600' },
  loadMore: { height: 42, marginTop: 3, alignItems: 'center', justifyContent: 'center', borderRadius: 11, borderWidth: 1 },
  loadMoreText: { fontSize: 14, fontWeight: '700' },
});
