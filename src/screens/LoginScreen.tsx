import { AppFeedback, FieldError } from '../components/AppFeedback';
import { Text, TextInput } from '../font/AppTypography';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Image, ImageBackground, Keyboard, KeyboardAvoidingView, Platform, Pressable, SafeAreaView, ScrollView, StyleSheet, View } from 'react-native';

import { publicApiFetch } from '../services/api';
import { clearStoredCompanyKey, getOrCreateDeviceId, getStoredCompanyKey, saveAccessToken, saveStoredCompanyKey, saveStoredUser, StoredUser } from '../services/session';
import { ThemeColors } from '../theme/colors';

type Props = { isDark: boolean; onLogin: (user: StoredUser) => void; theme: ThemeColors };
type CompanyResponse = { status?: string; message?: string; company?: { name?: string } };
type LoginResponse = { status?: string; message?: string; access_token?: string; user?: StoredUser; active_company?: { id?: string; name?: string } | null };

export function LoginScreen({ onLogin, theme }: Props) {
  const [step, setStep] = useState<'company' | 'login'>('company');
  const [companyKey, setCompanyKey] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [initializing, setInitializing] = useState(true);
  const [error, setError] = useState('');
  const [attempted, setAttempted] = useState(false);
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setKeyboardVisible(true));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboardVisible(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const logoScale = useRef(new Animated.Value(0.86)).current;
  const cardOpacity = useRef(new Animated.Value(0)).current;
  const cardTranslate = useRef(new Animated.Value(55)).current;
  const buttonScale = useRef(new Animated.Value(1)).current;

  useEffect(() => { void getStoredCompanyKey().then((key) => { if (key) { setCompanyKey(key); setStep('login'); } }).finally(() => setInitializing(false)); }, []);
  useEffect(() => { Animated.parallel([Animated.timing(logoOpacity, { toValue: 1, duration: 650, useNativeDriver: true }), Animated.spring(logoScale, { toValue: 1, friction: 7, tension: 55, useNativeDriver: true }), Animated.timing(cardOpacity, { toValue: 1, duration: 550, delay: 180, useNativeDriver: true }), Animated.spring(cardTranslate, { toValue: 0, delay: 180, friction: 8, tension: 55, useNativeDriver: true })]).start(); }, []);

  async function verifyCompany() {
    const value = companyKey.trim().toUpperCase(); setError('');
    if (!value) { setError('Client key is required.'); return; }
    if (!/^[A-Z]{2,10}-LF\d{4,10}$/.test(value)) { setError('Enter company code like RJ-LF0000.'); return; }
    setLoading(true);
    try { const data = await publicApiFetch<CompanyResponse>('/auth/client-key', { method: 'POST', body: JSON.stringify({ company_code: value }) }); if (data.status !== 'success') { setError(data.message || 'Invalid client key.'); return; } await saveStoredCompanyKey(value); setCompanyKey(value); setCompanyName(data.company?.name || ''); setStep('login'); }
    catch (requestError) { setError(requestError instanceof Error ? requestError.message : 'Client key validation failed.'); }
    finally { setLoading(false); }
  }
  async function login() {
    setAttempted(true); setError(''); if (!email.trim() || !password) { setError('Username and password are required.'); return; } setLoading(true);
    try { const deviceId = await getOrCreateDeviceId(); const data = await publicApiFetch<LoginResponse>('/auth/login', { method: 'POST', body: JSON.stringify({ email: email.trim(), password, company_code: companyKey, device_id: deviceId, device_name: `${Platform.OS} TrackLead app` }) }); if (data.status !== 'success' || !data.access_token || !data.user) { setError(data.message || 'Login failed.'); return; } await saveAccessToken(data.access_token); const loggedInUser = { ...data.user, company_name: data.active_company?.name?.trim() || companyName.trim() || undefined }; await saveStoredUser(loggedInUser); onLogin(loggedInUser); }
    catch (requestError) { setError(requestError instanceof Error ? requestError.message : 'Login failed.'); }
    finally { setLoading(false); }
  }
  async function changeCompany() { await clearStoredCompanyKey(); setStep('company'); setCompanyKey(''); setCompanyName(''); setPassword(''); setError(''); }
  function pressButton(value: number) { Animated.spring(buttonScale, { toValue: value, friction: 7, useNativeDriver: true }).start(); }

  if (initializing) return <View style={styles.loading}><ActivityIndicator color="#F4BC3D" /></View>;
  return <View style={styles.root}><StatusBar style="light" /><ImageBackground source={require('../../assets/login-city-v2.png')} resizeMode="cover" style={styles.background}>
    <LinearGradient colors={['rgba(1,11,35,0.08)', 'rgba(1,11,35,0.34)', 'rgba(1,9,29,0.96)']} locations={[0, 0.43, 1]} style={StyleSheet.absoluteFill} />
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}><SafeAreaView style={styles.flex}><ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false} contentContainerStyle={[styles.content, keyboardVisible && styles.keyboardContent]}>
      <Animated.View style={[styles.brandSection, keyboardVisible && styles.keyboardBrand, { opacity: logoOpacity, transform: [{ scale: logoScale }] }]}><Image source={require('../../assets/login-logo-navy.png')} resizeMode="contain" style={styles.logo} /><Text style={styles.brandTitle} fontCategory="content">REAL ESTATE <Text style={styles.gold} fontCategory="content">CRM</Text></Text><View style={styles.taglineRow}><View style={styles.goldLine} /><Text style={styles.tagline} fontCategory="content">MANAGE • GROW • SUCCEED</Text><View style={styles.goldLine} /></View></Animated.View>
      <Animated.View style={[styles.card, keyboardVisible && styles.keyboardCard, { opacity: cardOpacity, transform: [{ translateY: cardTranslate }] }]}>
        <View style={[styles.keyOuter, keyboardVisible && styles.keyboardBrand]}><LinearGradient colors={['#238DFF', '#062657', '#020D25']} style={styles.keyCircle}><MaterialCommunityIcons name={step === 'company' ? 'key-variant' : 'account-key-outline'} size={34} color="#F6C74A" /></LinearGradient></View>
        <Text style={styles.heading} fontCategory="header">{step === 'company' ? <>Client <Text style={styles.gold} fontCategory="content">Access</Text></> : <>Welcome <Text style={styles.gold} fontCategory="content">Back</Text></>}</Text><Text style={styles.subHeading} fontCategory="header">{step === 'company' ? 'Enter your client key to continue' : `Sign in to ${companyName || companyKey}`}</Text>
        {step === 'company' ? <View style={[styles.inputContainer, error && styles.inputError]}><View style={styles.inputIcon}><MaterialCommunityIcons name="square-outline" size={23} color="#F5C449" /></View><View style={styles.inputCopy}><Text style={styles.inputLabel} fontCategory="input">Client Key</Text><TextInput onFocus={() => setKeyboardVisible(true)} value={companyKey} onChangeText={(value) => setCompanyKey(value.toUpperCase())} onSubmitEditing={() => void verifyCompany()} placeholder="RJ-LF0000" placeholderTextColor="#78849B" autoCapitalize="characters" autoCorrect={false} style={[styles.input, { fontWeight: '500' }]} fontCategory="input" /></View></View> : <><View style={styles.companyPill}><Ionicons name="business" size={15} color="#F5C449" /><Text numberOfLines={1} style={styles.companyText} fontCategory="content">{companyName || companyKey}</Text><Pressable onPress={() => void changeCompany()}><Text style={styles.change} fontCategory="content">CHANGE</Text></Pressable></View><AuthField onFocus={() => setKeyboardVisible(true)} icon="person-outline" error={attempted && !email.trim() ? 'Username or email is required.' : undefined} label="Username / Email" value={email} onChange={setEmail} placeholder="Enter username" /><AuthField onFocus={() => setKeyboardVisible(true)} icon="lock-closed-outline" error={attempted && !password ? 'Password is required.' : undefined} label="Password" value={password} onChange={setPassword} placeholder="Enter password" secure={!showPassword} right={<Pressable onPress={() => setShowPassword((current) => !current)}><Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color="#8C9AB3" /></Pressable>} onSubmit={() => void login()} /></>}
        {loading && <AppFeedback compact kind="loading" theme={theme} />}
        {!!error && <View style={styles.error}><Ionicons name="alert-circle-outline" size={16} color="#FF6575" /><Text style={styles.errorText} fontCategory="content">{error}</Text></View>}
        <Animated.View style={{ transform: [{ scale: buttonScale }] }}><Pressable disabled={loading} onPress={() => void (step === 'company' ? verifyCompany() : login())} onPressIn={() => pressButton(0.97)} onPressOut={() => pressButton(1)}><LinearGradient colors={['#FFE17A', '#F1B943', '#D99A23']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.button, loading && { opacity: 0.75 }]}>{loading ? <ActivityIndicator color="#07152F" /> : <><Text style={styles.buttonText} fontCategory="label">{step === 'company' ? 'Continue' : 'Login'}</Text><Ionicons name="arrow-forward" size={25} color="#07152F" /></>}</LinearGradient></Pressable></Animated.View>
        <View style={styles.secureRow}><View style={styles.line} /><MaterialCommunityIcons name="shield-check-outline" size={21} color="#F4BE3F" /><Text style={styles.secureText} fontCategory="content">Secure access to your CRM dashboard</Text><View style={styles.line} /></View>
      </Animated.View>
      <View style={styles.bottomSpace} />
    </ScrollView></SafeAreaView></KeyboardAvoidingView>
  </ImageBackground></View>;
}

function AuthField({ error, icon, label, onChange, onFocus, onSubmit, placeholder, right, secure, value }: { error?: string; icon: keyof typeof Ionicons.glyphMap; label: string; onChange: (value: string) => void; onFocus?: () => void; onSubmit?: () => void; placeholder: string; right?: React.ReactNode; secure?: boolean; value: string }) { return <View><View style={[styles.authField, error && { borderColor: '#FF6575' }]}><Ionicons name={icon} size={20} color="#F5C449" /><View style={styles.inputCopy}><Text style={styles.inputLabel} fontCategory="input">{label}</Text><TextInput onFocus={onFocus} value={value} onChangeText={onChange} onSubmitEditing={onSubmit} placeholder={placeholder} placeholderTextColor="#78849B" autoCapitalize="none" secureTextEntry={secure} style={[styles.input, { fontWeight: '500' }]} fontCategory="input" /></View>{right}</View>{!!error && <Text accessibilityRole="alert" style={styles.errorText} fontCategory="label">{error}</Text>}</View>; }

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#020C20' }, loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#020C20' }, flex: { flex: 1 }, background: { flex: 1, width: '100%' }, content: { flexGrow: 1, width: '100%', maxWidth: 520, alignSelf: 'center', alignItems: 'center', paddingHorizontal: 18, paddingTop: Platform.OS === 'android' ? 28 : 10 },
  keyboardContent: { paddingTop: 12 },
  keyboardBrand: { display: 'none' },
  keyboardCard: { marginTop: 16, paddingTop: 20 },
  brandSection: { width: '100%', alignItems: 'center', marginTop: 4 }, logo: { width: 145, height: 145, borderRadius: 72 }, brandTitle: { marginTop: -4, color: '#FFF', fontSize: 21, fontWeight: '900', letterSpacing: 1.3 }, gold: { color: '#F4BC3D' }, taglineRow: { marginTop: 7, flexDirection: 'row', alignItems: 'center' }, goldLine: { width: 25, height: 1, backgroundColor: '#DDA62B' }, tagline: { marginHorizontal: 9, color: '#F4C44F', fontSize: 14, fontWeight: '600', letterSpacing: 1.7 },
  card: { width: '100%', marginTop: 52, paddingHorizontal: 20, paddingTop: 61, paddingBottom: 25, backgroundColor: 'rgba(3,18,48,0.92)', borderWidth: 1.2, borderColor: 'rgba(93,127,181,0.72)', borderRadius: 27, shadowColor: '#000', shadowOffset: { width: 0, height: 14 }, shadowOpacity: 0.48, shadowRadius: 23, elevation: 15 }, keyOuter: { position: 'absolute', top: -43, alignSelf: 'center', width: 86, height: 86, padding: 2, borderRadius: 43, backgroundColor: '#238DFF', shadowColor: '#2196FF', shadowOpacity: 0.9, shadowRadius: 16, elevation: 14 }, keyCircle: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 41 }, heading: { textAlign: 'center', color: '#FFF', fontSize: 28, fontWeight: '800' }, subHeading: { marginTop: 7, marginBottom: 23, textAlign: 'center', color: '#B8C0D0', fontSize: 22 },
  inputContainer: { minHeight: 73, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(5,23,57,0.95)', borderWidth: 1.2, borderColor: '#3677B9', borderRadius: 15, shadowColor: '#00A5FF', shadowOpacity: 0.25, shadowRadius: 10 }, inputError: { borderColor: '#FF6575' }, inputIcon: { width: 43, height: 43, marginRight: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(22,49,91,0.85)', borderRadius: 10 }, inputCopy: { flex: 1 }, inputLabel: { marginBottom: 1, color: '#9DA9BE', fontSize: 14 }, input: { height: 31, paddingVertical: 0, color: '#FFF', fontSize: 16, letterSpacing: 0.6, borderWidth: 0, outlineColor: 'transparent', outlineStyle: 'solid', outlineWidth: 0 },
  companyPill: { height: 36, marginBottom: 9, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: 'rgba(19,43,79,0.9)', borderRadius: 10 }, companyText: { flex: 1, color: '#DCE5F5', fontSize: 14, fontWeight: '700' }, change: { color: '#F4BC3D', fontSize: 14, fontWeight: '900' }, authField: { minHeight: 61, marginTop: 9, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', gap: 11, backgroundColor: 'rgba(5,23,57,0.95)', borderWidth: 1, borderColor: '#315E91', borderRadius: 14 }, error: { marginTop: 10, padding: 8, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(180,35,55,0.15)', borderRadius: 9 }, errorText: { flex: 1, color: '#FF7A88', fontSize: 14, lineHeight: 19 },
  button: { height: 58, marginTop: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 24, borderWidth: 1, borderColor: '#FFE790', borderRadius: 14, shadowColor: '#E3AC34', shadowOpacity: 0.35, shadowRadius: 12, elevation: 6 }, buttonText: { color: '#07152F', fontSize: 18, fontWeight: '800' }, secureRow: { marginTop: 22, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }, line: { flex: 1, maxWidth: 38, height: 1, marginHorizontal: 7, backgroundColor: 'rgba(100,130,175,0.3)' }, secureText: { marginLeft: 6, color: '#AEB8CA', fontSize: 14 }, bottomSpace: { height: 28 },
});
