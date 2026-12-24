import { useEffect, useState } from 'react';
import { Image, Modal, NativeModules, Platform, View } from 'react-native';
import { File, Paths } from 'expo-file-system';
import { Text } from '../font/AppTypography';
import { Button } from './NativePage';
import { API_BASE_URL } from '../services/api';
import { getAccessToken } from '../services/session';
import { ThemeColors } from '../theme/colors';

export function KycFilePreview({ path, name, mime, theme, onClose }: { path: string; name: string; mime: string; theme: ThemeColors; onClose: () => void }) {
  const [uri, setUri] = useState(''), [localPdf, setLocalPdf] = useState('');
  const [page, setPage] = useState(0), [pages, setPages] = useState(1);
  const [busy, setBusy] = useState(true), [error, setError] = useState('');
  const pdf = mime === 'application/pdf';
  useEffect(() => {
    let active = true, objectUrl = '', cache: File | undefined;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30000);
    setBusy(true); setError(''); setUri(''); setLocalPdf(''); setPage(0);
    (async () => {
      const token = await getAccessToken();
      if (!token) throw new Error('Please login to preview this document.');
      if (Platform.OS === 'web') {
        const response = await fetch(`${API_BASE_URL}${path}`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', signal: controller.signal });
        if (!response.ok) throw new Error('Unable to load this document.');
        objectUrl = URL.createObjectURL(new Blob([await response.blob()], { type: mime }));
        if (active) { setUri(objectUrl); setBusy(false); }
      } else if (!pdf) {
        // Authenticated image request stays inside the app and never opens a download sheet.
        if (active) { setUri(`${API_BASE_URL}${path}`); setHeaders({ Authorization: `Bearer ${token}` }); setBusy(false); }
      } else {
        if (Platform.OS !== 'android' || !NativeModules.KycPdfPreview) throw new Error('PDF preview requires the updated Android app. Image preview is available here.');
        cache = new File(Paths.cache, `kyc-preview-${Date.now()}-${Math.random().toString(36).slice(2)}.pdf`);
        await File.downloadFileAsync(`${API_BASE_URL}${path}`, cache, { headers: { Authorization: `Bearer ${token}` }, idempotent: true });
        if (active) setLocalPdf(cache.uri);
        else if (cache.exists) cache.delete();
      }
    })().catch(e => { if (active) { setError(e instanceof Error ? e.message : 'Preview failed'); setBusy(false); } }).finally(() => clearTimeout(timer));
    return () => { active = false; controller.abort(); clearTimeout(timer); if (objectUrl) URL.revokeObjectURL(objectUrl); if (cache?.exists) { try { cache.delete(); } catch {} } };
  }, [path, mime]);
  const [headers, setHeaders] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!localPdf) return;
    let active = true; setBusy(true); setError(''); setUri('');
    NativeModules.KycPdfPreview.render(localPdf, page).then((result: { uri: string; pages: number }) => { if (active) { setUri(result.uri); setPages(result.pages); } }).catch((e: Error) => { if (active) setError(e.message || 'PDF preview failed'); }).finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [localPdf, page]);
  return <Modal visible animationType="slide" onRequestClose={onClose} presentationStyle="fullScreen">
    <View style={{ flex: 1, paddingTop: 48, paddingBottom: 24, paddingHorizontal: 12, backgroundColor: theme.background }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Text numberOfLines={2} style={{ flex: 1, color: theme.text }}>{name}</Text><Button label="Close" theme={theme} onPress={onClose} /></View>
      {busy && <Text style={{ color: theme.textMuted }}>Loading preview...</Text>}
      {!!error && <Text accessibilityRole="alert" style={{ color: theme.danger }}>{error}</Text>}
      {!!uri && (Platform.OS === 'web' && pdf
        ? <iframe title={name} src={uri} style={{ flex: 1, width: '100%', minHeight: 350, border: 0 }} />
        : <Image accessibilityLabel={name} source={{ uri, ...(Platform.OS !== 'web' && !pdf ? { headers } : {}) }} resizeMode="contain" style={{ flex: 1, width: '100%' }} onError={() => setError('Unable to display this image.')} />)}
      {pdf && Platform.OS === 'android' && !!localPdf && <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><Button label="Previous" theme={theme} disabled={busy || page === 0} onPress={() => setPage(value => value - 1)} /><Text style={{ color: theme.text }}>{page + 1} / {pages}</Text><Button label="Next" theme={theme} disabled={busy || page + 1 >= pages} onPress={() => setPage(value => value + 1)} /></View>}
    </View>
  </Modal>;
}
