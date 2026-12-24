import { useEffect, useRef } from 'react';
import { BackHandler, Platform } from 'react-native';

import { AppTab } from '../types/navigation';

const webLayerStack: string[] = [];

export function useNestedBack(active: boolean, tab: AppTab, layer: string, onBack: () => void) {
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;
  const id = `${tab}:${layer}`;

  useEffect(() => {
    if (!active) return;

    if (Platform.OS === 'web') {
      const existingIndex = webLayerStack.lastIndexOf(id);
      if (existingIndex >= 0) webLayerStack.splice(existingIndex, 1);
      webLayerStack.push(id);
      globalThis.history?.pushState(
        { ...(globalThis.history.state || {}), crmMobileNative: true, tab, nestedLayer: id },
        '',
        globalThis.location?.href,
      );

      const handlePopState = (event: PopStateEvent) => {
        if (webLayerStack.at(-1) !== id) return;
        const snapshot = event.state as { nestedLayer?: string } | null;
        if (snapshot?.nestedLayer === id) return;
        webLayerStack.pop();
        onBackRef.current();
      };
      globalThis.addEventListener('popstate', handlePopState);
      return () => {
        globalThis.removeEventListener('popstate', handlePopState);
        const wasCurrentBrowserLayer = globalThis.history?.state?.nestedLayer === id;
        const index = webLayerStack.lastIndexOf(id);
        if (index >= 0) webLayerStack.splice(index, 1);
        if (wasCurrentBrowserLayer) globalThis.history.back();
      };
    }

    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onBackRef.current();
      return true;
    });
    return () => subscription.remove();
  }, [active, id, tab]);
}
