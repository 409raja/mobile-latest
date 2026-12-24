import { Text } from '../font/AppTypography';
import { SafeAreaView, StyleSheet, View } from 'react-native';

import { colors } from '../theme/colors';

export function SetupScreen() {
  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.container}>
        <View style={styles.mark}>
          <Text style={styles.markText} fontCategory="content">CRM</Text>
        </View>

        <Text style={styles.eyebrow} fontCategory="content">MOBILE APP</Text>
        <Text style={styles.title} fontCategory="header">React Native foundation is ready.</Text>
        <Text style={styles.description} fontCategory="content">
          Android and iOS will share this Expo and TypeScript codebase.
        </Text>

        <View style={styles.statusCard}>
          <View style={styles.statusDot} />
          <View style={styles.statusCopy}>
            <Text style={styles.statusTitle} fontCategory="content">Setup complete</Text>
            <Text style={styles.statusText} fontCategory="content">
              Existing CRM screens and APIs remain unchanged.
            </Text>
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  container: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  mark: {
    width: 64,
    height: 64,
    marginBottom: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  markText: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: 1,
  },
  eyebrow: {
    marginBottom: 10,
    color: colors.primary,
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 2,
  },
  title: {
    maxWidth: 310,
    color: colors.text,
    fontSize: 32,
    fontWeight: '700',
    lineHeight: 44,
  },
  description: {
    maxWidth: 330,
    marginTop: 14,
    color: colors.textMuted,
    fontSize: 16,
    lineHeight: 24,
  },
  statusCard: {
    flexDirection: 'row',
    marginTop: 36,
    padding: 18,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    backgroundColor: colors.surface,
  },
  statusDot: {
    width: 10,
    height: 10,
    marginTop: 5,
    marginRight: 12,
    borderRadius: 5,
    backgroundColor: colors.success,
  },
  statusCopy: {
    flex: 1,
  },
  statusTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  statusText: {
    marginTop: 4,
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 19,
  },
});
