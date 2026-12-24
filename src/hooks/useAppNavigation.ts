import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Linking, Platform } from 'react-native';
import { AppTab, tabForPath, webPathForTab } from '../types/navigation';

export function tabForUrl(value: string): AppTab | null {
  try { const url = new URL(value); return tabForPath(url.pathname) || (url.protocol === 'leadflow:' ? tabForPath(`/${url.hostname}${url.pathname}`) : null); } catch { return null; }
}

export function useAppNavigation(signedOut: boolean) {
  const initialTab = useRef<AppTab>(Platform.OS === 'web' ? tabForPath(globalThis.location?.pathname || '/') || 'Dashboard' : 'Dashboard');
  const [activeTab, setActiveTab] = useState<AppTab>(initialTab.current);
  const current = useRef(activeTab);
  const history = useRef<AppTab[]>(initialTab.current === 'Dashboard' ? ['Dashboard'] : ['Dashboard', initialTab.current]);
  const navigateTo = useCallback((tab: AppTab) => {
    if (current.current === tab) return;
    history.current.push(tab);
    current.current = tab;
    setActiveTab(tab);
    if (Platform.OS === 'web') globalThis.history?.pushState({ crmMobileNative: true, depth: history.current.length - 1, tab }, '', webPathForTab(tab, globalThis.location?.pathname || '/'));
  }, []);
  const resetNavigation = useCallback((tab: AppTab = 'Dashboard') => {
    history.current = [tab]; current.current = tab; setActiveTab(tab);
    if (Platform.OS === 'web') globalThis.history?.replaceState({ crmMobileNative: true, depth: 0, tab }, '', webPathForTab(tab, globalThis.location?.pathname || '/'));
  }, []);
  const goBack = useCallback(() => {
    if (Platform.OS === 'web' && globalThis.history?.state?.crmMobileNative && Number(globalThis.history.state.depth) > 0) { globalThis.history.back(); return; }
    if (history.current.length > 1) history.current.pop();
    const tab = history.current.at(-1) || 'Dashboard';
    current.current = tab; setActiveTab(tab);
    if (Platform.OS === 'web') globalThis.history?.replaceState({ crmMobileNative: true, depth: history.current.length - 1, tab }, '', webPathForTab(tab, globalThis.location?.pathname || '/'));
  }, []);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const tab = initialTab.current;
    // A directly opened report gets an app root to return to, without changing its destination.
    globalThis.history.replaceState({ crmMobileNative: true, depth: 0, tab: 'Dashboard' }, '', webPathForTab('Dashboard', globalThis.location?.pathname || '/'));
    if (tab !== 'Dashboard') globalThis.history.pushState({ crmMobileNative: true, depth: 1, tab }, '', webPathForTab(tab, globalThis.location?.pathname || '/'));
    const onPop = (event: PopStateEvent) => {
      const snapshot = event.state as { crmMobileNative?: boolean; depth?: number; tab?: string } | null;
      const tab = tabForPath(globalThis.location?.pathname || '/') || 'Dashboard';
      const depth = snapshot?.crmMobileNative ? Math.max(0, Number(snapshot.depth || 0)) : 0;
      history.current = history.current.slice(0, depth + 1);
      history.current[depth] = tab;
      current.current = tab; setActiveTab(tab);
    };
    globalThis.addEventListener('popstate', onPop);
    return () => globalThis.removeEventListener('popstate', onPop);
  }, []);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    let active = true;
    const open = (url: string) => { const tab = tabForUrl(url); if (tab) navigateTo(tab); };
    void Linking.getInitialURL().then(url => { if (active && url) open(url); }).catch(() => undefined);
    const subscription = Linking.addEventListener('url', event => open(event.url));
    return () => { active = false; subscription.remove(); };
  }, [navigateTo]);
  useEffect(() => {
    if (signedOut) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { goBack(); return true; });
    return () => subscription.remove();
  }, [goBack, signedOut]);
  return { activeTab, navigateTo, goBack, resetNavigation };
}
