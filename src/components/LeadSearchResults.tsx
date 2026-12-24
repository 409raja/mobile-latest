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
  theme: ThemeColors;
  total: number;
};

export function LeadSearchResults({ error, hasMore, loading, loadingMore, onLoadMore, onRetry, onClear, onSelect, query, results, theme, total }: LeadSearchResultsProps) {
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
          style={({ pressed }) => [styles.resultCard, { backgroundColor: theme.surfaceRaised, borderColor: theme.surfaceBorder }, pressed && styles.pressed]}
        >
          <View style={[styles.initials, { backgroundColor: `${theme.primary}20` }]}>
            <Text style={[styles.initialText, { color: theme.primary }]} fontCategory="label">{initials(lead.name)}</Text>
          </View>
          <View style={styles.resultCopy}>
            <Text numberOfLines={1} style={[styles.resultName, { color: theme.text }]} fontCategory="content">{lead.name || 'Unnamed Lead'}</Text>
            {!!lead.phone && <Text numberOfLines={1} style={[styles.resultMeta, { color: theme.textMuted }]} fontCategory="label">{lead.phone}</Text>}
            <Text numberOfLines={1} style={[styles.resultMeta, { color: theme.textMuted }]} fontCategory="label">{[lead.project, lead.email].filter(Boolean).join(' · ') || 'No project or email'}</Text>
          </View>
          <View style={styles.resultRight}>
            {!!lead.status && <View style={[styles.statusPill, { backgroundColor: `${theme.primary}18` }]}><Text numberOfLines={1} style={[styles.statusText, { color: theme.primary }]} fontCategory="content">{lead.status}</Text></View>}
            <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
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

const styles = StyleSheet.create({
  state: { minHeight: 150, padding: 20, alignItems: 'center', justifyContent: 'center', gap: 10 },
  stateText: { textAlign: 'center', fontSize: 14, lineHeight: 19 },
  retryButton: { marginTop: 3, paddingHorizontal: 18, paddingVertical: 8, borderRadius: 10 },
  retryText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  results: { paddingTop: 12, gap: 8 },
  resultCount: { marginBottom: 2, fontSize: 14 },
  resultCard: { minHeight: 70, padding: 10, flexDirection: 'row', alignItems: 'center', borderRadius: 13, borderWidth: 1 },
  pressed: { opacity: 0.82, transform: [{ scale: 0.995 }] },
  initials: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 20 },
  initialText: { fontSize: 13, fontWeight: '800' },
  resultCopy: { flex: 1, minWidth: 0, marginLeft: 10 },
  resultName: { fontSize: 14, fontWeight: '700' },
  resultMeta: { marginTop: 3, fontSize: 12 },
  resultRight: { maxWidth: 82, marginLeft: 7, alignItems: 'flex-end', gap: 7 },
  statusPill: { maxWidth: 80, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 9 },
  statusText: { fontSize: 14, fontWeight: '700' },
  loadMore: { height: 42, marginTop: 3, alignItems: 'center', justifyContent: 'center', borderRadius: 11, borderWidth: 1 },
  loadMoreText: { fontSize: 14, fontWeight: '700' },
});
