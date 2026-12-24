import { MessageNotificationBell } from './MessageNotificationBell';
import { Text } from '../font/AppTypography';
import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import { Image, Pressable, SafeAreaView, StyleSheet, View } from 'react-native';

import { StoredUser } from '../services/session';
import { ThemeColors } from '../theme/colors';
import { useFontSettings } from '../font/FontSettingsContext';
import { AppTab } from '../types/navigation';
import { useNestedBack } from '../hooks/useNestedBack';
import { DashboardMenuSheet } from './DashboardMenuSheet';
import { NotificationSheet } from './NotificationSheet';
import { ProfileSheet } from './ProfileSheet';

type Props = {
  activeTab: AppTab;
  isDark: boolean;
  onHome: () => void;
  onLogout: () => void;
  onNavigate: (tab: AppTab) => void;
  onToggleTheme: () => void;
  theme: ThemeColors;
  user: StoredUser | null;
  onProfileUpdated?: (user: StoredUser) => void;
};

export function AppHeader({ onProfileUpdated, activeTab, isDark, onHome, onLogout, onNavigate, onToggleTheme, theme, user }: Props) {
  const { size } = useFontSettings();
  const [updatedUser, setUpdatedUser] = useState<StoredUser | null>(null);
  useEffect(() => setUpdatedUser(null), [user]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notificationOpen, setNotificationOpen] = useState(false);
  useNestedBack(menuOpen, activeTab, 'header-menu', () => setMenuOpen(false));
  useNestedBack(profileOpen, activeTab, 'header-profile', () => setProfileOpen(false));
  useNestedBack(notificationOpen, activeTab, 'header-notifications', () => setNotificationOpen(false));
  const displayName = user?.employee_name || user?.name || 'CRM User';
  const initials = useMemo(() => displayName.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || 'CU', [displayName]);

  return <SafeAreaView style={{ backgroundColor: theme.background }}><View style={[styles.header, { backgroundColor: theme.background, borderBottomColor: theme.surfaceBorder }]}>
    <Pressable accessibilityLabel="Open dashboard menu" hitSlop={10} onPress={() => setMenuOpen(true)}><Ionicons name="menu-outline" size={31} color={theme.textMuted} /></Pressable>
    <Pressable onPress={onHome} style={styles.brand}><Image source={isDark ? require('../../assets/login-logo-navy.png') : require('../../assets/company-logo-transparent.png')} resizeMode="contain" style={styles.logo} /><View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={[styles.name, { color: theme.text, fontSize: size('header', 17) }]}>TrackLead</Text><Text numberOfLines={1} ellipsizeMode="tail" accessibilityLabel={user?.company_name || 'Real Estate CRM'} style={[styles.subtitle, { color: theme.textMuted, fontSize: size('label', 12) }]}>{user?.company_name || 'Real Estate CRM'}</Text></View></Pressable>
    <View style={styles.actions}><MessageNotificationBell theme={theme} tab={activeTab} onNavigate={onNavigate} userKey={user?.id} /><Pressable accessibilityLabel="Open profile" hitSlop={8} onPress={() => setProfileOpen(true)} style={[styles.avatar, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>{(updatedUser || user)?.profile_image ? <Image source={{ uri: (updatedUser || user)!.profile_image! }} style={{ width: 36, height: 36, borderRadius: 18 }} /> : <Text style={[styles.initials, { color: theme.text }]} fontCategory="label">{initials}</Text>}<View style={styles.online} /></Pressable></View>
  </View><DashboardMenuSheet onClose={() => setMenuOpen(false)} onNavigate={onNavigate} theme={theme} visible={menuOpen} /><ProfileSheet onProfileUpdated={updated => { setUpdatedUser(updated); onProfileUpdated?.(updated); }} isDark={isDark} onClose={() => setProfileOpen(false)} onLogout={onLogout} onToggleTheme={onToggleTheme} theme={theme} visible={profileOpen} /></SafeAreaView>;
}

const styles = StyleSheet.create({
  header: { width: '100%', maxWidth: 520, minHeight: 64, alignSelf: 'center', paddingHorizontal: 15, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1 },
  brand: { flex: 1, marginLeft: 9, flexDirection: 'row', alignItems: 'center' }, logo: { width: 52, height: 44 }, name: { marginLeft: 8, fontSize: 14, fontWeight: '800' }, subtitle: { marginLeft: 8, marginTop: 2, fontSize: 12 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 11 }, bell: { width: 30, height: 36, alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 39, height: 39, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: 20 }, initials: { fontSize: 11, fontWeight: '800' }, online: { position: 'absolute', right: -1, bottom: 1, width: 9, height: 9, borderRadius: 5, borderWidth: 2, borderColor: '#07111C', backgroundColor: '#00B879' },
});
