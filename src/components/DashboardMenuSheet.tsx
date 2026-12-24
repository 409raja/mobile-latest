import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '../font/AppTypography';
import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Image, useWindowDimensions, Modal, Pressable, ScrollView, StyleSheet, View,  } from 'react-native';

import { useFontSettings } from '../font/FontSettingsContext';
import { apiFetch } from '../services/api';
import { getStoredUser, StoredUser } from '../services/session';
import { ThemeColors } from '../theme/colors';
import { AppTab, tabForPath } from '../types/navigation';
import permissionMenu from '../data/permission-menu.json';

type RolePermissionResponse = { allowed_labels?: string[]; permissions?: boolean[] };
type PermissionNode = { label: string; children?: PermissionNode[] };
function flattenPermissions(nodes: PermissionNode[]): PermissionNode[] { return nodes.flatMap(node => [node, ...flattenPermissions(node.children || [])]); }
type DashboardMenuItem = {
  category: string;
  href?: string;
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  nativeTab?: AppTab;
  section: string;
};

type Props = {
  onClose: () => void;
  onNavigate: (tab: AppTab) => void;
  theme: ThemeColors;
  visible: boolean;
};

const ROLE_PERMISSION_CATEGORIES = ['Admin', 'Employee/Login', 'Set Up', 'Enquiry', 'Email/SMS', 'Attendance', 'Automation', 'Account'] as const;

const SECTION_META: Record<string, { icon: keyof typeof Ionicons.glyphMap; note: string; title: string }> = {
  Mobile: { icon: 'phone-portrait-outline', note: 'Daily app shortcuts', title: 'Mobile' },
  Attendance: { icon: 'calendar-outline', note: 'Attendance, leave and live tracking', title: 'Attendance' },
  'Employee/Login': { icon: 'people-outline', note: 'Employee login and device access', title: 'Employee' },
  'Set Up': { icon: 'settings-outline', note: 'Projects, unit types and payment plans', title: 'Set Up' },
  Enquiry: { icon: 'search-outline', note: 'Lead work, enquiry and search tools', title: 'Enquiry' },
  Admin: { icon: 'shield-outline', note: 'Roles and permission settings', title: 'Admin' },
  Automation: { icon: 'flash-outline', note: 'Automation and WhatsApp AI tools', title: 'Automation' },
  Account: { icon: 'cash-outline', note: 'Customer account and salary tools', title: 'Account' },
};

const ITEM_NOTES: Record<string, string> = {
  Dashboard: 'Open mobile dashboard',
  Inventories: 'Project units and availability',
  Form: 'Create a new enquiry',
  Followup: 'Open lead follow ups',
  Transfer: 'Transfer lead ownership',
  Chat: 'Open team and WhatsApp chat',
  Reports: 'Open mobile reports',
  Attendance: 'Mark and view attendance',
  'Attendance Report': 'View attendance reports',
  'Employee Attendance': 'Employee-wise attendance status',
  'Leave Requests': 'Review leave requests',
  'Apply Leave': 'Submit a leave request',
  'Live Attendance': 'Track live attendance',
  'Calendar-View': 'Attendance calendar view',
  'Graph Dashboard': 'Attendance graph dashboard',
  Master: 'Employee setup/master data',
  'Add/Edit Employee': 'Manage employee records',
  'Create Login': 'Create employee login access',
  'View Login': 'View existing login users',
  'Device Approval': 'Approve or block login devices',
  'Add Project': 'Create or update projects',
  'AI Sales Assistant': 'Configure sales assistant',
  'Global Unit Type': 'Manage global unit types',
  'Project Unit Type': 'Manage project unit types',
  'Payment Plan Creation': 'Create payment plans',
  'Daily Work': 'Saved follow-up activity',
  'Daily Enquiry': 'Daily enquiry report',
  Search: 'Search CRM enquiries',
  'Role Creation': 'Create and manage roles',
  'Set Menu Role Wise': 'Assign role-wise menu access',
  'Automation Center': 'Manage CRM automations',
  'WhatsApp & AI Analytics': 'WhatsApp and AI performance',
  'Customer Details': 'Customer account records',
  'Salary Calculation': 'Salary and payout tools',
};

const DASHBOARD_MENU: DashboardMenuItem[] = [
  { section: 'Mobile', category: 'Mobile', label: 'Dashboard', nativeTab: 'Dashboard', icon: 'grid-outline' },
  { section: 'Mobile', category: 'Enquiry', label: 'Form', nativeTab: 'Form', href: '/dashboard-cms/enquiry/form', icon: 'document-text-outline' },
  { section: 'Mobile', category: 'Enquiry', label: 'Followup', nativeTab: 'Leads', href: '/dashboard-cms/enquiry/followup', icon: 'time-outline' },
  { section: 'Mobile', category: 'Enquiry', label: 'Transfer', nativeTab: 'Transfer', href: '/dashboard-cms/enquiry/transfer', icon: 'swap-horizontal-outline' },
  { section: 'Mobile', category: 'Mobile', label: 'My Submissions / Approvals', nativeTab: 'BookingKyc', icon: 'clipboard-outline' },
  { section: 'Mobile', category: 'Mobile', label: 'Inventories', nativeTab: 'Inventories', icon: 'cube-outline' },
  { section: 'Mobile', category: 'Mobile', label: 'Chat', nativeTab: 'Chat', icon: 'chatbubble-ellipses-outline' },
  { section: 'Mobile', category: 'Mobile', label: 'Reports', nativeTab: 'Reports', icon: 'bar-chart-outline' },
  { section: 'Attendance', category: 'Attendance', label: 'Attendance', nativeTab: 'Attendance', href: '/dashboard-cms/attendance', icon: 'calendar-outline' },
  { section: 'Attendance', category: 'Attendance', label: 'Attendance Report', href: '/dashboard-cms/attendance/report', icon: 'document-text-outline' },
  { section: 'Attendance', category: 'Attendance', label: 'Employee Attendance', href: '/dashboard-cms/attendance/employees', icon: 'people-outline' },
  { section: 'Attendance', category: 'Attendance', label: 'Leave Requests', href: '/dashboard-cms/attendance/leave/requests', icon: 'reader-outline' },
  { section: 'Attendance', category: 'Attendance', label: 'Apply Leave', href: '/dashboard-cms/attendance/leave/apply', icon: 'add-outline' },
  { section: 'Attendance', category: 'Attendance', label: 'Live Attendance', href: '/dashboard-cms/attendance/live', icon: 'pulse-outline' },
  { section: 'Attendance', category: 'Attendance', label: 'Calendar-View', href: '/dashboard-cms/attendance/calendar', icon: 'calendar-number-outline' },
  { section: 'Attendance', category: 'Attendance', label: 'Graph Dashboard', href: '/dashboard-cms/attendance/graph', icon: 'analytics-outline' },
  { section: 'Employee/Login', category: 'Employee/Login', label: 'Primary Data', href: '/dashboard-cms/employee-login/setup', icon: 'server-outline' },
  { section: 'Employee/Login', category: 'Employee/Login', label: 'Add/Edit Employee', href: '/dashboard-cms/employee-login/employee', icon: 'person-add-outline' },
  { section: 'Employee/Login', category: 'Employee/Login', label: 'Create Login', href: '/dashboard-cms/employee-login/login/create', icon: 'key-outline' },
  { section: 'Employee/Login', category: 'Employee/Login', label: 'View Login', href: '/dashboard-cms/employee-login/login/view', icon: 'eye-outline' },
  { section: 'Employee/Login', category: 'Employee/Login', label: 'Device Approval', href: '/dashboard-cms/employee-login/security/devices', icon: 'phone-portrait-outline' },
  { section: 'Set Up', category: 'Set Up', label: 'Add Project', href: '/dashboard-cms/setup/projects', icon: 'business-outline' },
  { section: 'Set Up', category: 'Set Up', label: 'AI Sales Assistant', href: '/dashboard-cms/setup/ai-sales-assistant', icon: 'sparkles-outline' },
  { section: 'Set Up', category: 'Set Up', label: 'Global Unit Type', href: '/dashboard-cms/setup/global-unit-types', icon: 'layers-outline' },
  { section: 'Set Up', category: 'Set Up', label: 'Project Unit Type', href: '/dashboard-cms/setup/project-unit-types', icon: 'albums-outline' },
  { section: 'Set Up', category: 'Set Up', label: 'Payment Plan Creation', href: '/dashboard-cms/setup/payment-plans', icon: 'card-outline' },
  { section: 'Enquiry', category: 'Enquiry', label: 'Daily Work', href: '/dashboard-cms/reports/team/daily-work', icon: 'pulse-outline' },
  { section: 'Enquiry', category: 'Enquiry', label: 'Daily Enquiry', href: '/dashboard-cms/reports/team/daily-enquiry', icon: 'today-outline' },
  { section: 'Enquiry', category: 'Enquiry', label: 'Search', href: '/dashboard-cms/enquiry/search', icon: 'search-outline' },
  { section: 'Admin', category: 'Admin', label: 'Role Creation', href: '/dashboard-cms/rbac/roles', icon: 'shield-outline' },
  { section: 'Admin', category: 'Admin', label: 'Set Menu Role Wise', href: '/dashboard-cms/rbac/menu-role', icon: 'checkbox-outline' },
  { section: 'Automation', category: 'Automation', label: 'Automation Center', href: '/dashboard-cms/automation/automation-center', icon: 'flash-outline' },
  { section: 'Automation', category: 'Automation', label: 'WhatsApp & AI Analytics', href: '/dashboard-cms/automation/whatsapp-ai-analytics', icon: 'logo-whatsapp' },
  { section: 'Account', category: 'Account', label: 'Customer Details', href: '/dashboard-cms/account', icon: 'people-circle-outline' },
  { section: 'Account', category: 'Account', label: 'Salary Calculation', href: '/dashboard-cms/account/salary-calculation', icon: 'cash-outline' },
];

function isPrivileged(role?: string) {
  return ['admin', 'administrator', 'customer_admin', 'super_admin'].includes(String(role || '').trim().toLowerCase());
}

function normalizeLabel(label: string) {
  return label.replace(/[›‹]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
}

export function DashboardMenuSheet({ onClose, onNavigate, theme, visible }: Props) {
  const { size } = useFontSettings();
  const { width } = useWindowDimensions();
  const drawerWidth = width * 0.75;
  const slide = useRef(new Animated.Value(-drawerWidth)).current;
  useEffect(() => { if (visible) { slide.setValue(-drawerWidth); Animated.timing(slide, { toValue: 0, duration: 220, useNativeDriver: true }).start(); } }, [visible, drawerWidth, slide]);
  const [user, setUser] = useState<StoredUser | null>(null);
  const [allowedLabels, setAllowedLabels] = useState<Set<string> | null>(null);
  const [loading, setLoading] = useState(false);
  const [openSection, setOpenSection] = useState('');

  useEffect(() => {
    if (!visible) return;
    setOpenSection('');
    void getStoredUser().then((storedUser) => {
      setUser(storedUser);
      if (!storedUser || isPrivileged(storedUser.role)) {
        setAllowedLabels(null);
        return;
      }
      setLoading(true);
      Promise.all(ROLE_PERMISSION_CATEGORIES.map((category) => apiFetch<RolePermissionResponse>(`/role-permissions?role=${encodeURIComponent(String(storedUser.role || ''))}&category=${encodeURIComponent(category)}`)))
        .then((records) => setAllowedLabels(new Set(records.flatMap((record, index) => record.allowed_labels?.length ? record.allowed_labels : flattenPermissions(permissionMenu.find(section => section.label === ROLE_PERMISSION_CATEGORIES[index])?.items || []).filter((_, nodeIndex) => record.permissions?.[nodeIndex]).map(node => node.label)).map(normalizeLabel))))
        .catch(() => setAllowedLabels(new Set()))
        .finally(() => setLoading(false));
    });
  }, [visible]);

  const groupedMenu = useMemo(() => {
    const items = DASHBOARD_MENU.filter((item) => {
      if (item.section === 'Mobile') return true;
      if (isPrivileged(user?.role)) return true;
      if (!allowedLabels) return false;
      return allowedLabels.has(normalizeLabel(item.label));
    });
    return items.reduce<Record<string, DashboardMenuItem[]>>((groups, item) => {
      groups[item.section] = groups[item.section] || [];
      groups[item.section].push(item);
      return groups;
    }, {});
  }, [allowedLabels, user?.role]);

  function openItem(item: DashboardMenuItem) {
    const tab = item.nativeTab || (item.href ? tabForPath(item.href) : null);
    if (!tab) return;
    onClose();
    onNavigate(tab);
  }

  return (
    <Modal animationType="none" onRequestClose={onClose} transparent visible={visible}>
      <SafeAreaView style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <Animated.View style={[styles.sheet, { width: drawerWidth, transform: [{ translateX: slide }], backgroundColor: theme.background, borderColor: theme.surfaceBorder }]}>
          <View style={[styles.header, { borderBottomColor: theme.divider }]}>
            <View style={styles.brand}>
              <View style={styles.brandMark}>
                <Image accessibilityLabel="TrackLead logo" source={require('../../assets/company-logo-transparent.png')} resizeMode="contain" style={styles.logo} />
              </View>
              <View style={styles.brandCopy}>
                <Text style={[styles.title, { color: theme.text, fontSize: size('header', 19) }]}>TrackLead</Text>
                <Text style={[styles.subtitle, { color: theme.textMuted, fontSize: size('label', 12) }]}>{user?.company_name || 'Real Estate CRM'}</Text>
              </View>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Close menu" hitSlop={8} onPress={onClose} style={[styles.closeButton, { backgroundColor: theme.surface }]}>
              <Ionicons name="close" size={22} color={theme.text} />
            </Pressable>
          </View>
          <View style={styles.navigationHeading}>
            <Text style={[styles.navigationTitle, { color: theme.text }]} fontCategory="menu">Workspace menu</Text>
            <Text style={[styles.subtitle, { color: theme.textMuted }]} fontCategory="label">Quick access to your CRM</Text>
          </View>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            {loading ? (
              <View style={styles.loading}><ActivityIndicator color={theme.primary} /><Text style={[styles.loadingText, { color: theme.textMuted }]} fontCategory="content">Loading menu...</Text></View>
            ) : (
              Object.entries(groupedMenu).map(([section, items]) => {
                const expanded = openSection === section;
                return (
                  <View
                    key={section}
                    style={[
                      styles.accordionGroup,
                      {
                        backgroundColor: expanded ? `${theme.primary}10` : theme.surface,
                        borderColor: expanded ? theme.primary : theme.surfaceBorder,
                      },
                    ]}
                  >
                    {expanded && <View style={[styles.activeStripe, { backgroundColor: theme.primary }]} />}
                    <Pressable accessibilityRole="button" accessibilityLabel={`${SECTION_META[section]?.title || section} section`} accessibilityState={{ expanded }} onPress={() => setOpenSection((current) => current === section ? '' : section)} style={[styles.sectionRow, expanded && styles.sectionRowExpanded]}>
                      <View style={[styles.sectionIcon, { backgroundColor: expanded ? theme.primary : `${theme.primary}1F` }]}>
                        <Ionicons name={SECTION_META[section]?.icon || 'apps-outline'} size={21} color={expanded ? '#FFFFFF' : theme.primary} />
                      </View>
                      <View style={styles.sectionCopy}>
                        <Text style={[styles.sectionTitle, { color: theme.text, fontSize: size('menu', 15) }]}>{SECTION_META[section]?.title || section}</Text>
                        <Text style={[styles.sectionNote, { color: expanded ? theme.primary : theme.textMuted, fontSize: size('label', 12) }]}>{SECTION_META[section]?.note || `${items.length} options`}</Text>
                      </View>
                      <View style={[styles.countBadge, { backgroundColor: expanded ? `${theme.primary}22` : theme.surfaceRaised }]}>
                        <Text style={[styles.countText, { color: expanded ? theme.primary : theme.textMuted }]} fontCategory="content">{items.length}</Text>
                      </View>
                      <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={19} color={expanded ? theme.primary : theme.textMuted} />
                    </Pressable>
                    {expanded && (
                      <View style={[styles.subMenuWrap, { backgroundColor: theme.background }]}>
                        <View style={[styles.subMenuRail, { backgroundColor: `${theme.primary}45` }]} />
                        <View style={[styles.subMenu, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
                          {items.map((item, index) => (
                            <View key={`${section}-${item.label}`}>
                              {index > 0 && <View style={[styles.divider, { backgroundColor: theme.divider }]} />}
                              <MenuButton icon={item.icon} label={item.label} note={ITEM_NOTES[item.label] || 'Open in mobile app'} onPress={() => openItem(item)} theme={theme} />
                            </View>
                          ))}
                        </View>
                      </View>
                    )}
                  </View>
                );
              })
            )}
          </ScrollView>
        </Animated.View>
      </SafeAreaView>
    </Modal>
  );
}

function MenuButton({ icon, label, note, onPress, tag, theme }: { icon: keyof typeof Ionicons.glyphMap; label: string; note?: string; onPress: () => void; tag?: string; theme: ThemeColors }) {
  const { size } = useFontSettings();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.menuRow}>
      <View style={[styles.menuIcon, { backgroundColor: `${theme.primary}1F` }]}>
        <Ionicons name={icon} size={20} color={theme.primary} />
      </View>
      <View style={styles.menuCopy}>
        <Text style={[styles.menuText, { color: theme.text, fontSize: size('menu', 14) }]}>{label}</Text>
        {!!note && <Text style={[styles.note, { color: theme.textMuted, fontSize: size('label', 12) }]}>{note}</Text>}
      </View>
      {tag ? <Text style={[styles.tag, { color: theme.textMuted, borderColor: theme.surfaceBorder, fontSize: size('label', 12) }]}>{tag}</Text> : null}
      <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, alignItems: 'flex-start', backgroundColor: '#00000080' },
  sheet: { height: '100%', borderTopRightRadius: 20, borderBottomRightRadius: 20, borderWidth: 1, overflow: 'hidden' },
  header: { flexShrink: 0, minHeight: 88, paddingVertical: 16, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, borderBottomWidth: 1 },
  brand: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandMark: { width: 58, height: 52, borderRadius: 12, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E8E5DB', alignItems: 'center', justifyContent: 'center' },
  logo: { width: 52, height: 42 },
  brandCopy: { flex: 1, minWidth: 0 },
  navigationHeading: { flexShrink: 0, paddingHorizontal: 16, paddingTop: 18, paddingBottom: 4 },
  navigationTitle: { fontSize: 14, fontWeight: '700' },
  title: { fontSize: 22, fontWeight: '800' },
  subtitle: { marginTop: 2, fontSize: 12 },
  closeButton: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 19 },
  content: { paddingHorizontal: 16, paddingBottom: 32 },
  accordionGroup: { position: 'relative', marginTop: 12, borderRadius: 16, borderWidth: 1, overflow: 'hidden' },
  activeStripe: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 4 },
  sectionRow: { minHeight: 70, paddingVertical: 12, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center' },
  sectionRowExpanded: { paddingLeft: 17 },
  sectionIcon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  sectionCopy: { flex: 1, minWidth: 0, marginLeft: 12 },
  sectionTitle: { fontSize: 17, fontWeight: '800' },
  sectionNote: { marginTop: 3, fontSize: 14, fontWeight: '500' },
  countBadge: { minWidth: 27, height: 24, marginRight: 8, paddingHorizontal: 7, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  countText: { fontSize: 14, fontWeight: '800' },
  subMenuWrap: { paddingLeft: 18, paddingRight: 10, paddingBottom: 10, flexDirection: 'row' },
  subMenuRail: { width: 2, marginTop: 8, marginRight: 9, borderRadius: 1 },
  subMenu: { flex: 1, borderWidth: 1, borderRadius: 14, overflow: 'hidden' },
  menuRow: { minHeight: 58, paddingVertical: 10, paddingHorizontal: 9, flexDirection: 'row', alignItems: 'center' },
  menuIcon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 11 },
  menuCopy: { flex: 1, minWidth: 0, marginLeft: 11 },
  menuText: { fontSize: 14, fontWeight: '600' },
  note: { marginTop: 2, fontSize: 14 },
  tag: { marginLeft: 8, marginRight: 7, paddingHorizontal: 7, paddingVertical: 3, borderWidth: 1, borderRadius: 10, fontSize: 14, fontWeight: '700' },
  divider: { height: 1, marginLeft: 60 },
  loading: { minHeight: 120, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  loadingText: { fontSize: 14, fontWeight: '600' },
});
