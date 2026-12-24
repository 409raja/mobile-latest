import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, ScrollView, ScrollViewProps, View } from 'react-native';

const FocusedFieldContext = createContext<(field: View | null) => void>(() => {});
export const useWorkflowFieldFocus = () => useContext(FocusedFieldContext);

// Keep the focused field visible even when Android overlays the keyboard.
// Measure the actual viewport to avoid adding keyboard space twice on resize.
export function WorkflowScrollView({ contentContainerStyle, ...props }: ScrollViewProps) {
  const scroll = useRef<ScrollView>(null);
  const viewport = useRef<View>(null);
  const focused = useRef<View | null>(null);
  const offset = useRef(0);
  const keyboardTop = useRef<number | null>(null);
  const [overlap, setOverlap] = useState(0);

  function reveal() {
    if (Platform.OS === 'web' || !focused.current) return;
    viewport.current?.measureInWindow((_x, top, _width, height) => {
      const bottom = Math.min(top + height, keyboardTop.current ?? Infinity) - 16;
      focused.current?.measureInWindow((_fx, fieldTop, _fw, fieldHeight) => {
        const delta = fieldTop + fieldHeight > bottom
          ? fieldTop + fieldHeight - bottom : fieldTop < top + 12 ? fieldTop - top - 12 : 0;
        if (delta) scroll.current?.scrollTo({ y: Math.max(0, offset.current + delta), animated: true });
      });
    });
  }
  function updateViewport() {
    viewport.current?.measureInWindow((_x, top, _width, height) => {
      setOverlap(keyboardTop.current === null ? 0 : Math.max(0, top + height - keyboardTop.current));
      requestAnimationFrame(reveal);
    });
  }
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const show = Keyboard.addListener('keyboardDidShow', event => {
      keyboardTop.current = event.endCoordinates.screenY;
      updateViewport();
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => {
      keyboardTop.current = null;
      focused.current = null;
      setOverlap(0);
    });
    return () => { show.remove(); hide.remove(); };
  }, []);
  useEffect(() => { if (keyboardTop.current !== null) requestAnimationFrame(reveal); }, [overlap]);

  return <FocusedFieldContext.Provider value={field => { focused.current = field; requestAnimationFrame(reveal); }}>
    <View ref={viewport} collapsable={false} style={{ flex: 1 }} onLayout={updateViewport}>
      <ScrollView {...props} ref={scroll} style={[{ flex: 1 }, props.style]}
        keyboardShouldPersistTaps="handled" scrollEventThrottle={16}
        onScroll={event => { offset.current = event.nativeEvent.contentOffset.y; props.onScroll?.(event); }}
        onContentSizeChange={(width, height) => { if (keyboardTop.current !== null) reveal(); props.onContentSizeChange?.(width, height); }}
        contentContainerStyle={contentContainerStyle}>
        {props.children}
        {overlap > 0 && <View style={{ height: overlap }} />}
      </ScrollView>
    </View>
  </FocusedFieldContext.Provider>;
}
