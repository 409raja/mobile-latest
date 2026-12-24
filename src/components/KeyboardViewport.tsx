import { useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, StyleSheet, View, ViewProps } from 'react-native';

// Android edge-to-edge windows can overlay the IME despite adjustResize.
// Measure this viewport in screen coordinates so headers and modal windows
// are included, and subtract only overlap not already handled by the OS.
export function KeyboardViewport({ children, style, ...props }: ViewProps) {
  const viewport = useRef<View>(null);
  const keyboardTop = useRef<number | null>(null);
  const [overlap, setOverlap] = useState(0);

  function measure() {
    if (Platform.OS === 'web') return;
    viewport.current?.measureInWindow((_x, top, _width, height) => {
      setOverlap(keyboardTop.current === null ? 0 : Math.max(0, top + height - keyboardTop.current));
    });
  }

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const show = Keyboard.addListener('keyboardDidShow', event => {
      keyboardTop.current = event.endCoordinates.screenY;
      measure();
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => {
      keyboardTop.current = null;
      setOverlap(0);
    });
    return () => { show.remove(); hide.remove(); };
  }, []);

  return <View ref={viewport} collapsable={false} style={styles.viewport}
    onLayout={() => {
      if (Platform.OS === 'web') return;
      if (typeof Keyboard.metrics === 'function') {
        keyboardTop.current = Keyboard.metrics()?.screenY ?? null;
      }
      measure();
    }}>
    <View style={[styles.viewport, { marginBottom: overlap }]}>
      <View {...props} style={[styles.viewport, style]}>{children}</View>
    </View>
  </View>;
}

const styles = StyleSheet.create({ viewport: { flex: 1, minHeight: 0 } });
