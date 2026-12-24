import { KycLeadStatus } from '../services/booking-kyc';
import { BookingKycWizard } from '../components/BookingKycWizard';
import { Select } from '../components/NativePage';
import { AppFeedback, ErrorFeedback } from '../components/AppFeedback';
import { Text, TextInput } from '../font/AppTypography';
import { EmailComposer } from '../components/EmailComposer';
import { useEmployeePermissions } from '../components/EmployeePermissions';
import { WorkflowScrollView } from '../components/WorkflowScrollView';
import { formatLeadReceivedTime } from '../services/lead-received-time';
import { nextFollowUpLead } from '../services/next-followup';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Linking, Modal, Platform, Pressable, RefreshControl, SafeAreaView, ScrollView, StyleSheet, View,  } from 'react-native';

import { DashboardCalendar } from '../components/DashboardCalendar';
import { BottomNavigation } from '../components/BottomNavigation';
import { LeadWorkflowDetail } from '../components/LeadWorkflowDetail';
import { WhatsAppComposer } from '../components/WhatsAppComposer';
import { useNestedBack } from '../hooks/useNestedBack';
import { useFontSettings } from '../font/FontSettingsContext';
import { apiFetch } from '../services/api';
import { StoredUser } from '../services/session';
import { ThemeColors } from '../theme/colors';
import { GetNewNumberResponse, LeadMetric, LeadSearchItem, LeadSearchResponse } from '../types/lead';
import { AppTab } from '../types/navigation';

type LeadListScreenProps = {
  activeTab: AppTab;
  isDark: boolean;
  metric: LeadMetric;
  onNavigate: (tab: AppTab) => void;
  theme: ThemeColors;
  user: StoredUser | null;
};

const metricConfig: Record<LeadMetric, { title: string; subtitle: string; color: string }> = {
  new: { title: 'New Leads', subtitle: 'New leads received today', color: '#367CFF' },
  newPending: { title: 'New Pending', subtitle: 'Older new leads awaiting first action', color: '#FF7417' },
  pending: { title: 'Pending Leads', subtitle: 'Overdue leads requiring follow-up', color: '#7A35E8' },
  today: { title: "Today's Follow-ups", subtitle: 'Leads scheduled for follow-up today', color: '#18B985' },
  future: { title: 'Future Follow-ups', subtitle: 'Leads scheduled after today', color: '#12B7B1' },
  dump: { title: 'Dump Leads', subtitle: 'Closed or discarded lead enquiries', color: '#F23645' },
  success: { title: 'Successful Leads', subtitle: 'Successful, booked or converted leads', color: '#55B63C' },
  getNewNumber: { title: 'Outbound', subtitle: 'Your currently allocated outbound lead', color: '#8B3DEA' },
};

export function LeadListScreen({ activeTab, isDark, metric, onNavigate, theme, user }: LeadListScreenProps) {
  const { size } = useFontSettings();
  const config = metricConfig[metric];
  const [propertyType, setPropertyType] = useState('');
  const remarkProperty = metric === 'new' || metric === 'newPending' ? propertyType : '';
  const completedFollowups = useRef(new Set<string>());
  const nextRequest = useRef(0);
  const [rows, setRows] = useState<LeadSearchItem[]>([]);
  const [kycStatuses, setKycStatuses] = useState<Record<string, KycLeadStatus>>({});
  const [kycStatusReload, setKycStatusReload] = useState(0);
  const [kycStatusError, setKycStatusError] = useState('');
  useEffect(() => {
    if (metric !== 'success' || !rows.length) return;
    let active = true; setKycStatusError(''); setKycStatuses({});
    const requests: Promise<{ rows: KycLeadStatus[] }>[] = [];
    for (let i = 0; i < rows.length; i += 100) requests.push(apiFetch(`/booking-kyc/lead-statuses?${new URLSearchParams({ lead_ids: rows.slice(i, i + 100).map(lead => lead.id).join(',') })}`));
    Promise.all(requests).then(results => { if (active) setKycStatuses(Object.fromEntries(results.flatMap(result => result.rows).map(row => [row.lead_id, row]))); }).catch(e => { if (active) setKycStatusError(e.message || 'Could not verify approval'); });
    return () => { active = false; };
  }, [metric, rows, kycStatusReload]);
  const [selectedLead, setSelectedLead] = useState<LeadSearchItem | null>(null);
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [futureDate, setFutureDate] = useState<Date | null>(null);
  const [dateFilterOpen, setDateFilterOpen] = useState(false);
  const listRequest = useRef(0);
  const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1); tomorrow.setHours(0, 0, 0, 0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [saveMessage, setSaveMessage] = useState('');
  const [emailLead, setEmailLead] = useState<LeadSearchItem | null>(null);
  const [whatsAppLead, setWhatsAppLead] = useState<LeadSearchItem | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [latestFollowups, setLatestFollowups] = useState<Record<string, CardFollowup | null>>({});

  const openLead = useCallback((lead: LeadSearchItem) => {
    setSelectedLead(lead);
    if (Platform.OS === 'web') {
      globalThis.history?.pushState(
        { ...(globalThis.history.state || {}), crmMobileNative: true, tab: 'Leads', leadDetail: true },
        '',
        globalThis.location?.href,
      );
    }
  }, []);

  const closeLead = useCallback(() => {
    nextRequest.current++;
    if (Platform.OS === 'web' && globalThis.history?.state?.leadDetail) {
      globalThis.history.back();
      return;
    }
    setSelectedLead(null);
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web') {
      const handlePopState = (event: PopStateEvent) => {
        const snapshot = event.state as { leadDetail?: boolean; tab?: AppTab } | null;
        if (snapshot?.tab === 'Leads' && !snapshot.leadDetail) { nextRequest.current++; setSelectedLead(null); }
      };
      globalThis.addEventListener('popstate', handlePopState);
      return () => globalThis.removeEventListener('popstate', handlePopState);
    }

    if (!selectedLead) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      nextRequest.current++;
      setSelectedLead(null);
      return true;
    });
    return () => subscription.remove();
  }, [selectedLead]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query.trim()), 300);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (!saveMessage) return;
    const timer = setTimeout(() => setSaveMessage(''), 3500);
    return () => clearTimeout(timer);
  }, [saveMessage]);

  const fetchPage = useCallback(async (targetPage: number, append = false, refresh = false) => {
    const requestId = ++listRequest.current;
    if (append) setLoadingMore(true);
    else if (refresh) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      if (metric === 'getNewNumber') {
        const data = await apiFetch<GetNewNumberResponse>('/leads/get-new-number', { method: 'POST' });
        if (!data.lead || data.status === 'empty') {
          setRows([]);
          setTotal(0);
          setError(data.message || 'No dump leads are available for outbound calling.');
          return;
        }
        setRows([data.lead]);
        openLead(data.lead);
        setPage(1);
        setTotal(1);
        setTotalPages(1);
        return;
      }
      const params = new URLSearchParams({
        ...(metric === 'success' ? { dashboardMetric: 'booking' } : { statusMetric: metric }),
        scope: 'own',
        page: String(targetPage),
        limit: '20',
      });
      if (debouncedQuery) params.set('keyword', debouncedQuery);
      if (remarkProperty) params.set('remarkProperty', remarkProperty);
      if (metric === 'future' && futureDate) {
        const key = [futureDate.getFullYear(), String(futureDate.getMonth() + 1).padStart(2, '0'), String(futureDate.getDate()).padStart(2, '0')].join('-');
        params.set('nextFrom', key); params.set('nextTo', key);
      }
      const data = await apiFetch<LeadSearchResponse>(`/leads?${params.toString()}`);
      if (requestId !== listRequest.current) return;
      const nextRows = Array.isArray(data.rows) ? data.rows : [];
      setRows((current) => append ? [...current, ...nextRows.filter((lead) => !current.some((item) => item.id === lead.id))] : nextRows);
      setPage(data.pagination?.page || targetPage);
      setTotal(data.pagination?.total || 0);
      setTotalPages(data.pagination?.totalPages || 1);
    } catch (listError) {
      if (!append) setRows([]);
      setError(listError instanceof Error ? listError.message : 'Leads could not be loaded.');
    } finally {
      setLoading(false);
      setLoadingMore(false);
      setRefreshing(false);
    }
  }, [debouncedQuery, metric, openLead, futureDate, remarkProperty]);

  useEffect(() => {
    completedFollowups.current.clear();
  }, [metric, debouncedQuery, futureDate, remarkProperty]);

  useEffect(() => {
    void fetchPage(1);
  }, [fetchPage, reloadKey]);

  useEffect(() => {
    if (metric === 'getNewNumber' || !rows.length) return;
    const missing = rows.filter((lead) => !(lead.id in latestFollowups));
    if (!missing.length) return;
    let cancelled = false;
    void Promise.all(missing.map(async (lead) => {
      try {
        const items = await apiFetch<CardFollowup[]>(`/leads/${lead.id}/follow-ups`);
        const history = Array.isArray(items) ? items : [];
        const last = [...history].sort((a, b) => historyTime(b) - historyTime(a))[0];
        const lastVisit = [...history].filter(isSiteVisitIndicator).sort((a, b) => historyTime(b) - historyTime(a))[0];
        const latest = last ? { ...last, hasHistoricalSiteVisit: history.some(isSiteVisitIndicator), historicalSiteVisitType: lastVisit ? siteVisitIndicatorType(lastVisit) : undefined } : null;
        return [lead.id, latest] as const;
      } catch { return [lead.id, null] as const; }
    })).then((entries) => { if (!cancelled) setLatestFollowups((current) => ({ ...current, ...Object.fromEntries(entries) })); });
    return () => { cancelled = true; };
  }, [latestFollowups, metric, rows]);

  if (selectedLead) {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.page }]}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <View style={[styles.shell, { backgroundColor: theme.background }]}>
          <View style={[styles.header, { borderBottomColor: theme.surfaceBorder }]}>
            <Pressable hitSlop={10} onPress={closeLead}><Ionicons name="chevron-back" size={27} color={theme.text} /></Pressable>
            <Text style={[styles.headerTitle, { color: theme.text }]} fontCategory="header">Lead Details</Text>
            <View style={styles.headerSpacer} />
          </View>
          {!!saveMessage && <View style={[styles.saveBanner, { backgroundColor: `${theme.success}20`, borderColor: `${theme.success}55` }]}><Ionicons name="checkmark-circle" size={18} color={theme.success} /><Text style={[styles.saveBannerText, { color: theme.success }]} fontCategory="content">{saveMessage}</Text></View>}
          <WorkflowScrollView contentContainerStyle={styles.detailContent} keyboardShouldPersistTaps="handled">
            <LeadWorkflowDetail
              key={selectedLead.id}
              hideHistory={metric === 'getNewNumber'}
              lead={selectedLead}
              onBack={() => { closeLead(); setReloadKey((current) => current + 1); }}
              onSaved={async (updated, savedAction) => {
                if (savedAction === 'requirement') {
                  setRows((current) => current.map((item) => item.id === updated.id ? updated : item));
                  setSelectedLead(updated);
                  return;
                }
                setSaveMessage(savedAction === 'transfer' ? 'Lead transferred successfully.' : savedAction === 'success' ? 'Lead marked successful.' : savedAction === 'dump' ? 'Lead moved to Dump.' : 'Follow-up saved successfully.');
                const requestId = ++nextRequest.current;
                if (metric === 'getNewNumber') {
                  setLoading(true);
                  await apiFetch<GetNewNumberResponse>('/leads/get-new-number', { method: 'POST' })
                    .then((data) => {
                      if (requestId !== nextRequest.current) return;
                      if (!data.lead || data.status === 'empty') {
                        setRows([]);
                        closeLead();
                        setTotal(0);
                        setError(data.message || 'No dump leads are available for outbound calling.');
                        return;
                      }
                      setRows([data.lead]);
                      setSelectedLead(data.lead);
                      setTotal(1);
                      setPage(1);
                      setTotalPages(1);
                      setError('');
                    })
                    .catch((nextError) => {
                      closeLead();
                      setError(nextError instanceof Error ? nextError.message : 'Next outbound lead could not be loaded.');
                    })
                    .finally(() => setLoading(false));
                  return;
                }
                completedFollowups.current.add(String(updated.id));
                setLoading(true);
                await nextFollowUpLead(completedFollowups.current, metric, debouncedQuery, remarkProperty)
                  .then((next) => {
                    if (requestId !== nextRequest.current) return;
                    if (next) {
                      setSelectedLead(next);
                      setRows((current) => [next, ...current.filter(item => item.id !== updated.id && item.id !== next.id)]);
                      setError('');
                    } else {
                      setSaveMessage('Saved successfully. No more leads in this category.');
                      closeLead();
                    }
                    void fetchPage(1, false, true);
                  })
                  .catch(() => setSaveMessage('Saved successfully. Next lead could not be loaded; reopen the lead list to retry.'))
                  .finally(() => setLoading(false));
              }}
              theme={theme}
              user={user}
            />
          </WorkflowScrollView>
          <BottomNavigation activeTab={activeTab} onSelect={onNavigate} theme={theme} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.page }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <View style={[styles.shell, { backgroundColor: theme.background }]}>
        <View style={[styles.header, { borderBottomColor: theme.surfaceBorder }]}>
          <Pressable hitSlop={10} onPress={() => onNavigate('Dashboard')}><Ionicons name="chevron-back" size={27} color={theme.text} /></Pressable>
          <View style={styles.headerCopy}>
            <Text style={[styles.headerTitle, { color: theme.text, fontSize: size('header', 22) }]}>{config.title}</Text>
            <Text style={[styles.headerSubtitle, { color: theme.textMuted, fontSize: size('label', 12) }]}>{config.subtitle}</Text>
          </View>
          <View style={[styles.countBadge, { backgroundColor: `${config.color}20` }]}><Text style={[styles.countText, { color: config.color }]} fontCategory="content">{total}</Text></View>
        </View>
        {!!saveMessage && <View style={[styles.saveBanner, { backgroundColor: `${theme.success}20`, borderColor: `${theme.success}55` }]}><Ionicons name="checkmark-circle" size={18} color={theme.success} /><Text style={[styles.saveBannerText, { color: theme.success }]} fontCategory="content">{saveMessage}</Text></View>}

        {metric !== 'getNewNumber' && <View style={[styles.searchWrap, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
          <Ionicons name="search-outline" size={19} color={theme.textMuted} />
          <TextInput
            onChangeText={setQuery}
            placeholder={`Search within ${config.title.toLowerCase()}`}
            placeholderTextColor={theme.textMuted}
            style={[styles.searchInput, { color: theme.text, fontSize: size('input', 14) }, { fontWeight: '500' }]}
            value={query}
          />
          {!!query && <Pressable onPress={() => setQuery('')}><Ionicons name="close-circle" size={19} color={theme.textMuted} /></Pressable>}
        </View>}

        {(metric === 'new' || metric === 'newPending') && <View style={{ marginHorizontal: 14, marginTop: 10, marginBottom: 8 }}>
          <Select label="Property Type" value={propertyType} onChange={setPropertyType} theme={theme} options={[
            { value: '', label: 'All properties' },
            { value: 'villa', label: 'Villa / Independent House' },
            { value: 'apartment', label: 'Flat / Apartment / Builder Floor / Tower' },
            { value: 'plot', label: 'Plot / Land' },
            { value: 'unclear', label: 'Other / Unclear' },
          ]} />
        </View>}

        {metric === 'future' && <View style={{ marginHorizontal: 14, marginTop: 10, marginBottom: 8, gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Filter future follow-ups by date" onPress={() => setDateFilterOpen(true)} style={{ flex: 1, minHeight: 44, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: theme.surfaceBorder, backgroundColor: theme.surface, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="calendar-outline" size={19} color={theme.primary} /><Text style={{ color: theme.text }} fontCategory="label">{futureDate ? futureDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Filter by follow-up date'}</Text>
            </Pressable>
            {futureDate && <Pressable accessibilityRole="button" accessibilityLabel="Clear date filter" onPress={() => setFutureDate(null)}><Text style={{ color: theme.primary }} fontCategory="label">Clear</Text></Pressable>}
          </View>
          <Text style={{ color: theme.textMuted }} fontCategory="label">{loading || refreshing ? 'Loading count...' : futureDate ? total + ' leads scheduled on this date' : 'All future dates - earliest follow-up first'}</Text>
        </View>}
        <DashboardCalendar visible={dateFilterOpen && metric === 'future'} onClose={() => setDateFilterOpen(false)} onSelect={setFutureDate} selectedDate={futureDate || tomorrow} minDate={tomorrow} title="Follow-up date" subtitle="Select a future date to view leads and count" theme={theme} />

        <ScrollView
          contentContainerStyle={styles.listContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void fetchPage(1, false, true)} tintColor={theme.primary} />}
          showsVerticalScrollIndicator={false}
        >
          {loading ? (
            <AppFeedback kind="loading" theme={theme} message={'Loading ' + config.title.toLowerCase() + '...'} />
          ) : error ? (
            <ErrorFeedback error={error} theme={theme} onRetry={() => setReloadKey(current => current + 1)} />
          ) : !rows.length ? (
            <AppFeedback kind={query.trim() ? 'search' : 'empty'} theme={theme} message={query.trim() ? 'No leads match "' + query.trim() + '". Try different keywords.' : 'No ' + config.title.toLowerCase() + ' found.'} onAction={query.trim() ? () => setQuery('') : undefined} />
          ) : (
            <>
              {rows.map((lead) => metric === 'new' || metric === 'newPending'
                ? <NewLeadCard key={lead.id} lead={lead} latest={latestFollowups[lead.id]} metric={metric} onOpen={() => openLead(lead)} onWhatsApp={() => setWhatsAppLead(lead)} onEmail={() => setEmailLead(lead)} theme={theme} />
                : metric === 'pending' || metric === 'today' || metric === 'future'
                  ? <FollowupLeadCard key={lead.id} lead={lead} latest={latestFollowups[lead.id]} metric={metric} onOpen={() => openLead(lead)} onWhatsApp={() => setWhatsAppLead(lead)} onEmail={() => setEmailLead(lead)} theme={theme} />
                  : metric === 'dump'
                    ? <DumpLeadCard key={lead.id} lead={lead} latest={latestFollowups[lead.id]} theme={theme} />
                    : metric === 'success'
                      ? <SuccessLeadCard key={lead.id} lead={lead} theme={theme} kycStatus={kycStatuses[lead.id]} statusError={kycStatusError} onKycChanged={() => setKycStatusReload(value => value + 1)} />
                : (
                <Pressable
                  key={lead.id}
                  onPress={() => openLead(lead)}
                  style={({ pressed }) => [styles.leadCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }, pressed && styles.pressed]}
                >
                  <View style={[styles.leadAccent, { backgroundColor: config.color }]} />
                  <View style={[styles.initials, { backgroundColor: `${config.color}20` }]}><Text style={[styles.initialText, { color: config.color }]} fontCategory="label">{initials(lead.name)}</Text></View>
                  <View style={styles.leadCopy}>
                    <Text numberOfLines={1} style={[styles.leadName, { color: theme.text, fontSize: size('content', 14) }]}>{lead.name || 'Unnamed Lead'}</Text>
                    <Text numberOfLines={1} style={[styles.leadMeta, { color: theme.textMuted, fontSize: size('label', 12) }]}>{lead.phone || 'No mobile'}{lead.project ? ` · ${lead.project}` : ''}</Text>
                    <Text numberOfLines={1} style={[styles.leadMeta, { color: theme.textMuted }]} fontCategory="label">{lead.email || lead.source || 'No email or source'}</Text>
                  </View>
                  <View style={styles.leadRight}>
                    {metric !== 'getNewNumber' && <FollowupCount lead={lead} theme={theme} color={config.color} suffix />}
                    <Ionicons name="chevron-forward" size={19} color={theme.textMuted} />
                  </View>
                </Pressable>
              ))}
              {page < totalPages && (
                <Pressable disabled={loadingMore} onPress={() => void fetchPage(page + 1, true)} style={[styles.loadMore, { borderColor: theme.surfaceBorder }]}>
                  {loadingMore ? <ActivityIndicator color={theme.primary} /> : <Text style={[styles.loadMoreText, { color: theme.primary }]} fontCategory="content">Load more</Text>}
                </Pressable>
              )}
            </>
          )}
        </ScrollView>
        <BottomNavigation activeTab={activeTab} onSelect={onNavigate} theme={theme} />
        {emailLead && <EmailComposer backTab="Leads" lead={emailLead} onClose={() => setEmailLead(null)} theme={theme} visible /> }
        <WhatsAppComposer backTab="Leads" lead={whatsAppLead} onClose={() => setWhatsAppLead(null)} theme={theme} visible={Boolean(whatsAppLead)} />
      </View>
    </SafeAreaView>
  );
}

function initials(name?: string) {
  return String(name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
}

function NewLeadCard({ lead, latest, metric, onOpen, onWhatsApp, onEmail, theme }: { lead: LeadSearchItem; latest?: CardFollowup | null; metric: 'new' | 'newPending'; onOpen: () => void; onWhatsApp: () => void; onEmail: () => void; theme: ThemeColors }) {
  const emailAllowed = useEmployeePermissions().right('email');
  const { size } = useFontSettings();
  const status = metric === 'new' ? 'New' : 'New Pending';
  const accent = metric === 'new' ? '#367CFF' : '#FF7417';
  const phone = String(lead.phone || '').replace(/[^\d+]/g, '');
  const note = lead.remarks || latest?.note || lead.response || latest?.response || lead.project || 'No requirement details';
  const openUrl = (url: string) => Linking.openURL(url).catch(() => undefined);
  return <Pressable onPress={onOpen} style={({ pressed }) => [styles.newLeadCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }, pressed && styles.pressed]}>
    <View style={[styles.newStatus, { backgroundColor: accent }]}><Text style={styles.newStatusText} fontCategory="content">{status}</Text></View>
    <View style={styles.enquiryRow}><View><Text style={[styles.enquiryLabel, { color: theme.textMuted }]} fontCategory="label">Enq. Date</Text><Text style={[styles.enquiryDate, { color: theme.textMuted }]} fontCategory="label">{formatLeadReceivedTime(lead)}</Text></View></View>
    <View style={styles.identityRow}><Ionicons name="person-outline" size={17} color={theme.text} /><Text numberOfLines={1} style={[styles.newLeadName, { color: theme.text, fontSize: size('content', 15) }]}>{lead.name || 'Unnamed Lead'} {lead.id ? `(#${String(lead.id).slice(0, 5)})` : ''}</Text><View style={styles.sourceRow}><Ionicons name="globe-outline" size={16} color="#35A7FF" /><Text numberOfLines={1} style={[styles.sourceText, { color: theme.text, fontSize: size('label', 13) }]}>{lead.source || 'Unknown'}</Text></View></View>
    <View style={[styles.noteRow, { borderTopColor: theme.divider }]}><Ionicons name="document-text-outline" size={17} color={theme.textMuted} /><Text numberOfLines={2} style={[styles.noteText, { color: theme.text, fontSize: size('content', 14) }]}>{note}</Text></View>
    <View style={[styles.quickBar, { backgroundColor: theme.background }]}>
      <FollowupCount lead={lead} theme={theme} color={accent} />
      <CardAction disabled={!phone} icon="call" color="#238A43" onPress={() => void openUrl(`tel:${phone}`)} />
      <CardAction disabled={!lead.email || !emailAllowed} icon="mail" color="#D63232" onPress={onEmail} />
      <CardAction disabled={!phone} icon="logo-whatsapp" color="#22A447" onPress={onWhatsApp} />
      <CardAction disabled={!phone} icon="chatbubble" color="#286CA7" onPress={() => void openUrl(`sms:${phone}`)} />
      <Ionicons name="chevron-forward" size={20} color={theme.textMuted} />
    </View>
  </Pressable>;
}

type CardFollowup = { response?: string; sub_response?: string; note?: string; next_date?: string; followed_date?: string; created_at?: string; hasHistoricalSiteVisit?: boolean; historicalSiteVisitType?: 'scheduled' | 'done' | '' };
function siteVisitIndicatorType(item: CardFollowup): 'scheduled' | 'done' | '' {
  const normalize = (value?: string) => (value || '').toLowerCase().replace(/[\s_-]+/g, ' ').trim();
  const response = normalize(item.response);
  const subResponse = normalize(item.sub_response);
  if ((response.includes('qualified') && subResponse.includes('coming for site visit'))
    || (response.includes('site visit') && /site visit (scheduled|re scheduled|rescheduled)/.test(subResponse))) return 'scheduled';
  return isSiteVisitIndicator(item) ? 'done' : '';
}
function isSiteVisitIndicator(item: CardFollowup) {
  const normalize = (value?: string) => (value || '').toLowerCase().replace(/[\s_-]+/g, ' ').trim();
  const response = normalize(item.response);
  const subResponse = normalize(item.sub_response);
  const text = `${response} ${subResponse}`;
  return /site ?visit (done|completed)|visit done/.test(text)
    || (text.includes('site visit') && text.includes('done'))
    || (response.includes('qualified') && subResponse.includes('coming for site visit'))
    || (response.includes('site visit') && /site visit (scheduled|re scheduled|rescheduled)/.test(subResponse));
}
function historyTime(item: CardFollowup) { const value = item.created_at || item.followed_date || item.next_date || ''; const time = new Date(value).getTime(); return Number.isNaN(time) ? 0 : time; }

function FollowupLeadCard({ lead, latest, metric, onOpen, onWhatsApp, onEmail, theme }: { lead: LeadSearchItem; latest?: CardFollowup | null; metric: 'pending' | 'today' | 'future'; onOpen: () => void; onWhatsApp: () => void; onEmail: () => void; theme: ThemeColors }) {
  const emailAllowed = useEmployeePermissions().right('email');
  const { size } = useFontSettings();
  const status = metric === 'today' ? 'Today' : metric === 'future' ? 'Future' : 'Pending';
  const accent = '#F2A500';
  const phone = String(lead.phone || '').replace(/[^\d+]/g, '');
  const response = lead.response || latest?.response || '';
  const subResponse = lead.sub_response || latest?.sub_response || '';
  const remark = lead.remarks || latest?.note || lead.enquiry_from || '';
  const activityText = `${response} ${subResponse}`.toLowerCase();
  const showVisit = activityText.includes('site visit') || activityText.includes('meeting') || latest?.hasHistoricalSiteVisit === true;
  const visitColor = (latest?.historicalSiteVisitType || siteVisitIndicatorType(lead)) === 'scheduled' ? '#F5A400' : theme.success;
  const openUrl = (url: string) => Linking.openURL(url).catch(() => undefined);
  return <Pressable onPress={onOpen} style={({ pressed }) => [styles.followupCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }, pressed && styles.pressed]}>
    <View style={[styles.followupStatus, { backgroundColor: accent }]}><Text style={styles.newStatusText} fontCategory="content">{status}</Text></View>
    <View style={styles.followupDates}>
      <DateBlock label="Enq. Date" value={formatLeadReceivedTime(lead)} theme={theme} />
      <DateBlock label="Next followup" value={formatEnquiryDate(lead.next_followup || latest?.next_date)} theme={theme} />
      <DateBlock label="Last followup" value={formatShortDate(latest?.followed_date || latest?.created_at || lead.updated_at || lead.created_at)} theme={theme} />
    </View>
    <View style={styles.followupIdentity}><Ionicons name="person-outline" size={17} color={theme.text} /><Text numberOfLines={1} style={[styles.followupName, { color: theme.text, fontSize: size('content', 16) }]}>{lead.name || 'Unnamed Lead'} {lead.id ? `(#${String(lead.id).slice(0, 5)})` : ''}</Text>{showVisit && <VisitInfoButton lead={lead} theme={theme} color={visitColor} />}<View style={styles.sourceRow}><Ionicons name="globe-outline" size={16} color="#35A7FF" /><Text numberOfLines={1} style={[styles.sourceText, { color: theme.text, fontSize: size('label', 13) }]}>{lead.source || 'Unknown'}</Text></View></View>
    <View style={[styles.followupInfo, { borderTopColor: theme.divider }]}>
      {!!response && <InfoLine icon="document-text-outline" value={response} theme={theme} />}
      {!!subResponse && <InfoLine icon="return-down-forward-outline" value={subResponse} theme={theme} />}
      {!!remark && <InfoLine icon="reader-outline" value={remark} theme={theme} />}
      {!response && !subResponse && !remark && <InfoLine icon="reader-outline" value="No follow-up details" theme={theme} />}
    </View>
    <View style={[styles.quickBar, { backgroundColor: theme.background }]}>
      <FollowupCount lead={lead} theme={theme} color={accent} />
      <CardAction disabled={!phone} icon="call" color="#238A43" onPress={() => void openUrl(`tel:${phone}`)} />
      <CardAction disabled={!lead.email || !emailAllowed} icon="mail" color="#D63232" onPress={onEmail} />
      <CardAction disabled={!phone} icon="logo-whatsapp" color="#22A447" onPress={onWhatsApp} />
      <CardAction disabled={!phone} icon="chatbubble" color="#286CA7" onPress={() => void openUrl(`sms:${phone}`)} />
      <Ionicons name="chevron-forward" size={20} color={theme.textMuted} />
    </View>
  </Pressable>;
}

function VisitInfoButton({ lead, theme, color }: { lead: LeadSearchItem; theme: ThemeColors; color: string }) {
  const [visible, setVisible] = useState(false);
  const [rows, setRows] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState<number | null>(0);
  useNestedBack(visible, 'Leads', `visit-info-${lead.id}`, () => setVisible(false));
  async function open() {
    setVisible(true); setLoading(true); setError(''); setExpanded(0);
    try {
      const history = await apiFetch<HistoryItem[]>(`/leads/${lead.id}/follow-ups`);
      const visits = (Array.isArray(history) ? history : []).filter(item => /site\s*visit|meeting/i.test(`${item.response || ''} ${item.sub_response || ''}`));
      visits.sort((a, b) => historyTime(b) - historyTime(a));
      setRows(visits.length ? visits : [{ response: lead.response, sub_response: lead.sub_response, meeting_sv_datetime: lead.meeting_sv_datetime, project: lead.project, duration: lead.duration }]);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Visit details could not be loaded.'); }
    finally { setLoading(false); }
  }
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={`View site visit details for ${lead.name || 'lead'}`} hitSlop={8} style={styles.visitIndicator} onPress={event => { event.stopPropagation(); void open(); }}><Ionicons name="walk-outline" size={21} color={color} /><Text style={[styles.visitPlus, { color }]} fontCategory="content">+</Text></Pressable>
    <Modal transparent animationType="fade" visible={visible} onRequestClose={() => setVisible(false)}>
      <View style={styles.historyOverlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => setVisible(false)} />
        <View style={[styles.successDetailSheet, { maxHeight: '80%', backgroundColor: theme.background, borderColor: theme.surfaceBorder }]}>
          <View style={[styles.historyHeader, { borderBottomColor: theme.divider }]}><Text style={[styles.historyHeaderTitle, { color: theme.text }]} fontCategory="header">{lead.name || 'Unnamed Lead'}</Text><Pressable accessibilityRole="button" accessibilityLabel="Close visit details" hitSlop={8} onPress={() => setVisible(false)}><Ionicons name="close" size={26} color={theme.text} /></Pressable></View>
          <ScrollView contentContainerStyle={styles.historyList}>
            {loading ? <ActivityIndicator color={theme.success} /> : error ? <View style={{ gap: 12 }}><Text style={[styles.historyError, { color: theme.danger }]} fontCategory="content">{error}</Text><Pressable accessibilityRole="button" onPress={() => void open()}><Text style={{ color: theme.success, textAlign: 'center' }} fontCategory="content">Retry</Text></Pressable></View> : rows.map((item, index) => <View key={item.id || index} style={[styles.historyItem, { borderColor: theme.surfaceBorder, backgroundColor: theme.surface }]}>
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: expanded === index }} onPress={() => setExpanded(expanded === index ? null : index)} style={styles.historyToggle}><Text style={[styles.historyToggleCopy, styles.successDetailDate, { color: theme.warning }]} fontCategory="content">{formatEnquiryDate(item.meeting_sv_datetime || item.followed_date || item.created_at || lead.meeting_sv_datetime)}</Text><Ionicons name={expanded === index ? 'chevron-up' : 'chevron-down'} size={20} color={theme.warning} /></Pressable>
              {expanded === index && <View style={styles.successDetailBody}><DetailRow label="Project" value={item.project || lead.project || '—'} theme={theme} /><DetailRow label="Duration" value={item.duration || lead.duration || '—'} theme={theme} /><DetailRow label="Followed By" value={item.followed_by || '—'} theme={theme} /></View>}
            </View>)}
          </ScrollView>
        </View>
      </View>
    </Modal>
  </>;
}

function DumpLeadCard({ lead, latest, theme }: { lead: LeadSearchItem; latest?: CardFollowup | null; theme: ThemeColors }) {
  const response = lead.response || latest?.response || '';
  const reason = lead.dump_reason || lead.sub_response || latest?.sub_response || '';
  const remark = lead.remarks || latest?.note || lead.enquiry_from || '';
  return <View style={[styles.followupCard, styles.terminalCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
    <View style={[styles.followupStatus, { backgroundColor: '#F23645' }]}><Text style={styles.newStatusText} fontCategory="content">Dump</Text></View>
    <View style={styles.followupDates}><DateBlock label="Enq. Date" value={formatLeadReceivedTime(lead)} theme={theme} /><DateBlock label="Last followup" value={formatShortDate(lead.updated_at || lead.created_at)} theme={theme} /></View>
    <View style={styles.followupIdentity}><Ionicons name="person-outline" size={17} color={theme.text} /><Text numberOfLines={1} style={[styles.followupName, { color: theme.text }]} fontCategory="content">{lead.name || 'Unnamed Lead'} {lead.id ? `(#${String(lead.id).slice(0, 5)})` : ''}</Text><View style={styles.sourceRow}><Ionicons name="globe-outline" size={16} color="#35A7FF" /><Text numberOfLines={1} style={[styles.sourceText, { color: theme.text }]} fontCategory="label">{lead.source || 'Unknown'}</Text></View></View>
    <View style={[styles.followupInfo, { borderTopColor: theme.divider }]}>{!!response && <InfoLine icon="document-text-outline" value={response} theme={theme} />}{!!reason && <InfoLine icon="return-down-forward-outline" value={reason} theme={theme} />}{!!remark && <InfoLine icon="reader-outline" value={remark} theme={theme} />}{!response && !reason && !remark && <InfoLine icon="reader-outline" value="No dump details" theme={theme} />}</View>
    <View style={styles.terminalCount}><FollowupCount lead={lead} theme={theme} color="#F23645" /></View>
  </View>;
}

function SuccessLeadCard({ lead, theme, kycStatus, statusError, onKycChanged }: { lead: LeadSearchItem; theme: ThemeColors; kycStatus?: KycLeadStatus; statusError: string; onKycChanged: () => void }) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [bookingKycOpen, setBookingKycOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  useNestedBack(detailsOpen, 'Leads', `success-detail-${lead.id}`, () => setDetailsOpen(false));
  const area = [lead.area, lead.area_unit].filter(Boolean).join(' ');
  return <><View style={[styles.followupCard, styles.successCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
    <View style={[styles.followupStatus, { backgroundColor: '#55B63C' }]}><Text style={styles.newStatusText} fontCategory="content">Success</Text></View>
    <View style={styles.followupDates}><DateBlock label="Enq. Date" value={formatLeadReceivedTime(lead)} theme={theme} /></View>
    <View style={styles.followupIdentity}><Ionicons name="person-outline" size={17} color={theme.text} /><Text numberOfLines={1} style={[styles.followupName, { color: theme.text }]} fontCategory="content">{lead.name || 'Unnamed Lead'} {lead.id ? `(#${String(lead.id).slice(0, 5)})` : ''}</Text><Pressable hitSlop={8} onPress={() => setDetailsOpen(true)} style={styles.successPeopleButton}><Ionicons name="walk-outline" size={20} color={theme.success} /><Text style={[styles.successPeoplePlus, { color: theme.success }]} fontCategory="content">+</Text></Pressable><View style={styles.sourceRow}><Ionicons name="globe-outline" size={16} color="#35A7FF" /><Text numberOfLines={1} style={[styles.sourceText, { color: theme.text }]} fontCategory="label">{lead.source || 'Unknown'}</Text></View></View>
    <View style={[styles.successInfo, { borderTopColor: theme.divider }]}><InfoLine icon="person-circle-outline" value={lead.name || 'Unnamed Lead'} theme={theme} /><View style={styles.successInfoRow}>{!!lead.project && <InfoLine paired icon="business-outline" value={lead.project} theme={theme} />}{!!lead.booking_date && <InfoLine paired icon="calendar-outline" value={formatShortDate(lead.booking_date)} theme={theme} />}</View>{!!lead.unit_no && <InfoLine icon="home-outline" value={lead.unit_no} theme={theme} />}<View style={styles.successInfoRow}>{!!area && <InfoLine paired icon="resize-outline" value={area} theme={theme} />}{!!lead.cost && <InfoLine paired icon="cash-outline" value={`₹ ${lead.cost}`} theme={theme} />}</View>{!!lead.remarks && <InfoLine icon="reader-outline" value={lead.remarks} theme={theme} />}</View>
    <View style={styles.terminalCount}><FollowupCount lead={lead} theme={theme} color="#55B63C" /></View>

    <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Booking & KYC for ${lead.name || 'lead'}`} onPress={() => setBookingKycOpen(true)} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 12, borderRadius: 10, backgroundColor: theme.primary }}>
        <Ionicons name="document-text-outline" size={18} color="#FFF" /><Text style={{ color: '#FFF', fontWeight: '700', fontSize: 13 }} fontCategory="content">Booking & KYC</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`Add Payment for ${lead.name || 'lead'}`} accessibilityState={{ disabled: !kycStatus?.can_add_payment }} disabled={!kycStatus?.can_add_payment} onPress={() => setPaymentOpen(true)} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 12, borderRadius: 10, backgroundColor: theme.primary, opacity: kycStatus?.can_add_payment ? 1 : 0.4 }}>
        <Ionicons name="add-circle-outline" size={18} color="#FFF" /><Text style={{ color: '#FFF', fontWeight: '700', fontSize: 13 }} fontCategory="content">Add Payment</Text>
      </Pressable>
    </View>
    {!kycStatus?.can_add_payment && <Text style={{ color: theme.textMuted, marginTop: 6, fontSize: 12 }}>{statusError ? 'Could not verify approval. Refresh to retry.' : !kycStatus ? 'Checking Booking & KYC approval...' : 'Add Payment is available once Booking & KYC is approved.'}</Text>}

  </View><Modal transparent animationType="slide" visible={detailsOpen} onRequestClose={() => setDetailsOpen(false)}><View style={styles.historyOverlay}><Pressable style={StyleSheet.absoluteFill} onPress={() => setDetailsOpen(false)} /><View style={[styles.successDetailSheet, { backgroundColor: theme.background, borderColor: theme.surfaceBorder }]}><View style={[styles.historyHeader, { borderBottomColor: theme.divider }]}><Text numberOfLines={1} style={[styles.historyHeaderTitle, { color: theme.text }]} fontCategory="header">{lead.name || 'Unnamed Lead'}</Text><Pressable onPress={() => setDetailsOpen(false)}><Ionicons name="close" size={26} color={theme.text} /></Pressable></View><View style={styles.successDetailBody}><Text style={[styles.successDetailDate, { color: theme.success }]} fontCategory="label">{formatEnquiryDate(lead.booking_date || lead.updated_at || lead.created_at)}</Text><DetailRow label="Project" value={lead.project || 'Project'} theme={theme} /><DetailRow label="Duration" value={lead.duration || '—'} theme={theme} /><DetailRow label="Followed By" value={lead.assigned_to || 'CRM User'} theme={theme} /></View></View></View></Modal>{bookingKycOpen && <BookingKycWizard leadId={lead.id} theme={theme} onClose={() => { setBookingKycOpen(false); onKycChanged(); }} onChanged={onKycChanged} />}{paymentOpen && <BookingKycWizard paymentOnly leadId={lead.id} theme={theme} onClose={() => { setPaymentOpen(false); onKycChanged(); }} onChanged={onKycChanged} />}</>;
}

function DetailRow({ label, theme, value }: { label: string; theme: ThemeColors; value: string }) { return <View style={styles.successDetailRow}><Text style={[styles.successDetailLabel, { color: theme.textMuted }]} fontCategory="label">{label}</Text><Text style={[styles.successDetailValue, { color: theme.text }]} fontCategory="content">{value}</Text></View>; }

function DateBlock({ label, theme, value }: { label: string; theme: ThemeColors; value: string }) { return <View style={styles.dateBlock}><Text style={[styles.dateBlockLabel, { color: theme.textMuted }]} fontCategory="label">{label}</Text><Text numberOfLines={2} style={[styles.dateBlockValue, { color: theme.textMuted }]} fontCategory="label">{value}</Text></View>; }
function InfoLine({ icon, paired = false, theme, value }: { paired?: boolean; icon: keyof typeof Ionicons.glyphMap; theme: ThemeColors; value: string }) { return <View style={[styles.infoLine, paired && styles.pairedInfoLine]}><Ionicons name={icon} size={17} color={theme.textMuted} /><Text style={[styles.infoLineText, { color: theme.text }]} fontCategory="content">{value}</Text></View>; }
function formatShortDate(value?: string) { if (!value) return '—'; const date = new Date(value); return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }); }

function CardAction({ color, disabled, icon, onPress }: { color: string; disabled?: boolean; icon: keyof typeof Ionicons.glyphMap; onPress: () => void }) { return <Pressable accessibilityRole="button" accessibilityLabel={icon === 'logo-whatsapp' ? 'WhatsApp' : icon === 'call' ? 'Call' : icon === 'mail' ? 'Email' : 'SMS'} accessibilityState={{ disabled: Boolean(disabled) }} hitSlop={6} onPress={(event) => { event.stopPropagation(); if (!disabled) onPress(); }} style={{ opacity: disabled ? 0.35 : 1 }}><Ionicons name={icon} size={23} color={color} /></Pressable>; }
function formatEnquiryDate(value?: string, source?: string) { if (!value) return '—'; const date = new Date(value); const providerWallClock = /facebook|99|acres/i.test(source || ''); return Number.isNaN(date.getTime()) ? value : date.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true, timeZone: providerWallClock ? 'UTC' : 'Asia/Kolkata' }).replace(',', ''); }

type HistoryItem = { id?: string; status?: string; response?: string; sub_response?: string; note?: string; next_date?: string; followed_date?: string; followed_by?: string; enquiry_type?: string; communicated_through?: string; meeting_sv_datetime?: string; meeting_place?: string; project?: string; duration?: string; bound_type?: string; created_at?: string; isInitial?: boolean };

function FollowupCount({ color, lead, suffix, theme }: { color: string; lead: LeadSearchItem; suffix?: boolean; theme: ThemeColors }) {
  const [visible, setVisible] = useState(false);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);
  useNestedBack(visible, 'Leads', `followup-history-${lead.id}`, () => setVisible(false));
  async function open() {
    setVisible(true); setLoading(true); setError(''); setExpandedIndex(null);
    try {
      const rows = await apiFetch<HistoryItem[]>(`/leads/${lead.id}/follow-ups`);
      setHistory([...(Array.isArray(rows) ? rows : []), { isInitial: true, status: 'New', created_at: lead.created_at }]);
    } catch (historyError) { setHistory([{ isInitial: true, status: 'New', created_at: lead.created_at }]); setError(historyError instanceof Error ? historyError.message : 'History could not be loaded.'); }
    finally { setLoading(false); }
  }
  return <>
    <Pressable hitSlop={8} onPress={(event) => { event.stopPropagation(); void open(); }}><Text style={[suffix ? styles.followups : styles.countActionText, { color }]} fontCategory="content">{lead.followup_count ?? 0}{suffix ? ' FU' : ''}</Text></Pressable>
    <Modal animationType="slide" transparent visible={visible} onRequestClose={() => setVisible(false)}><View style={styles.historyOverlay}><Pressable style={StyleSheet.absoluteFill} onPress={() => setVisible(false)} /><View style={[styles.historySheet, { backgroundColor: theme.background, borderColor: theme.surfaceBorder }]}>
      <View style={[styles.historyHeader, { borderBottomColor: theme.divider }]}><Text numberOfLines={1} style={[styles.historyHeaderTitle, { color: theme.text }]} fontCategory="header">{lead.name || 'Unnamed Lead'} (#{String(lead.id).slice(0, 5)})</Text><Text style={[styles.historyHeaderStatus, { color }]} fontCategory="content">{lead.status || 'New'}</Text><Pressable onPress={() => setVisible(false)}><Ionicons name="close" size={27} color={theme.text} /></Pressable></View>
      {loading ? <View style={styles.historyState}><ActivityIndicator color={theme.primary} /><Text style={[styles.historyStateText, { color: theme.textMuted }]} fontCategory="content">Loading history...</Text></View> : <ScrollView contentContainerStyle={styles.historyList}>{!!error && <Text style={[styles.historyError, { color: theme.danger }]} fontCategory="content">{error}</Text>}{history.map((item, index) => { const expanded = expandedIndex === index; const label = item.sub_response || item.response || item.status || item.note || 'New'; const rows = historyDetails(item, lead); return <View key={item.id || `initial-${index}`} style={[styles.historyItem, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}><Pressable onPress={() => setExpandedIndex(expanded ? null : index)} style={styles.historyToggle}><View style={styles.historyToggleCopy}><Text style={[styles.historyTime, { color: color }]} fontCategory="label">{item.isInitial ? formatLeadReceivedTime(lead) : formatHistoryDate(item.created_at || item.followed_date || item.next_date)}</Text><Text style={[styles.historyLabel, { color: label.toLowerCase().includes('transfer') ? theme.danger : theme.text }]} fontCategory="label">{label}</Text></View><Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={20} color={theme.warning} /></Pressable>{expanded && <View style={[styles.historyDetails, { borderTopColor: theme.divider }]}>{rows.map(([rowLabel, value]) => <View key={rowLabel} style={styles.historyDetailRow}><Text style={[styles.historyDetailLabel, { color: theme.textMuted }]} fontCategory="label">{rowLabel}</Text><Text selectable style={[styles.historyDetailValue, { color: theme.text }]} fontCategory="content">{value}</Text></View>)}</View>}</View>; })}</ScrollView>}
    </View></View></Modal>
  </>;
}

function historyDetails(item: HistoryItem, lead: LeadSearchItem): [string, string][] {
  if (item.isInitial) return [['Source', lead.source || '—'], ['Enquiry Date', formatLeadReceivedTime(lead)], ['Remark', lead.remarks || `${lead.source || 'Lead'} enquiry from location${lead.city ? ` - ${lead.city}` : ''}`]];
  return [
    ['Enquiry Type', item.enquiry_type || lead.enquiry_type || ''], ['Enquiry Date', formatLeadReceivedTime(lead)], ['Response', item.response || item.status || ''], ['Sub Response', item.sub_response || ''], ['Followed Date', formatHistoryDate(item.followed_date || item.created_at)], ['Followed By', item.followed_by || ''], ['Next Follow Up', formatHistoryDate(item.next_date)], ['Communicated', item.communicated_through || ''], ['Meeting/SV Date', formatHistoryDate(item.meeting_sv_datetime)], ['Meeting Place', item.meeting_place || ''], ['Project', item.project || lead.project || ''], ['Duration', item.duration || ''], ['Bound Type', item.bound_type || lead.bound_type || 'Out'], ['Remark', item.note || lead.remarks || ''],
  ].filter((row): row is [string, string] => Boolean(row[1]));
}
function formatHistoryDate(value?: string) { if (!value) return '—'; const date = new Date(value); return Number.isNaN(date.getTime()) ? value : date.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }

const styles = StyleSheet.create({
  safeArea: { flex: 1, alignItems: 'center' },
  shell: { flex: 1, width: '100%', maxWidth: 520 },
  header: { minHeight: 76, paddingVertical: 10, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1 },
  headerCopy: { flex: 1, minWidth: 0, marginLeft: 10, justifyContent: 'center' },
  headerTitle: { flexShrink: 1, fontSize: 22, fontWeight: '700' },
  headerSubtitle: { marginTop: 2, fontSize: 12 },
  headerSpacer: { width: 27 },
  saveBanner: { minHeight: 38, marginHorizontal: 14, marginTop: 9, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', gap: 7, borderRadius: 11, borderWidth: 1 },
  saveBannerText: { flex: 1, fontSize: 14, fontWeight: '700' },
  countBadge: { minWidth: 38, height: 30, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  countText: { fontSize: 14, fontWeight: '800' },
  searchWrap: { height: 46, margin: 14, marginBottom: 4, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', gap: 9, borderRadius: 13, borderWidth: 1 },
  searchInput: { flex: 1, height: '100%', fontSize: 14, borderWidth: 0, outlineColor: 'transparent', outlineStyle: 'solid', outlineWidth: 0 },
  listContent: { padding: 14, paddingBottom: 25, gap: 10 },
  state: { minHeight: 310, alignItems: 'center', justifyContent: 'center', gap: 11 },
  stateText: { maxWidth: 280, textAlign: 'center', fontSize: 14, lineHeight: 19 },
  retry: { paddingHorizontal: 19, paddingVertical: 9, borderRadius: 10 },
  retryText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  leadCard: { minHeight: 84, padding: 12, flexDirection: 'row', alignItems: 'center', borderRadius: 16, borderWidth: 1, overflow: 'hidden' },
  pressed: { opacity: 0.84, transform: [{ scale: 0.995 }] },
  leadAccent: { position: 'absolute', left: 0, top: 15, bottom: 15, width: 3, borderTopRightRadius: 2, borderBottomRightRadius: 2 },
  initials: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22 },
  initialText: { fontSize: 13, fontWeight: '800' },
  leadCopy: { flex: 1, minWidth: 0, marginLeft: 11 },
  leadName: { fontSize: 14, fontWeight: '700' },
  leadMeta: { marginTop: 4, fontSize: 12 },
  leadRight: { marginLeft: 8, alignItems: 'flex-end', gap: 9 },
  followups: { fontSize: 14, fontWeight: '800' },
  loadMore: { height: 44, marginTop: 3, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 1 },
  loadMoreText: { fontSize: 14, fontWeight: '700' },
  detailContent: { padding: 16, paddingBottom: 28 },
  newLeadCard: { minHeight: 190, padding: 14, paddingTop: 18, borderRadius: 16, borderWidth: 1, overflow: 'hidden' },
  newStatus: { position: 'absolute', right: 0, top: 0, minWidth: 54, height: 27, paddingHorizontal: 9, alignItems: 'center', justifyContent: 'center', borderBottomLeftRadius: 9 },
  newStatusText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  enquiryRow: { minHeight: 43, paddingRight: 75 },
  enquiryLabel: { fontSize: 12, fontWeight: '700' },
  enquiryDate: { marginTop: 2, fontSize: 12 },
  identityRow: { minHeight: 38, flexDirection: 'row', alignItems: 'center', gap: 7 },
  newLeadName: { flex: 1, minWidth: 80, fontSize: 15, fontWeight: '700' },
  sourceRow: { maxWidth: '38%', flexDirection: 'row', alignItems: 'center', gap: 5 },
  sourceText: { flexShrink: 1, fontSize: 13 },
  noteRow: { minHeight: 48, paddingVertical: 10, flexDirection: 'row', alignItems: 'flex-start', gap: 7, borderTopWidth: 1 },
  noteText: { flex: 1, fontSize: 14, lineHeight: 19 },
  quickBar: { width: '82%', minWidth: 270, height: 44, paddingHorizontal: 13, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: 23 },
  countActionText: { minWidth: 28, textAlign: 'center', fontSize: 17, fontWeight: '800' },
  followupCard: { minHeight: 285, padding: 16, paddingTop: 20, borderRadius: 16, borderWidth: 1, overflow: 'hidden' },
  followupStatus: { position: 'absolute', right: 0, top: 0, minWidth: 76, height: 32, paddingHorizontal: 11, alignItems: 'center', justifyContent: 'center', borderBottomLeftRadius: 9 },
  followupDates: { minHeight: 84, paddingRight: 78, flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 8 },
  dateBlock: { width: '47%', minWidth: 120 },
  dateBlockLabel: { fontSize: 12, fontWeight: '700' },
  dateBlockValue: { marginTop: 2, fontSize: 12, lineHeight: 17 },
  followupIdentity: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 7 },
  followupName: { flex: 1, minWidth: 75, fontSize: 16, fontWeight: '700' },
  visitIndicator: { flexDirection: 'row', alignItems: 'center' },
  visitPlus: { marginLeft: -3, fontSize: 17, fontWeight: '800' },
  followupInfo: { minHeight: 68, paddingVertical: 12, gap: 10, borderTopWidth: 1 },
  infoLine: { flexDirection: 'row', alignItems: 'flex-start', gap: 9 },
  pairedInfoLine: { flex: 1, minWidth: 0 },
  infoLineText: { flex: 1, minWidth: 0, fontSize: 16, lineHeight: 23 },
  historyOverlay: { flex: 1, padding: 8, justifyContent: 'center', backgroundColor: '#00000099' },
  historySheet: { width: '100%', maxWidth: 500, height: '82%', alignSelf: 'center', borderRadius: 18, borderWidth: 1, overflow: 'hidden' },
  historyHeader: { minHeight: 66, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 11, borderBottomWidth: 1 },
  historyHeaderTitle: { flex: 1, fontSize: 22, fontWeight: '700' },
  historyHeaderStatus: { fontSize: 14, fontWeight: '700' },
  historyList: { padding: 16, gap: 12 },
  historyItem: { borderRadius: 14, borderWidth: 1, overflow: 'hidden' },
  historyToggle: { minHeight: 64, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center' },
  historyToggleCopy: { flex: 1 },
  historyTime: { fontSize: 12, fontWeight: '600' },
  historyLabel: { marginTop: 7, fontSize: 14, fontWeight: '600' },
  historyDetails: { padding: 14, gap: 11, borderTopWidth: 1 },
  historyDetailRow: { flexDirection: 'row', alignItems: 'flex-start' },
  historyDetailLabel: { width: 118, fontSize: 12 },
  historyDetailValue: { flex: 1, fontSize: 14, lineHeight: 19, fontWeight: '500' },
  historyState: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  historyStateText: { fontSize: 14 },
  historyError: { textAlign: 'center', fontSize: 14 },
  terminalCard: { minHeight: 230 }, terminalCount: { width: 58, height: 36, marginTop: 4, alignSelf: 'center', alignItems: 'center', justifyContent: 'center', borderRadius: 19, backgroundColor: '#00000012' }, successCard: { minHeight: 260 }, successInfo: { paddingVertical: 12, gap: 10, borderTopWidth: 1 }, successInfoRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 }, successPeopleButton: { flexDirection: 'row', alignItems: 'center' }, successPeoplePlus: { marginLeft: -3, fontSize: 17, fontWeight: '800' }, successDetailSheet: { width: '100%', maxWidth: 500, alignSelf: 'center', marginHorizontal: 12, borderRadius: 20, borderWidth: 1, overflow: 'hidden' }, successDetailBody: { padding: 18, gap: 14 }, successDetailDate: { fontSize: 13, fontWeight: '700' }, successDetailRow: { minHeight: 38, flexDirection: 'row', alignItems: 'flex-start' }, successDetailLabel: { width: 105, fontSize: 13 }, successDetailValue: { flex: 1, fontSize: 14, fontWeight: '700' },
});
