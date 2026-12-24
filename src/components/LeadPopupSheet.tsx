import { ReactNode } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '../font/AppTypography';
import { ThemeColors } from '../theme/colors';
import { KeyboardViewport } from './KeyboardViewport';

export function LeadPopupSheet({ visible, title, theme, busy, onClose, children, footer }: {
  visible: boolean; title: string; theme: ThemeColors; busy?: boolean;
  onClose: () => void; children: ReactNode; footer?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const close = () => { if (!busy) onClose(); };
  return <Modal transparent statusBarTranslucent navigationBarTranslucent animationType="slide" visible={visible} onRequestClose={close}>
    <View style={styles.backdrop}>
      <Pressable accessibilityLabel={`Close ${title}`} style={StyleSheet.absoluteFill} disabled={busy} onPress={close} />
      {/* AppHeader and DashboardScreen both reserve a 64-point company header. */}
      <View style={{ height: insets.top + 64 + 8, pointerEvents: 'none' }} />
      <KeyboardViewport style={{ paddingLeft: Math.max(12, insets.left), paddingRight: Math.max(12, insets.right), paddingBottom: 12 }}>
        <View accessibilityViewIsModal style={[styles.sheet, { backgroundColor: theme.background, borderColor: theme.surfaceBorder }]}>
          <View style={[styles.header, { borderBottomColor: theme.divider }]}>
            <Text style={[styles.title, { color: theme.text }]} fontCategory="header">{title}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={`Close ${title}`} disabled={busy} hitSlop={10} onPress={close}>
              <Ionicons name="close" size={25} color={theme.text} />
            </Pressable>
          </View>
          {children}
          {footer && <View style={[styles.footer, { borderTopColor: theme.divider }]}>{footer}</View>}
        </View>
      </KeyboardViewport>
      <View style={{ height: insets.bottom }} />
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: '#00000088' },
  sheet: { flex: 1, minHeight: 0, width: '100%', maxWidth: 520, alignSelf: 'center', borderWidth: 1, borderRadius: 18, overflow: 'hidden' },
  header: { flexShrink: 0, minHeight: 58, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: 1 },
  title: { flex: 1, fontSize: 20, fontWeight: '700' },
  footer: { flexShrink: 0, padding: 12, borderTopWidth: 1 },
});
