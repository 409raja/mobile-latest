import { MessageNotificationBell } from '../components/MessageNotificationBell';
import { SafeAreaProvider, SafeAreaView as ModalSafeAreaView } from 'react-native-safe-area-context';
import { Text, TextInput } from '../font/AppTypography';
import { WorkflowScrollView } from '../components/WorkflowScrollView';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Image, Linking, Modal, PanResponder, Platform, Pressable, SafeAreaView, ScrollView, StyleSheet, View } from 'react-native';

import { BottomNavigation } from '../components/BottomNavigation';
import { DashboardCalendar } from '../components/DashboardCalendar';
import { LeadSearchDetail } from '../components/LeadSearchDetail';
import { LeadSearchResults } from '../components/LeadSearchResults';
import { LeadWorkflowDetail } from '../components/LeadWorkflowDetail';
import { MetricCard } from '../components/MetricCard';
import { NotificationSheet } from '../components/NotificationSheet';
import { DashboardMenuSheet } from '../components/DashboardMenuSheet';
import { ProfileSheet } from '../components/ProfileSheet';
import { RecentConversation } from '../components/RecentConversation';
import { useNestedBack } from '../hooks/useNestedBack';
import { useFontSettings } from '../font/FontSettingsContext';
import { apiFetch } from '../services/api';
import { employeeDashboardCounts } from '../services/employee-dashboard-counts';
import { StoredUser } from '../services/session';
import { colors, lightColors } from '../theme/colors';
import { LeadMetric, LeadSearchItem, LeadSearchResponse } from '../types/lead';
import { AppTab } from '../types/navigation';
import { ChatNotification } from '../types/notification';

const metrics = [
  { title: 'New', value: 0, icon: 'list', accent: '#367CFF', accentEnd: '#173F98' },
  { title: 'New Pending', value: 0, icon: 'ellipse-outline', accent: '#FF7417', accentEnd: '#AF3D08' },
  { title: 'Pending', value: 0, icon: 'ellipse', accent: '#7A35E8', accentEnd: '#3A138F' },
  { title: 'Today', value: 0, icon: 'square-outline', accent: '#18B985', accentEnd: '#08705A' },
  { title: 'Future', value: 0, icon: 'arrow-redo', accent: '#12B7B1', accentEnd: '#077174' },
  { title: 'Dump', value: 0, icon: 'trash-outline', accent: '#F23645', accentEnd: '#A50F2A' },
  { title: 'Success', value: 0, icon: 'checkmark', accent: '#55B63C', accentEnd: '#246E23' },
  { title: 'Transfer', value: 0, icon: 'swap-horizontal', accent: '#4758FF', accentEnd: '#25249D' },
] as const;

type ActivityRow = { id: string; customer?: string; phone?: string; project?: string; meetingPlace?: string; employee?: string; visitDate?: string; remarks?: string; category?: 'done' | 'tomorrow' | 'today' | 'upcoming' | 'overdue'; lead?: LeadSearchItem };
type ActivityReport = { scheduled: number; done: number; today: number; tomorrow: number; upcoming: number; overdue: number; scheduledRows: ActivityRow[]; doneRows: ActivityRow[] };
type ActivitySelection = { kind: 'Site Visits' | 'Meetings'; mode: 'Scheduled' | 'Done'; report: ActivityReport } | null;
const emptyActivityReport: ActivityReport = { scheduled: 0, done: 0, today: 0, tomorrow: 0, upcoming: 0, overdue: 0, scheduledRows: [], doneRows: [] };

type DashboardScreenProps = {
  activeTab: AppTab;
  isDark: boolean;
  onNavigate: (tab: AppTab) => void;
  onLogout: () => void;
  onOpenLeadMetric: (metric: LeadMetric) => void;
  onOpenTransfer: () => void;
  onToggleTheme: () => void;
  user: StoredUser | null;
  onProfileUpdated?: (user: StoredUser) => void;
};

export function DashboardScreen({ onProfileUpdated, activeTab, isDark, onLogout, onNavigate, onOpenLeadMetric, onOpenTransfer, onToggleTheme, user }: DashboardScreenProps) {
  const { size } = useFontSettings();
  const [metricsGridWidth, setMetricsGridWidth] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [updatedProfile, setUpdatedProfile] = useState<StoredUser | null>(null);
  useEffect(() => setUpdatedProfile(null), [user]);
  const [profileOpen, setProfileOpen] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [dashboardDate, setDashboardDate] = useState(() => new Date());
  const [dashboardFilterDate, setDashboardFilterDate] = useState<string | null>(null);
  const [dashboardError, setDashboardError] = useState('');
  const [dateTimeMode, setDateTimeMode] = useState<'date' | 'time'>('date');
  const [liveTime, setLiveTime] = useState(() => new Date());
  const dateTimeSlide = useRef(new Animated.Value(0)).current;
  const dateTimeSwiped = useRef(false);
  const dateTimePan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dx) > 8 && Math.abs(gesture.dx) > Math.abs(gesture.dy),
    onPanResponderMove: (_, gesture) => dateTimeSlide.setValue(Math.max(-28, Math.min(28, gesture.dx))),
    onPanResponderRelease: (_, gesture) => {
      const nextMode = gesture.dx < -24 ? 'time' : gesture.dx > 24 ? 'date' : null;
      dateTimeSwiped.current = Boolean(nextMode);
      Animated.sequence([
        Animated.timing(dateTimeSlide, { toValue: nextMode === 'time' ? -12 : nextMode === 'date' ? 12 : 0, duration: 90, useNativeDriver: true }),
        Animated.spring(dateTimeSlide, { toValue: 0, friction: 7, tension: 90, useNativeDriver: true }),
      ]).start();
      if (nextMode) setDateTimeMode(nextMode);
    },
    onPanResponderTerminate: () => Animated.spring(dateTimeSlide, { toValue: 0, useNativeDriver: true }).start(),
  })).current;
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [notifications, setNotifications] = useState<ChatNotification[]>([]);
  const [notificationLoading, setNotificationLoading] = useState(false);
  const [notificationError, setNotificationError] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [searchResults, setSearchResults] = useState<LeadSearchItem[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchLoadingMore, setSearchLoadingMore] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [searchPage, setSearchPage] = useState(1);
  const [searchTotal, setSearchTotal] = useState(0);
  const [searchTotalPages, setSearchTotalPages] = useState(1);
  const [searchAttempt, setSearchAttempt] = useState(0);
  const [selectedSearchLead, setSelectedSearchLead] = useState<LeadSearchItem | null>(null);
  const [pendingSearchFollowUp, setPendingSearchFollowUp] = useState<LeadSearchItem | null>(null);
  const [dashboardCounts, setDashboardCounts] = useState<Record<string, number>>({});
  const [siteVisits, setSiteVisits] = useState<ActivityReport>(emptyActivityReport);
  const [meetings, setMeetings] = useState<ActivityReport>(emptyActivityReport);
  const [activityLoading, setActivityLoading] = useState(true);
  const [activityError, setActivityError] = useState('');
  const [activitySelection, setActivitySelection] = useState<ActivitySelection>(null);
  const [selectedActivityLead, setSelectedActivityLead] = useState<LeadSearchItem | null>(null);
  const [pendingActivityFollowUp, setPendingActivityFollowUp] = useState<LeadSearchItem | null>(null);
  const [activityReload, setActivityReload] = useState(0);
  const theme = isDark ? colors : lightColors;
  const employeeName = user?.employee_name || user?.name || 'CRM User';
  const employeeInitials = employeeName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase() || 'CU';
  const unreadNotifications = notifications.reduce((sum, item) => sum + Number(item.unread_count || 0), 0);
  const normalizedRole = String(user?.role || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  const isPrivilegedMobileUser = ['admin', 'administrator', 'customer_admin', 'super_admin'].includes(normalizedRole);

  useNestedBack(menuOpen, 'Dashboard', 'dashboard-menu', () => setMenuOpen(false));
  useNestedBack(profileOpen, 'Dashboard', 'profile', () => setProfileOpen(false));
  useNestedBack(calendarOpen, 'Dashboard', 'calendar', () => setCalendarOpen(false));
  useNestedBack(notificationOpen, 'Dashboard', 'notifications', () => setNotificationOpen(false));
  useNestedBack(searchOpen, 'Dashboard', 'search', () => setSearchOpen(false));
  useNestedBack(Boolean(selectedSearchLead), 'Dashboard', 'search-detail', () => setSelectedSearchLead(null));
  useNestedBack(Boolean(activitySelection), 'Dashboard', 'activity-list', () => setActivitySelection(null));
  useNestedBack(Boolean(selectedActivityLead), 'Dashboard', 'activity-lead', () => setSelectedActivityLead(null));

  function openSearchFollowUp(lead: LeadSearchItem) {
    if (Platform.OS !== 'web') {
      setSelectedSearchLead(null);
      setSearchOpen(false);
      setSelectedActivityLead(lead);
      return;
    }
    setPendingSearchFollowUp(lead);
    globalThis.history.back();
  }

  function openActivityFollowUp(row: ActivityRow) {
    const lead = row.lead || ({ id: row.id, name: row.customer, phone: row.phone, project: row.project, remarks: row.remarks } as LeadSearchItem);
    if (Platform.OS !== 'web') {
      setActivitySelection(null);
      setSelectedActivityLead(lead);
      return;
    }
    // Let the activity list's browser history entry close before opening a new layer.
    setPendingActivityFollowUp(lead);
    globalThis.history.back();
  }

  useEffect(() => {
    if (!pendingActivityFollowUp || activitySelection) return;
    setSelectedActivityLead(pendingActivityFollowUp);
    setPendingActivityFollowUp(null);
  }, [pendingActivityFollowUp, activitySelection]);

  useEffect(() => {
    if (!pendingSearchFollowUp || selectedSearchLead || !searchOpen || Platform.OS !== 'web') return;
    globalThis.history.back();
  }, [pendingSearchFollowUp, searchOpen, selectedSearchLead]);

  useEffect(() => {
    if (!pendingSearchFollowUp || searchOpen) return;
    setSelectedActivityLead(pendingSearchFollowUp);
    setPendingSearchFollowUp(null);
  }, [pendingSearchFollowUp, searchOpen]);

  useEffect(() => {
    const timer = setInterval(() => setLiveTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  async function loadNotifications(silent = false) {
    if (!silent) setNotificationLoading(true);
    setNotificationError('');
    try {
      const data = await apiFetch<ChatNotification[]>('/chat/conversations');
      setNotifications(Array.isArray(data) ? data : []);
    } catch (loadError) {
      if (!silent) setNotificationError(loadError instanceof Error ? loadError.message : 'Notifications could not be loaded.');
    } finally { if (!silent) setNotificationLoading(false); }
  }

  async function markNotificationRead(notification: ChatNotification) {
    try {
      await apiFetch(`/chat/conversations/${notification.id}/read`, { method: 'PATCH' });
      setNotifications((current) => current.map((item) => item.id === notification.id ? { ...item, unread_count: 0 } : item));
    } catch (readError) { setNotificationError(readError instanceof Error ? readError.message : 'Notification could not be marked as read.'); }
  }

  async function markAllNotificationsRead() {
    const unread = notifications.filter((item) => Number(item.unread_count) > 0);
    try {
      await Promise.all(unread.map((item) => apiFetch(`/chat/conversations/${item.id}/read`, { method: 'PATCH' })));
      setNotifications((current) => current.map((item) => ({ ...item, unread_count: 0 })));
    } catch (readError) { setNotificationError(readError instanceof Error ? readError.message : 'Some notifications could not be marked as read.'); }
  }

  useEffect(() => {
    void loadNotifications(true);
    const timer = setInterval(() => void loadNotifications(true), 10000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams();
    params.set('scope', 'own');
    if (dashboardFilterDate) {
      params.set('fromDate', dashboardFilterDate);
      params.set('toDate', dashboardFilterDate);
    }
    setDashboardError('');
    void apiFetch<Record<string, unknown>>(`/leads/dashboard${params.size ? `?${params.toString()}` : ''}`)
      .then((data) => {
        if (cancelled) return;
        setDashboardCounts(employeeDashboardCounts(data, user));
      })
      .catch((loadError) => {
        if (cancelled) return;
        setDashboardError(loadError instanceof Error ? loadError.message : 'Dashboard data could not be loaded.');
      });
    return () => { cancelled = true; };
  }, [dashboardFilterDate, user?.id]);

  useEffect(() => {
    if (isPrivilegedMobileUser) {
      setActivityLoading(false);
      setActivityError('');
      setSiteVisits(emptyActivityReport);
      setMeetings(emptyActivityReport);
      return;
    }
    let cancelled = false;
    setActivityLoading(true); setActivityError('');
    void Promise.all([
      apiFetch<ActivityReport>('/leads/dashboard/site-visits?scope=own'),
      apiFetch<ActivityReport>('/leads/dashboard/meetings?scope=own'),
    ]).then(([visitData, meetingData]) => {
      if (cancelled) return;
      setSiteVisits(normalizeActivityReport(visitData));
      setMeetings(normalizeActivityReport(meetingData));
    }).catch((loadError) => { if (!cancelled) setActivityError(loadError instanceof Error ? loadError.message : 'Visit and meeting data could not be loaded.'); })
      .finally(() => { if (!cancelled) setActivityLoading(false); });
    return () => { cancelled = true; };
  }, [activityReload, isPrivilegedMobileUser]);

  useEffect(() => {
    if (!searchOpen) return;
    const query = searchQuery.trim();
    setSelectedSearchLead(null);
    if (query.length < 2) {
      setSearchResults([]);
      setSearchError('');
      setSearchLoading(false);
      setSearchPage(1);
      setSearchTotal(0);
      setSearchTotalPages(1);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(() => {
      setSearchLoading(true);
      setSearchError('');
      void apiFetch<LeadSearchResponse>(`/leads?keyword=${encodeURIComponent(query)}&page=1&limit=10`)
        .then((data) => {
          if (cancelled) return;
          setSearchResults(Array.isArray(data.rows) ? data.rows : []);
          setSearchPage(data.pagination?.page || 1);
          setSearchTotal(data.pagination?.total || 0);
          setSearchTotalPages(data.pagination?.totalPages || 1);
        })
        .catch((searchFailure) => {
          if (cancelled) return;
          setSearchResults([]);
          setSearchError(searchFailure instanceof Error ? searchFailure.message : 'Search failed.');
        })
        .finally(() => {
          if (!cancelled) setSearchLoading(false);
        });
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchAttempt, searchOpen, searchQuery]);

  async function loadMoreSearchResults() {
    const query = searchQuery.trim();
    if (searchLoadingMore || searchPage >= searchTotalPages || query.length < 2) return;
    setSearchLoadingMore(true);
    setSearchError('');
    try {
      const nextPage = searchPage + 1;
      const data = await apiFetch<LeadSearchResponse>(`/leads?keyword=${encodeURIComponent(query)}&page=${nextPage}&limit=10`);
      setSearchResults((current) => {
        const known = new Set(current.map((lead) => lead.id));
        return [...current, ...(data.rows || []).filter((lead) => !known.has(lead.id))];
      });
      setSearchPage(data.pagination?.page || nextPage);
      setSearchTotal(data.pagination?.total || searchTotal);
      setSearchTotalPages(data.pagination?.totalPages || searchTotalPages);
    } catch (searchFailure) {
      setSearchError(searchFailure instanceof Error ? searchFailure.message : 'More results could not be loaded.');
    } finally {
      setSearchLoadingMore(false);
    }
  }

  function openSearch() {
    setSearchQuery('');
    setSearchResults([]);
    setSearchError('');
    setSelectedSearchLead(null);
    setSearchOpen(true);
  }

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.page }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <View style={[styles.shell, { backgroundColor: theme.background }]}>
        <View style={[styles.topBar, styles.fixedTopBar, { backgroundColor: theme.background, borderBottomColor: theme.surfaceBorder }]}>
          <Pressable accessibilityLabel="Open dashboard menu" hitSlop={12} onPress={() => setMenuOpen(true)}><Ionicons name="menu-outline" size={34} color={theme.textMuted} /></Pressable>
          <View style={styles.brandBlock}>
            <Image source={isDark ? require('../../assets/login-logo-navy.png') : require('../../assets/company-logo-transparent.png')} resizeMode="contain" style={styles.brandMark} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={[styles.brandName, { color: theme.text, fontSize: size('header', 17) }]}>TrackLead</Text>
              <Text numberOfLines={1} ellipsizeMode="tail" accessibilityLabel={user?.company_name || 'Real Estate CRM'} style={[styles.brandSubtitle, { color: theme.textMuted, fontSize: size('label', 12) }]}>{user?.company_name || 'Real Estate CRM'}</Text>
            </View>
          </View>
          <View style={styles.topActions}>
            <MessageNotificationBell theme={theme} tab="Dashboard" onNavigate={onNavigate} userKey={user?.id} />
            <Pressable accessibilityLabel="Open profile menu" hitSlop={8} onPress={() => setProfileOpen(true)} style={[styles.avatar, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
              {(updatedProfile || user)?.profile_image ? <Image source={{ uri: (updatedProfile || user)!.profile_image! }} style={{ width: 36, height: 36, borderRadius: 18 }} /> : <Text style={[styles.avatarText, { color: theme.text }]} fontCategory="content">{employeeInitials}</Text>}
              <View style={styles.online} />
            </Pressable>
          </View>
        </View>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <LinearGradient colors={isDark ? ['#081421', colors.background] : ['#FFFFFF', lightColors.background]} style={[styles.hero, { borderBottomColor: theme.surfaceBorder }]}>
            <View style={styles.summaryRow}>
              <View style={styles.greetingCopy}>
                <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.greeting, { color: theme.text, fontSize: size('header', 22) }]}>Hi, {employeeName} 👋</Text>
                <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.welcome, { color: theme.textMuted, fontSize: size('content', 14) }]}>Welcome back to your CRM</Text>
              </View>

              <Animated.View {...dateTimePan.panHandlers} style={{ transform: [{ translateX: dateTimeSlide }] }}>
                <Pressable
                  accessibilityLabel={dateTimeMode === 'date' ? 'Select dashboard date. Swipe left for time.' : 'Current time. Swipe right for date.'}
                  onPress={() => {
                    if (dateTimeSwiped.current) { dateTimeSwiped.current = false; return; }
                    if (dateTimeMode === 'date') setCalendarOpen(true);
                    else setDateTimeMode('date');
                  }}
                  style={[styles.dateButton, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}
                >
                  <Ionicons name={dateTimeMode === 'date' ? 'calendar-outline' : 'time-outline'} size={17} color={dateTimeMode === 'time' ? theme.primary : theme.textMuted} />
                  <Text numberOfLines={1} style={[styles.dateText, { color: theme.text, fontSize: size('label', 12) }]}>{dateTimeMode === 'date' ? formatDashboardDate(dashboardDate) : formatDashboardTime(liveTime)}</Text>
                  <Ionicons name={dateTimeMode === 'date' ? 'chevron-back' : 'chevron-forward'} size={14} color={theme.textMuted} />
                </Pressable>
              </Animated.View>
            </View>
          </LinearGradient>

          <View style={styles.sectionHeader}>
            <Text numberOfLines={1} style={[styles.sectionTitle, { color: theme.text, fontSize: size('header', 17) }]}>Dashboard Overview</Text>
            <Pressable
              accessibilityLabel="Search leads, phone or project"
              onPress={openSearch}
              style={[styles.compactSearch, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}
            >
              <Ionicons name="search-outline" size={17} color={theme.textMuted} />
              <Text numberOfLines={1} style={[styles.compactSearchText, { color: theme.textMuted, fontSize: size('input', 14) }]}>Search leads...</Text>
            </Pressable>
          </View>
          {dashboardError ? <Text style={[styles.dashboardError, { color: theme.danger }]} fontCategory="content">{dashboardError}</Text> : null}
          <View
            onLayout={(event) => setMetricsGridWidth(event.nativeEvent.layout.width)}
            style={styles.metricsGrid}
          >
            {metrics.map((metric) => (
              <MetricCard
                key={metric.title}
                {...metric}
                onPress={
                  metric.title === 'New'
                    ? () => onOpenLeadMetric('new')
                    : metric.title === 'New Pending'
                      ? () => onOpenLeadMetric('newPending')
                      : metric.title === 'Pending'
                        ? () => onOpenLeadMetric('pending')
                        : metric.title === 'Today'
                          ? () => onOpenLeadMetric('today')
                          : metric.title === 'Future'
                            ? () => onOpenLeadMetric('future')
                            : metric.title === 'Dump'
                              ? () => onOpenLeadMetric('dump')
                              : metric.title === 'Success'
                                ? () => onOpenLeadMetric('success')
                                : metric.title === 'Transfer'
                                  ? onOpenTransfer
                                  : undefined
                }
                theme={theme}
                value={dashboardCounts[metric.title] ?? metric.value}
                width={metricsGridWidth ? Math.floor((metricsGridWidth - 48) / 3) - 1 : undefined}
              />
            ))}
            <MetricCard
              title="Outbound"
              value={dashboardCounts.Outbound ?? 0}
              icon="keypad"
              accent="#8B3DEA"
              accentEnd="#44139B"
              theme={theme}
              onPress={() => onOpenLeadMetric('getNewNumber')}
              points="2,18 32,18 55,18 78,18 96,13 112,16 146,16"
              width={metricsGridWidth ? Math.floor((metricsGridWidth - 48) / 3) - 1 : undefined}
            />
          </View>

          {!isPrivilegedMobileUser && <View style={styles.activitySection}>
            <Text style={[styles.activitySectionTitle, { color: theme.text, fontSize: size('header', 17) }]}>Visit & Meeting Overview</Text>
            {activityLoading ? <View style={[styles.activityLoading, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}><ActivityIndicator color={theme.primary} /><Text style={[styles.activityLoadingText, { color: theme.textMuted }]} fontCategory="content">Loading activity...</Text></View> : <View style={styles.activityGrid}>
              <ActivityOverviewCard accent="#12B7B1" icon="walk-outline" report={siteVisits} title="Site Visits" error={activityError} onOpen={(mode) => setActivitySelection({ kind: 'Site Visits', mode, report: siteVisits })} theme={theme} />
              <ActivityOverviewCard accent="#8B5CF6" icon="people-outline" report={meetings} title="Meetings" error={activityError} onOpen={(mode) => setActivitySelection({ kind: 'Meetings', mode, report: meetings })} theme={theme} />
            </View>}
          </View>}

          <View style={[styles.recentCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
            <View style={styles.recentHeader}>
              <Text style={[styles.recentTitle, { color: theme.text }]} fontCategory="content">Recent Conversations</Text>
              <Pressable onPress={() => onNavigate('Chat')}><Text style={[styles.viewAll, { color: theme.primary }]} fontCategory="content">View All</Text></Pressable>
            </View>
            {notifications.slice(0, 4).map((conversation) => <RecentConversation key={conversation.id} theme={theme} title={conversation.display_name || conversation.name || 'Conversation'} message={conversation.last_message?.body || (conversation.type === 'group' ? 'Group conversation' : 'No messages yet')} time={recentConversationTime(conversation.last_message?.created_at || conversation.updated_at)} unread={Number(conversation.unread_count || 0)} group={conversation.type === 'group'} onPress={() => onNavigate('Chat')} />)}
            {!notifications.length && <View style={styles.recentEmpty}><Ionicons name="chatbubbles-outline" size={25} color={theme.textMuted} /><Text style={[styles.recentEmptyText, { color: theme.textMuted }]} fontCategory="content">{notificationError || 'No conversations yet.'}</Text></View>}
          </View>
        </ScrollView>
        <BottomNavigation activeTab={activeTab} chatUnread={unreadNotifications} onSelect={onNavigate} theme={theme} />

      <DashboardCalendar
        onClose={() => setCalendarOpen(false)}
        onSelect={(date) => {
          setDashboardDate(date);
          setDashboardFilterDate(localDateKey(date));
        }}
        selectedDate={dashboardDate}
        theme={theme}
        visible={calendarOpen}
      />
      
      <ActivityListModal selection={activitySelection} onClose={() => setActivitySelection(null)} onFollowup={openActivityFollowUp} theme={theme} />
      <Modal statusBarTranslucent navigationBarTranslucent animationType="slide" visible={Boolean(selectedActivityLead)} onRequestClose={() => setSelectedActivityLead(null)}><SafeAreaProvider><ModalSafeAreaView style={[styles.workflowSafe, { backgroundColor: theme.page }]}><View style={[styles.workflowShell, { backgroundColor: theme.background }]}><WorkflowScrollView contentContainerStyle={styles.workflowContent} keyboardShouldPersistTaps="handled">{selectedActivityLead && <LeadWorkflowDetail key={selectedActivityLead.id} onNextLead={setSelectedActivityLead} lead={selectedActivityLead} onBack={() => setSelectedActivityLead(null)} onSaved={(updated) => { setSelectedActivityLead(updated); setActivityReload((current) => current + 1); }} theme={theme} user={user} />}</WorkflowScrollView></View></ModalSafeAreaView></SafeAreaProvider></Modal>
      <DashboardMenuSheet
          onClose={() => setMenuOpen(false)}
          onNavigate={onNavigate}
          theme={theme}
          visible={menuOpen}
        />
      <ProfileSheet onProfileUpdated={updated => { setUpdatedProfile(updated); onProfileUpdated?.(updated); }}
          isDark={isDark}
          onClose={() => setProfileOpen(false)}
          onLogout={onLogout}
          onToggleTheme={onToggleTheme}
          theme={theme}
          visible={profileOpen}
        />

        <Modal animationType="fade" onRequestClose={() => setSearchOpen(false)} transparent visible={searchOpen}>
          <SafeAreaView style={styles.searchOverlay}>
            <Pressable style={StyleSheet.absoluteFill} onPress={() => setSearchOpen(false)} />
            <LinearGradient
              colors={isDark ? ['#142233', '#0B1623', '#07111C'] : ['#FFFFFF', '#F3F6FA', '#E8EDF4']}
              style={[styles.searchPopup, { borderColor: searchFocused ? theme.primary : theme.surfaceBorder }]}
            >
              <View style={styles.searchPopupHeader}>
                <Text style={[styles.searchPopupTitle, { color: theme.text }]} fontCategory="content">{selectedSearchLead ? 'Lead Details' : 'Search Leads'}</Text>
                <Pressable
                  accessibilityLabel="Close search"
                  hitSlop={8}
                  onPress={() => setSearchOpen(false)}
                  style={[styles.searchClose, { backgroundColor: theme.surfaceRaised, borderColor: theme.surfaceBorder }]}
                >
                  <Ionicons name="close" size={22} color={theme.text} />
                </Pressable>
              </View>
              {selectedSearchLead ? (
                <ScrollView showsVerticalScrollIndicator={false} style={styles.searchResultsScroll}>
                  <LeadSearchDetail lead={selectedSearchLead} onBack={() => setSelectedSearchLead(null)} onFollowUp={() => openSearchFollowUp(selectedSearchLead)} theme={theme} />
                </ScrollView>
              ) : (
                <>
                  <View
                    style={[
                      styles.searchInputWrap,
                      {
                        backgroundColor: isDark ? '#07111D' : '#FFFFFF',
                        borderColor: searchFocused ? theme.primary : theme.surfaceBorder,
                        shadowColor: searchFocused ? theme.primary : '#000000',
                      },
                    ]}
                  >
                    <TextInput
                      autoFocus
                      onBlur={() => setSearchFocused(false)}
                      onChangeText={setSearchQuery}
                      onFocus={() => setSearchFocused(true)}
                      placeholder="Name, mobile, email, project"
                      placeholderTextColor={theme.textMuted}
                      returnKeyType="search"
                      style={[styles.searchInput, { color: theme.text }, { fontWeight: '500' }]}
                      value={searchQuery} fontCategory="input"
                    />
                    {!!searchQuery && (
                      <Pressable hitSlop={8} onPress={() => setSearchQuery('')}>
                        <Ionicons name="close-circle" size={20} color={theme.textMuted} />
                      </Pressable>
                    )}
                  </View>
                  <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} style={styles.searchResultsScroll}>
                    <LeadSearchResults
                      error={searchError}
                      hasMore={searchPage < searchTotalPages}
                      loading={searchLoading}
                      loadingMore={searchLoadingMore}
                      onLoadMore={() => void loadMoreSearchResults()}
                      onClear={() => setSearchQuery('')}
                      onRetry={() => setSearchAttempt((current) => current + 1)}
                      onSelect={setSelectedSearchLead}
                      query={searchQuery}
                      results={searchResults}
                      showAssignment={isPrivilegedMobileUser}
                      theme={theme}
                      total={searchTotal}
                    />
                  </ScrollView>
                </>
              )}
            </LinearGradient>
          </SafeAreaView>
        </Modal>
      </View>
    </SafeAreaView>
  );
}

function normalizeActivityReport(report?: Partial<ActivityReport>): ActivityReport {
  return {
    scheduled: Number(report?.scheduled || 0), done: Number(report?.done || 0), today: Number(report?.today || 0), tomorrow: Number(report?.tomorrow || 0), upcoming: Number(report?.upcoming || 0), overdue: Number(report?.overdue || 0),
    scheduledRows: Array.isArray(report?.scheduledRows) ? report.scheduledRows : [], doneRows: Array.isArray(report?.doneRows) ? report.doneRows : [],
  };
}

function ActivityOverviewCard({ accent, error, icon, onOpen, report, theme, title }: { accent: string; error: string; icon: keyof typeof Ionicons.glyphMap; onOpen: (mode: 'Scheduled' | 'Done') => void; report: ActivityReport; theme: typeof colors; title: string }) {
  const { size } = useFontSettings();
  return <View style={[styles.activityCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}><Pressable accessibilityRole="button" accessibilityLabel={`Open ${title}`} onPress={() => onOpen('Scheduled')} style={styles.activityCardHead}><View style={[styles.activityIcon, { backgroundColor: `${accent}22` }]}><Ionicons name={icon} size={18} color={accent} /></View><Text numberOfLines={1} style={[styles.activityTitle, { color: theme.text, fontSize: size('cardTitle', 14) }]}>{title}</Text></Pressable><View style={styles.activityCounts}><Pressable accessibilityRole="button" accessibilityLabel={`${title} Scheduled`} onPress={() => onOpen('Scheduled')} style={[styles.activityCount, { backgroundColor: theme.background, borderColor: theme.surfaceBorder }]}><Text style={[styles.activityCountLabel, { color: theme.textMuted, fontSize: size('label', 12) }]}>Scheduled</Text><Text style={[styles.activityCountValue, { color: accent, fontSize: size('number', 20) }]}>{report.scheduled}</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel={`${title} Done`} onPress={() => onOpen('Done')} style={[styles.activityCount, { backgroundColor: theme.background, borderColor: theme.surfaceBorder }]}><Text style={[styles.activityCountLabel, { color: theme.textMuted, fontSize: size('label', 12) }]}>Done</Text><Text style={[styles.activityCountValue, { color: theme.success, fontSize: size('number', 20) }]}>{report.done}</Text></Pressable></View><Text numberOfLines={1} style={[styles.activityReminder, { color: error ? theme.danger : theme.textMuted, fontSize: size('label', 12) }]}>{error || `Tomorrow reminders: ${report.tomorrow}`}</Text></View>;
}

function ActivityListModal({ onClose, onFollowup, selection, theme }: { onClose: () => void; onFollowup: (row: ActivityRow) => void; selection: ActivitySelection; theme: typeof colors }) {
  const [category, setCategory] = useState<'tomorrow' | 'today' | 'upcoming' | 'overdue' | 'all'>('all');
  useEffect(() => { if (selection) setCategory('all'); }, [selection?.kind, selection?.mode]);
  const scheduled = selection?.mode === 'Scheduled';
  const report = selection?.report || emptyActivityReport;
  const rows = scheduled ? (category === 'all' ? report.scheduledRows : report.scheduledRows.filter((row) => row.category === category)) : report.doneRows;
  const categories = [{ key: 'tomorrow', label: 'Tomorrow', count: report.tomorrow }, { key: 'today', label: 'Today', count: report.today }, { key: 'upcoming', label: 'Upcoming', count: report.upcoming }, { key: 'overdue', label: 'Overdue', count: report.overdue }, { key: 'all', label: 'All', count: report.scheduled }] as const;
  function call(row: ActivityRow) { const phone = String(row.phone || '').replace(/[^\d+]/g, ''); if (phone) void Linking.openURL(`tel:${phone}`); }
  function remind(row: ActivityRow) {
    const digits = String(row.phone || '').replace(/\D/g, ''); if (!digits) return;
    const phone = digits.length === 10 ? `91${digits}` : digits;
    const place = selection?.kind === 'Meetings' ? row.meetingPlace || row.project || '' : row.project || '';
    const subject = selection?.kind === 'Meetings' ? `meeting${place ? ` at ${place}` : ''}` : `site visit${place ? ` for ${place}` : ''}`;
    const message = `Hello ${row.customer || 'Customer'}, This is a reminder that your ${subject} is scheduled on ${activityDate(row.visitDate)}. Please confirm your availability. Thank you.`;
    void Linking.openURL(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`);
  }
  const singular = selection?.kind === 'Meetings' ? 'meeting' : 'site visit';
  return <Modal transparent animationType="slide" visible={Boolean(selection)} onRequestClose={onClose}><ModalSafeAreaView style={styles.activityOverlay}><Pressable style={StyleSheet.absoluteFill} onPress={onClose} /><View style={[styles.activitySheet, { backgroundColor: theme.background, borderColor: theme.surfaceBorder }]}><View style={[styles.activitySheetHead, { borderBottomColor: theme.divider }]}><View style={{ flex: 1, minWidth: 0, paddingRight: 10 }}><Text style={[styles.activitySheetTitle, { color: theme.text }]} fontCategory="header">{selection?.kind === 'Site Visits' ? 'Site Visit' : 'Meeting'} {selection?.mode}</Text><Text style={[styles.activitySheetSubtitle, { color: theme.textMuted }]} fontCategory="label">{scheduled ? 'Open a customer to call, remind or follow up' : `${report.done} completed ${selection?.kind.toLowerCase()}`}</Text></View><Pressable onPress={onClose}><Ionicons name="close" size={27} color={theme.text} /></Pressable></View>{scheduled && <ScrollView horizontal style={styles.activityTabsScroller} showsHorizontalScrollIndicator={false} contentContainerStyle={styles.activityTabs}>{categories.map((item) => <Pressable key={item.key} onPress={() => setCategory(item.key)} style={[styles.activityTab, { backgroundColor: category === item.key ? theme.primary : theme.surface, borderColor: category === item.key ? theme.primary : theme.surfaceBorder }]}><Text style={[styles.activityTabText, { color: category === item.key ? '#FFF' : theme.textMuted }]} fontCategory="content">{item.label} <Text style={styles.activityTabCount} fontCategory="content">{item.count}</Text></Text></Pressable>)}</ScrollView>}<ScrollView style={styles.activityListScroller} contentContainerStyle={[styles.activityRows, !rows.length && styles.activityRowsEmpty]}>{rows.length ? rows.map((row, index) => <View key={`${row.id}-${index}`} style={[styles.activityRow, { borderBottomColor: theme.divider }]}><View style={styles.activityRowHead}><Text numberOfLines={1} style={[styles.activityCustomer, { color: theme.text }]} fontCategory="content">{row.customer || 'Unknown customer'}</Text><Text style={[styles.activityDate, { color: theme.primary }]} fontCategory="label">{activityDate(row.visitDate)}</Text></View><Text style={[styles.activityProject, { color: theme.textMuted }]} fontCategory="content">{selection?.kind === 'Meetings' ? row.meetingPlace || row.project || 'Meeting place not selected' : row.project || 'Project not selected'}</Text>{!!row.employee && <Text style={[styles.activityMeta, { color: theme.textMuted }]} fontCategory="label">Employee: {row.employee}</Text>}{!!row.remarks && <Text numberOfLines={2} style={[styles.activityRemark, { color: theme.textMuted }]} fontCategory="content">{row.remarks}</Text>}<View style={styles.activityActions}><Pressable disabled={!row.phone} onPress={() => call(row)} style={[styles.activityCall, { backgroundColor: theme.surfaceRaised, opacity: row.phone ? 1 : 0.4 }]}><Ionicons name="call" size={16} color={theme.text} /><Text style={[styles.activityActionText, { color: theme.text }]} fontCategory="label">Call</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel={`Follow up ${row.customer || 'customer'}`} onPress={() => onFollowup(row)} style={[styles.activityFollowup, { backgroundColor: theme.primary }]}><Ionicons name="create-outline" size={16} color="#FFF" /><Text style={styles.activityFollowupText} fontCategory="content">Follow Up</Text></Pressable>{scheduled && <Pressable disabled={!row.phone} onPress={() => remind(row)} style={[styles.activityReminderButton, { opacity: row.phone ? 1 : 0.4 }]}><Ionicons name="logo-whatsapp" size={17} color="#FFF" /><Text style={styles.activityReminderText} fontCategory="label">Reminder</Text></Pressable>}</View></View>) : <View style={styles.activityEmpty}><Ionicons name="calendar-outline" size={34} color={theme.textMuted} /><Text style={[styles.activityEmptyText, { color: theme.textMuted }]} fontCategory="content">No {singular}s found.</Text></View>}</ScrollView></View></ModalSafeAreaView></Modal>;
}

function activityDate(value?: string) { if (!value) return '—'; const date = new Date(value); return Number.isNaN(date.getTime()) ? value : date.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); }

function localDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatDashboardDate(date: Date) {
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatDashboardTime(date: Date) {
  return date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });
}

function recentConversationTime(value?: string) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const today = new Date();
  const sameDay = localDateKey(date) === localDateKey(today);
  return sameDay
    ? date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
    : date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: '#02070D',
  },
  shell: {
    flex: 1,
    width: '100%',
    maxWidth: 520,
    backgroundColor: colors.background,
  },
  scrollContent: {
    paddingBottom: 20,
  },
  hero: {
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 18,
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceBorder,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  fixedTopBar: {
    minHeight: 64,
    paddingHorizontal: 15,
    borderBottomWidth: 1,
    zIndex: 10,
    elevation: 8,
  },
  brandBlock: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  brandMark: {
    width: 52,
    height: 44,
  },
  brandName: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  brandSubtitle: {
    marginTop: 1,
    color: colors.textMuted,
    fontSize: 12,
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  notification: {
    position: 'relative',
  },
  notificationBadge: {
    position: 'absolute',
    top: -10,
    right: -10,
    minWidth: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: '#EF4444',
  },
  notificationText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  avatar: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#324156',
    backgroundColor: '#0D1724',
  },
  avatarText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  online: {
    position: 'absolute',
    right: -1,
    bottom: 1,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: colors.background,
    backgroundColor: '#00B879',
  },
  greeting: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '700',
  },
  welcome: {
    marginTop: 3,
    color: colors.textMuted,
    fontSize: 14,
  },
  summaryRow: {
    marginTop: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  greetingCopy: {
    flex: 1,
    minWidth: 0,
  },
  dateButton: {
    flexShrink: 0,
    paddingHorizontal: 11,
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    backgroundColor: '#0B1623',
  },
  dateText: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '500',
  },
  sectionHeader: {
    marginHorizontal: 20,
    marginTop: 16,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  sectionTitle: {
    flexShrink: 1,
    fontSize: 18,
    fontWeight: '600',
  },
  compactSearch: {
    width: '43%',
    maxWidth: 190,
    height: 36,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderRadius: 11,
    borderWidth: 1,
  },
  compactSearchText: {
    flex: 1,
    fontSize: 14,
  },
  metricsGrid: {
    paddingHorizontal: 16,
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: 8,
    rowGap: 12,
  },
  dashboardError: {
    marginHorizontal: 20,
    marginBottom: 10,
    fontSize: 14,
  },
  activitySection: { marginHorizontal: 16, marginTop: 17 }, activitySectionTitle: { marginBottom: 10, fontSize: 17, fontWeight: '700' }, activityGrid: { flexDirection: 'row', gap: 10 }, activityCard: { flex: 1, minWidth: 0, padding: 11, borderRadius: 16, borderWidth: 1 }, activityCardHead: { flexDirection: 'row', alignItems: 'center', gap: 7 }, activityIcon: { width: 31, height: 31, alignItems: 'center', justifyContent: 'center', borderRadius: 10 }, activityTitle: { flex: 1, fontSize: 14, fontWeight: '700' }, activityCounts: { marginTop: 10, flexDirection: 'row', gap: 7 }, activityCount: { flex: 1, minWidth: 0, height: 58, alignItems: 'center', justifyContent: 'center', borderRadius: 11, borderWidth: 1 }, activityCountLabel: { fontSize: 12 }, activityCountValue: { marginTop: 3, fontSize: 20, fontWeight: '800' }, activityReminder: { marginTop: 9, fontSize: 12 }, activityLoading: { minHeight: 118, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, borderRadius: 16, borderWidth: 1 }, activityLoadingText: { fontSize: 14 },
  activityOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#00000088' }, activitySheet: { width: '100%', maxWidth: 520, height: '82%', alignSelf: 'center', borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, overflow: 'hidden' }, activitySheetHead: { minHeight: 74, paddingVertical: 12, flexShrink: 0, paddingHorizontal: 17, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1 }, activitySheetTitle: { fontSize: 22, fontWeight: '800' }, activitySheetSubtitle: { marginTop: 3, fontSize: 12 }, activityTabsScroller: { flexGrow: 0, flexShrink: 0, height: 55 }, activityTabs: { height: 55, paddingHorizontal: 10, alignItems: 'center', gap: 7 }, activityTab: { minHeight: 37, paddingVertical: 6, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center', borderRadius: 19, borderWidth: 1 }, activityTabText: { fontSize: 14 }, activityTabCount: { fontWeight: '800' }, activityListScroller: { flex: 1, minHeight: 0 }, activityRows: { paddingHorizontal: 14, paddingBottom: 20 }, activityRowsEmpty: { flexGrow: 1 }, activityRow: { paddingVertical: 14, borderBottomWidth: 1 }, activityRowHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 9 }, activityCustomer: { flex: 1, fontSize: 14, fontWeight: '800' }, activityDate: { maxWidth: 145, textAlign: 'right', fontSize: 12, fontWeight: '700' }, activityProject: { marginTop: 7, fontSize: 14 }, activityMeta: { marginTop: 6, fontSize: 12 }, activityRemark: { marginTop: 8, fontSize: 14, lineHeight: 19 }, activityActions: { marginTop: 12, flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, activityCall: { height: 42, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, borderRadius: 9 }, activityActionText: { fontSize: 14, fontWeight: '800' }, activityFollowup: { height: 42, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, borderRadius: 9 }, activityFollowupText: { color: '#FFF', fontSize: 14, fontWeight: '800' }, activityReminderButton: { flex: 1, height: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, borderRadius: 9, backgroundColor: '#159447' }, activityReminderText: { color: '#FFF', fontSize: 12, fontWeight: '800' }, activityEmpty: { flex: 1, minHeight: 220, alignItems: 'center', justifyContent: 'center', gap: 10 }, activityEmptyText: { fontSize: 14 }, workflowSafe: { flex: 1, alignItems: 'center' }, workflowShell: { flex: 1, width: '100%', maxWidth: 520 }, workflowContent: { padding: 16, paddingBottom: 30 },
  recentCard: {
    marginHorizontal: 16,
    marginTop: 16,
    paddingHorizontal: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  recentHeader: {
    height: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  recentTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '600',
  },
  viewAll: {
    color: colors.primary,
    fontSize: 14,
    fontWeight: '600',
  },
  recentEmpty: { minHeight: 88, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, borderTopWidth: 1, borderTopColor: colors.divider },
  recentEmptyText: { fontSize: 14 },
  searchOverlay: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 72,
    justifyContent: 'flex-start',
    backgroundColor: '#00000080',
  },
  searchPopup: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    padding: 20,
    maxHeight: '82%',
    borderRadius: 20,
    borderWidth: 1,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0.42,
    shadowRadius: 30,
    elevation: 20,
  },
  searchPopupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  searchPopupTitle: {
    fontSize: 21,
    fontWeight: '700',
  },
  searchClose: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
    borderWidth: 1,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.24,
    shadowRadius: 7,
    elevation: 5,
  },
  searchInputWrap: {
    height: 54,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 3,
  },
  searchInput: {
    flex: 1,
    height: '100%',
    fontSize: 15,
    borderWidth: 0,
    outlineColor: 'transparent',
    outlineStyle: 'solid',
    outlineWidth: 0,
  },
  searchResultsScroll: {
    flexGrow: 0,
    marginTop: 4,
  },
});
