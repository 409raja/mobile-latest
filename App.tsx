import { BookingKycScreen } from './src/screens/BookingKycScreen';
import { InventoriesScreen } from './src/screens/InventoriesScreen';
import { EmployeePermissionsProvider } from './src/components/EmployeePermissions';
import { ReactNode, useEffect, useState } from 'react';
import { AppState, Platform, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView as SystemSafeAreaView, initialWindowMetrics } from 'react-native-safe-area-context';

import { DashboardScreen } from './src/screens/DashboardScreen';
import { SuperAdminDashboardScreen } from './src/screens/SuperAdminDashboardScreen';
import { AttendanceScreen } from './src/screens/AttendanceScreen';
import { LeadListScreen } from './src/screens/LeadListScreen';
import { TransferScreen } from './src/screens/TransferScreen';
import { ChatScreen } from './src/screens/ChatScreen';
import { LeadFormScreen } from './src/screens/LeadFormScreen';
import { LoginScreen } from './src/screens/LoginScreen';
import { ReportsScreen } from './src/screens/ReportsScreen';
import { WhatsAppAcceptedConversation, WhatsAppAgentNotifier } from './src/components/WhatsAppAgentNotifier';
import { AppHeader } from './src/components/AppHeader';
import { getAccessToken, getStoredUser, saveStoredUser, StoredUser } from './src/services/session';
import { colors, lightColors } from './src/theme/colors';
import { LeadMetric } from './src/types/lead';
import { CRM_ROUTES } from './src/types/navigation';
import { FontSettingsProvider } from './src/font/FontSettingsContext';
import { useAppNavigation } from './src/hooks/useAppNavigation';
import { RouteAccess } from './src/components/RouteAccess';
import { AttendancePages, LeavePages } from './src/screens/AttendancePages';
import { RESOURCES, ResourcePages } from './src/screens/ResourcePages';
import { CreateLoginPage, DeviceApprovalPage, MenuRolesPage, SalesAssistantPage } from './src/screens/ManagementPages';
import { EnquiryPages } from './src/screens/EnquiryPages';
import { AutomationPage, WhatsAppAnalyticsPage } from './src/screens/AutomationPages';
import { Modal } from 'react-native';
import { AppFeedback } from './src/components/AppFeedback';
import { onSessionExpired } from './src/services/ui-state';
import { onNotificationChat } from './src/services/notification-chat';
import { onBookingKycNotification } from './src/services/notification-booking-kyc';
import { NativePushNotifications } from './src/components/NativePushNotifications';
import { apiFetch } from './src/services/api';
import { clearLeadCategory, readLeadCategory, saveLeadCategory } from './src/services/lead-category';
import { AccountsPage } from './src/screens/AccountsPage';

export default function App() {
  return <SafeAreaProvider initialMetrics={initialWindowMetrics}><FontSettingsProvider><AppContent /></FontSettingsProvider></SafeAreaProvider>;
}

function AppContent() {
  const [sessionExpired, setSessionExpired] = useState(false);
  useEffect(() => onSessionExpired(() => setSessionExpired(true)), []);
  const [isDark, setIsDark] = useState(false);
  const [signedOut, setSignedOut] = useState(true);
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<StoredUser | null>(null);
  const [leadMetric, setLeadMetric] = useState<LeadMetric>('new');
  const [pushChatId, setPushChatId] = useState<string | null>(null);
  const [bookingAlertId, setBookingAlertId] = useState<string | null>(null);
  const [acceptedWhatsApp, setAcceptedWhatsApp] = useState<WhatsAppAcceptedConversation | null>(null);
  const { activeTab, navigateTo, goBack, resetNavigation } = useAppNavigation(signedOut);
  const theme = isDark ? colors : lightColors;
  useEffect(() => onNotificationChat(conversation => { setAcceptedWhatsApp(conversation); navigateTo('Chat'); }), [navigateTo]);
  useEffect(() => onBookingKycNotification(id => { setBookingAlertId(id); navigateTo('BookingKyc'); }), [navigateTo]);

  useEffect(() => {
    void Promise.all([getAccessToken(), getStoredUser()]).then(async ([token, storedUser]) => {
      if (token && storedUser) { setLeadMetric(await readLeadCategory(storedUser.id)); setCurrentUser(storedUser); setSignedOut(false); }
    }).finally(() => setAuthReady(true));
  }, []);

  useEffect(() => {
    if (signedOut) return;
    let active = true;
    const refreshProfile = async () => {
      try {
        const [profile, company, stored] = await Promise.all([
          apiFetch<StoredUser>('/auth/profile'),
          apiFetch<{ id?: string; name?: string } | null>('/companies/me').catch(() => null),
          getStoredUser(),
        ]);
        profile.company_name = company?.name?.trim() || (stored?.id === profile.id && stored?.company_id === profile.company_id ? stored?.company_name : undefined);
        if (active && profile.id) { setCurrentUser(profile); await saveStoredUser(profile); }
      } catch { /* Keep the saved profile when offline. */ }
    };
    void refreshProfile();
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') void refreshProfile(); });
    return () => { active = false; subscription.remove(); };
  }, [signedOut, activeTab]);

  if (!authReady) {
    return <AndroidSafeArea backgroundColor={theme.background}><SafeAreaView style={styles.signedOut}><Text style={[styles.signedOutText, { color: theme.textMuted }]}>Loading TrackLead...</Text></SafeAreaView></AndroidSafeArea>;
  }

  if (signedOut) {
    return <AndroidSafeArea backgroundColor={theme.background}><LoginScreen isDark={isDark} onLogin={(loggedInUser) => { void clearLeadCategory(); setLeadMetric('new'); setCurrentUser(loggedInUser); setSignedOut(false); }} theme={theme} /></AndroidSafeArea>;
  }

  let screen;
  const isSuperAdmin = String(currentUser?.role || '').toLowerCase() === 'super_admin';

  if (isSuperAdmin) {
    screen = <SuperAdminDashboardScreen user={currentUser} onLogout={() => { void clearLeadCategory(); setLeadMetric('new'); setCurrentUser(null); resetNavigation(); setSignedOut(true); }} />;
  } else if (activeTab === 'BookingKyc') {
    screen = <BookingKycScreen theme={theme} onBack={goBack} requestedSubmissionId={bookingAlertId} onRequestConsumed={() => setBookingAlertId(null)} />;
  } else if (activeTab === 'Inventories') {
    screen = <InventoriesScreen theme={theme} onBack={goBack} />;
  } else if (activeTab in CRM_ROUTES) {
    const props = { theme, user: currentUser, onBack: goBack, tab: activeTab };
    let page;
    if (['AttendanceReport', 'EmployeeAttendance', 'AttendanceCalendar', 'AttendanceGraph', 'LiveAttendance', 'Salary'].includes(activeTab)) page = <AttendancePages {...props} />;
    else if (activeTab === 'LeaveRequests' || activeTab === 'ApplyLeave') page = <LeavePages {...props} />;
    else if (RESOURCES[activeTab]) page = <ResourcePages {...props} />;
    else if (activeTab === 'CreateLogin') page = <CreateLoginPage {...props} />;
    else if (activeTab === 'DeviceApproval') page = <DeviceApprovalPage {...props} />;
    else if (activeTab === 'MenuRoles') page = <MenuRolesPage {...props} />;
    else if (activeTab === 'SalesAssistant') page = <SalesAssistantPage {...props} />;
    else if (activeTab === 'Search' || activeTab === 'DailyEnquiry') page = <EnquiryPages {...props} />;
    else if (activeTab === 'DailyWork') page = <ReportsScreen initialReport="daily" routeTab="DailyWork" onBack={goBack} isDark={isDark} onNavigate={navigateTo} theme={theme} user={currentUser} />;
    else if (activeTab === 'Automation') page = <AutomationPage {...props} isDark={isDark} onNavigate={navigateTo} />;
    else if (activeTab === 'WhatsAppAnalytics') page = <WhatsAppAnalyticsPage {...props} />;
    else if (activeTab === 'Accounts') page = <AccountsPage {...props} />;
    screen = <RouteAccess key={activeTab} tab={activeTab} user={currentUser} theme={theme} onBack={goBack}>{page}</RouteAccess>;
  } else if (activeTab === 'Attendance') {
    screen = (
      <AttendanceScreen
        activeTab={activeTab}
        isDark={isDark}
        onNavigate={navigateTo}
        theme={theme}
      />
    );
  } else if (activeTab === 'Form') {
    screen = <LeadFormScreen isDark={isDark} onNavigate={navigateTo} theme={theme} />;
  } else if (activeTab === 'Leads') {
    screen = (
      <LeadListScreen
        activeTab={activeTab}
        isDark={isDark}
        metric={leadMetric}
        onNavigate={navigateTo}
        theme={theme}
        user={currentUser}
      />
    );
  } else if (activeTab === 'Transfer') {
    screen = (
      <TransferScreen
        isDark={isDark}
        onNavigate={navigateTo}
        theme={theme}
        user={currentUser}
      />
    );
  } else if (activeTab === 'Reports') {
    screen = <ReportsScreen isDark={isDark} onNavigate={navigateTo} theme={theme} user={currentUser} />;
  } else if (activeTab === 'Chat') {
    screen = <ChatScreen initialChatId={pushChatId} onInitialChatOpened={() => setPushChatId(null)} initialWhatsApp={acceptedWhatsApp} onInitialWhatsAppOpened={() => setAcceptedWhatsApp(null)} isDark={isDark} onNavigate={navigateTo} theme={theme} user={currentUser} />;
  } else {
    screen = <DashboardScreen onProfileUpdated={setCurrentUser}
      activeTab="Dashboard"
      isDark={isDark}
      onLogout={() => { void clearLeadCategory(); setLeadMetric('new'); setCurrentUser(null); resetNavigation(); setSignedOut(true); }}
      onNavigate={navigateTo}
      onOpenLeadMetric={(metric) => {
        setLeadMetric(metric);
        void saveLeadCategory(metric, currentUser?.id);
        navigateTo('Leads');
      }}
      onOpenTransfer={() => navigateTo('Transfer')}
      onToggleTheme={() => setIsDark((current) => !current)}
      user={currentUser}
    />;
  }

  return (
    <EmployeePermissionsProvider user={currentUser}><AndroidSafeArea backgroundColor={theme.background}>
      <Modal transparent animationType="fade" visible={sessionExpired} onRequestClose={() => {}}><View style={{ flex: 1, backgroundColor: '#000000AA', justifyContent: 'center', padding: 24 }}><View style={{ backgroundColor: theme.background, borderRadius: 20 }}><AppFeedback kind="session" theme={theme} onAction={() => { setSessionExpired(false); setCurrentUser(null); resetNavigation(); setSignedOut(true); }} /></View></View></Modal>
      {!isSuperAdmin && activeTab !== 'Dashboard' && <AppHeader onProfileUpdated={setCurrentUser} activeTab={activeTab} isDark={isDark} onHome={() => navigateTo('Dashboard')} onLogout={() => { setCurrentUser(null); resetNavigation(); setSignedOut(true); }} onNavigate={navigateTo} onToggleTheme={() => setIsDark((current) => !current)} theme={theme} user={currentUser} />}
      <View style={styles.screen}>{screen}</View>
      <NativePushNotifications userKey={currentUser?.id} onBookingKyc={id => { setBookingAlertId(id); navigateTo('BookingKyc'); }} onChat={id => { setPushChatId(id); navigateTo('Chat'); }} onWhatsApp={id => { void apiFetch<WhatsAppAcceptedConversation[]>('/notification-center/whatsapp/conversations').then(rows => { const conversation = rows.find(row => row.lead_id === id); if (conversation) { setAcceptedWhatsApp(conversation); navigateTo('Chat'); } }).catch(() => navigateTo('Chat')); }} />
      <WhatsAppAgentNotifier enabled={activeTab !== 'Chat'} onOpenChat={(conversation) => { setAcceptedWhatsApp(conversation); navigateTo('Chat'); }} theme={theme} />
    </AndroidSafeArea></EmployeePermissionsProvider>
  );
}

function AndroidSafeArea({ backgroundColor, children }: { backgroundColor: string; children: ReactNode }) {
  return <SystemSafeAreaView edges={Platform.OS === 'android' ? ['top', 'right', 'bottom', 'left'] : []} style={[styles.app, { backgroundColor }]}>{children}</SystemSafeAreaView>;
}

const styles = StyleSheet.create({
  app: { flex: 1 },
  screen: { flex: 1 },
  signedOut: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  signedOutContent: { paddingHorizontal: 28, alignItems: 'center' },
  signedOutTitle: { fontSize: 24, fontWeight: '700' },
  signedOutText: { marginTop: 8, textAlign: 'center', fontSize: 14 },
});
