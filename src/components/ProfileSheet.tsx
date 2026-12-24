import { Text, TextInput } from '../font/AppTypography';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Image, Platform, Pressable, ScrollView, StyleSheet, Switch, View,  } from 'react-native';

import { useFontSettings } from '../font/FontSettingsContext';
import { apiFetch } from '../services/api';
import { clearSession, getStoredUser, saveStoredUser, StoredUser } from '../services/session';
import { chooseProfileImage } from '../services/profile-image';
import { Button, Card } from './NativePage';
import { ThemeColors } from '../theme/colors';
import { FontSettingsSheet } from './FontSettingsSheet';

type ProfileSheetProps = {
  onProfileUpdated?: (user: StoredUser) => void;
  isDark: boolean;
  onClose: () => void;
  onLogout: () => void;
  onToggleTheme: () => void;
  theme: ThemeColors;
  visible: boolean;
};

type PasswordResponse = { status?: string; message?: string };

function roleLabel(role?: string) {
  if (!role) return 'CRM User';
  const labels: Record<string, string> = {
    admin: 'Admin',
    administrator: 'Admin',
    super_admin: 'Super Admin',
    customer_admin: 'Admin',
    sales: 'Sales Person',
    sales_person: 'Sales Person',
    salesperson: 'Sales Person',
    accountant: 'Accountant',
    account: 'Accountant',
    manager: 'Manager',
    team_lead: 'Team Lead',
  };
  const normalized = role.trim().toLowerCase().replace(/[\s-]+/g, '_');
  return labels[normalized] || normalized.split('_').map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(' ');
}

export function ProfileSheet({ onProfileUpdated, isDark, onClose, onLogout, onToggleTheme, theme, visible }: ProfileSheetProps) {
  const { size } = useFontSettings();
  const [user, setUser] = useState<StoredUser | null>(null);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [fontSettingsOpen, setFontSettingsOpen] = useState(false);
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [busy, setBusy] = useState<'sync' | 'password' | 'logout' | 'image' | 'profile' | null>(null);
  const imageDirty = useRef(false);
  const [profileImage, setProfileImage] = useState<string | null>(null);
  const [imageChanged, setImageChanged] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!visible) return;
    let active = true;
    setImageChanged(false); imageDirty.current = false;
    let remoteLoaded = false;
    void getStoredUser().then(stored => { if (active && !remoteLoaded) { setUser(stored); if (!imageDirty.current) setProfileImage(stored?.profile_image || null); } });
    void apiFetch<StoredUser>('/auth/profile').then(profile => { if (active) { remoteLoaded = true; setUser(profile); if (!imageDirty.current) setProfileImage(profile.profile_image || null); } }).catch(() => undefined);
    setMessage('');
    setError('');
  }, [visible]);

  const displayName = user?.employee_name || user?.name || 'CRM User';
  const email = user?.email || 'Email not available';
  const mobile = user?.employee?.phone || user?.employee?.mobile || user?.phone || user?.mobile || '';
  const displayRole = roleLabel(user?.role);
  const initials = displayName.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || 'CU';

  async function selectImage() {
    setBusy('image'); setError(''); setMessage('');
    try { const image = await chooseProfileImage(); if (image) { imageDirty.current = true; setProfileImage(image); setImageChanged(true); } }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Unable to choose image.'); }
    finally { setBusy(null); }
  }
  async function saveProfileImage() {
    setBusy('profile'); setError(''); setMessage('');
    try {
      const result = await apiFetch<StoredUser & { status?: string; message?: string }>('/auth/profile', { method: 'PATCH', body: JSON.stringify({ profile_image: profileImage }) });
      if (result.status === 'error') throw new Error(result.message || 'Unable to save profile image.');
      const updated = { ...user, ...result, profile_image: result.profile_image ?? profileImage };
      await saveStoredUser(updated);
      setUser(updated); onProfileUpdated?.(updated); setImageChanged(false); setMessage('Profile image saved.');
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Unable to save profile image.'); }
    finally { setBusy(null); }
  }

  async function syncData() {
    setBusy('sync');
    setMessage('');
    setError('');
    try {
      await Promise.all([
        apiFetch('/projects'),
        apiFetch('/leads/dashboard?scope=own'),
        apiFetch('/users/company'),
      ]);
      setMessage('CRM data synced successfully.');
    } catch (syncError) {
      setError(syncError instanceof Error ? syncError.message : 'Sync failed.');
    } finally {
      setBusy(null);
    }
  }

  async function changePassword() {
    setMessage('');
    setError('');
    if (!oldPassword || !newPassword || !confirmPassword) {
      setError('All password fields are required.');
      return;
    }
    if (newPassword.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirm password do not match.');
      return;
    }
    setBusy('password');
    try {
      const response = await apiFetch<PasswordResponse>('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ old_password: oldPassword, new_password: newPassword }),
      });
      if (response.status && response.status !== 'success') throw new Error(response.message || 'Password update failed.');
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordOpen(false);
      setMessage(response.message || 'Password updated successfully.');
    } catch (passwordError) {
      setError(passwordError instanceof Error ? passwordError.message : 'Password update failed.');
    } finally {
      setBusy(null);
    }
  }

  async function performLogout() {
    setBusy('logout');
    await clearSession();
    setBusy(null);
    onClose();
    onLogout();
  }

  function confirmLogout() {
    if (Platform.OS === 'web') {
      if (globalThis.confirm('Are you sure you want to logout?')) void performLogout();
      return;
    }
    Alert.alert('Logout', 'Are you sure you want to logout?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Logout', style: 'destructive', onPress: () => void performLogout() },
    ]);
  }

  return (
    <Modal animationType="slide" onRequestClose={onClose} transparent visible={visible}>
      <SafeAreaView style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.sheet, { backgroundColor: theme.background, borderColor: theme.surfaceBorder }]}>
          <View style={[styles.handle, { backgroundColor: theme.surfaceBorder }]} />
          <View style={styles.sheetHeader}>
            <Text style={[styles.sheetTitle, { color: theme.text }]} fontCategory="header">Profile</Text>
            <Pressable onPress={onClose} style={[styles.closeButton, { backgroundColor: theme.surface }]}>
              <Ionicons name="close" size={22} color={theme.text} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            <LinearGradient colors={isDark ? ['#162A40', '#0D1927'] : ['#FFFFFF', '#EAF1FA']} style={[styles.profileCard, { borderColor: theme.surfaceBorder }]}>
              <LinearGradient colors={['#D5A938', '#725016']} style={styles.avatar}>
                {profileImage ? <Image source={{ uri: profileImage }} accessibilityLabel="Profile image" style={{ width: '100%', height: '100%', borderRadius: 40 }} /> : <Text style={styles.avatarText} fontCategory="content">{initials}</Text>}
              </LinearGradient>
              <View style={styles.profileCopy}>
                <Text numberOfLines={1} style={[styles.name, { color: theme.text }]} fontCategory="content">{displayName}</Text>
                <Text numberOfLines={1} style={[styles.profileMeta, { color: theme.textMuted }]} fontCategory="label">{email}</Text>
                <Text numberOfLines={1} style={[styles.profileMeta, { color: theme.textMuted }]} fontCategory="label">{mobile || 'Mobile number not available'}</Text>
                <View style={[styles.roleBadge, { backgroundColor: `${theme.primary}20`, borderColor: `${theme.primary}55` }]}>
                  <Ionicons name="shield-checkmark-outline" size={12} color={theme.primary} />
                  <Text numberOfLines={1} style={[styles.roleText, { color: theme.primary }]} fontCategory="content">{displayRole}</Text>
                </View>
              </View>
              <View style={styles.online} />
            </LinearGradient>

            <Card theme={theme}><Text style={{ color: theme.text, fontSize: size('cardTitle', 16), fontWeight: '600' }}>Upload your Profile Image</Text><Text style={{ color: theme.textMuted, fontSize: size('label', 12) }}>Use a JPG, PNG, or WEBP image up to 2 MB.</Text><Button theme={theme} variant="secondary" label={busy === 'image' ? 'Choosing image...' : 'Choose image'} disabled={!!busy} onPress={() => void selectImage()} />{imageChanged && <Button theme={theme} label={busy === 'profile' ? 'Saving...' : 'Save profile'} disabled={!!busy} onPress={() => void saveProfileImage()} />}</Card>
            <Text style={[styles.groupTitle, { color: theme.textMuted, fontSize: size('label', 12) }]}>APPEARANCE</Text>
            <View style={[styles.group, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
              <View style={styles.menuRow}>
                <View style={[styles.menuIcon, { backgroundColor: `${theme.primary}1F` }]}>
                  <Ionicons name={isDark ? 'moon-outline' : 'sunny-outline'} size={20} color={theme.primary} />
                </View>
                <Text style={[styles.menuText, { color: theme.text, fontSize: size('menu', 14) }]}>{isDark ? 'Dark mode' : 'Light mode'}</Text>
                <Switch onValueChange={onToggleTheme} thumbColor="#FFFFFF" trackColor={{ false: '#98A2B3', true: theme.primary }} value={isDark} />
              </View>
              <View style={[styles.divider, { backgroundColor: theme.divider }]} />
              <MenuButton icon="text-outline" label="Display & Font" onPress={() => setFontSettingsOpen(true)} theme={theme} />
            </View>

            <Text style={[styles.groupTitle, { color: theme.textMuted, fontSize: size('label', 12) }]}>ACCOUNT</Text>
            <View style={[styles.group, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
              <MenuButton icon="lock-closed-outline" label="Change Password" onPress={() => setPasswordOpen((current) => !current)} theme={theme} />
              {passwordOpen && (
                <View style={[styles.passwordForm, { borderTopColor: theme.divider }]}>
                  {[
                    { label: 'Old password', value: oldPassword, setter: setOldPassword },
                    { label: 'New password', value: newPassword, setter: setNewPassword },
                    { label: 'Confirm password', value: confirmPassword, setter: setConfirmPassword },
                  ].map((field) => (
                    <View key={field.label} style={[styles.passwordInputWrap, { backgroundColor: theme.surfaceRaised, borderColor: theme.surfaceBorder }]}>
                      <TextInput onChangeText={field.setter} placeholder={field.label} placeholderTextColor={theme.textMuted} secureTextEntry={!showPasswords} style={[styles.passwordInput, { color: theme.text }, { fontWeight: '500' }]} value={field.value} fontCategory="input" />
                    </View>
                  ))}
                  <Text style={{ color: theme.textMuted, fontSize: 12 }}>New password must be at least 8 characters.</Text>
                  <Pressable onPress={() => setShowPasswords((current) => !current)} style={styles.showPasswordRow}>
                    <Ionicons name={showPasswords ? 'eye-off-outline' : 'eye-outline'} size={18} color={theme.textMuted} />
                    <Text style={[styles.showPasswordText, { color: theme.textMuted }]} fontCategory="content">{showPasswords ? 'Hide passwords' : 'Show passwords'}</Text>
                  </Pressable>
                  <Pressable disabled={busy === 'password'} onPress={() => void changePassword()} style={[styles.submitButton, { backgroundColor: theme.primary }]}>
                    {busy === 'password' ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.submitText} fontCategory="label">Update Password</Text>}
                  </Pressable>
                </View>
              )}
            </View>

            <Text style={[styles.groupTitle, { color: theme.textMuted, fontSize: size('label', 12) }]}>APPLICATION</Text>
            <View style={[styles.group, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
              <MenuButton busy={busy === 'sync'} icon="sync-outline" label="Sync CRM Data" onPress={() => void syncData()} theme={theme} />
              <View style={[styles.divider, { backgroundColor: theme.divider }]} />
              <MenuButton danger busy={busy === 'logout'} icon="log-out-outline" label="Logout" onPress={confirmLogout} theme={theme} />
            </View>

            {!!message && <Text style={[styles.feedback, { color: theme.success }]} fontCategory="content">{message}</Text>}
            {!!error && <Text style={[styles.feedback, { color: theme.danger }]} fontCategory="content">{error}</Text>}
          </ScrollView>
        </View>
        <FontSettingsSheet onClose={() => setFontSettingsOpen(false)} theme={theme} visible={fontSettingsOpen} />
      </SafeAreaView>
    </Modal>
  );
}

type MenuButtonProps = {
  busy?: boolean;
  danger?: boolean;
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  note?: string;
  onPress: () => void;
  theme: ThemeColors;
};

function MenuButton({ busy, danger, icon, label, note, onPress, theme }: MenuButtonProps) {
  const { size } = useFontSettings();
  const color = danger ? theme.danger : theme.primary;
  return (
    <Pressable disabled={busy} onPress={onPress} style={styles.menuRow}>
      <View style={[styles.menuIcon, { backgroundColor: `${color}1F` }]}>
        {busy ? <ActivityIndicator color={color} size="small" /> : <Ionicons name={icon} size={20} color={color} />}
      </View>
      <Text style={[styles.menuText, { color: danger ? theme.danger : theme.text, fontSize: size('menu', 14) }]}>{label}</Text>
      {note ? <Text style={[styles.note, { color: theme.textMuted, fontSize: size('label', 12) }]}>{note}</Text> : <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#00000080' },
  sheet: { height: '91%', width: '100%', maxWidth: 520, alignSelf: 'center', borderTopLeftRadius: 26, borderTopRightRadius: 26, borderWidth: 1, overflow: 'hidden' },
  handle: { width: 42, height: 4, alignSelf: 'center', marginTop: 9, borderRadius: 2 },
  sheetHeader: { minHeight: 54, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sheetTitle: { fontSize: 22, fontWeight: '700' },
  closeButton: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 19 },
  content: { paddingHorizontal: 16, paddingBottom: 32 },
  profileCard: { padding: 16, flexDirection: 'row', alignItems: 'center', borderRadius: 18, borderWidth: 1 },
  avatar: { width: 54, height: 54, alignItems: 'center', justifyContent: 'center', borderRadius: 27 },
  avatarText: { color: '#FFFFFF', fontSize: 17, fontWeight: '800' },
  profileCopy: { flex: 1, minWidth: 0, marginLeft: 13 },
  name: { fontSize: 17, fontWeight: '700' },
  profileMeta: { marginTop: 4, fontSize: 12 },
  roleBadge: { alignSelf: 'flex-start', marginTop: 8, paddingHorizontal: 8, paddingVertical: 4, flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 10, borderWidth: 1 },
  roleText: { fontSize: 14, fontWeight: '700' },
  online: { width: 11, height: 11, borderRadius: 6, backgroundColor: '#00B879' },
  groupTitle: { marginTop: 20, marginBottom: 8, marginLeft: 4, fontSize: 14, fontWeight: '700', letterSpacing: 1.3 },
  group: { borderRadius: 16, borderWidth: 1, overflow: 'hidden' },
  menuRow: { minHeight: 58, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center' },
  menuIcon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 11 },
  menuText: { flex: 1, marginLeft: 11, fontSize: 14, fontWeight: '500' },
  note: { fontSize: 14 },
  divider: { height: 1, marginLeft: 60 },
  passwordForm: { padding: 13, borderTopWidth: 1, gap: 9 },
  passwordInputWrap: { height: 46, paddingHorizontal: 12, justifyContent: 'center', borderRadius: 11, borderWidth: 1 },
  passwordInput: { height: '100%', fontSize: 14, borderWidth: 0, outlineColor: 'transparent', outlineStyle: 'solid', outlineWidth: 0 },
  showPasswordRow: { alignSelf: 'flex-end', flexDirection: 'row', alignItems: 'center', gap: 6 },
  showPasswordText: { fontSize: 14 },
  submitButton: { height: 45, alignItems: 'center', justifyContent: 'center', borderRadius: 11 },
  submitText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  feedback: { marginTop: 14, textAlign: 'center', fontSize: 14, fontWeight: '500' },
});
