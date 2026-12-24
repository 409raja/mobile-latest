import { Text } from '../font/AppTypography';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemeColors } from '../theme/colors';
import { useFontSettings } from '../font/FontSettingsContext';
import { Sparkline } from './Sparkline';

type IconName = keyof typeof Ionicons.glyphMap;

type MetricCardProps = {
  width?: number;
  title: string;
  value: number;
  icon: IconName;
  accent: string;
  accentEnd: string;
  points?: string;
  theme: ThemeColors;
  onPress?: () => void;
};

export function MetricCard({ title, value, icon, accent, accentEnd, points, theme, onPress, width }: MetricCardProps) {
  const { size } = useFontSettings();
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${title}: ${value}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.cardFrame,
        width ? { width } : null,
        { shadowColor: accent },
        pressed && styles.pressed,
      ]}
    >
      <LinearGradient
        colors={[theme.surfaceRaised, theme.surface]}
        end={{ x: 0.85, y: 1 }}
        start={{ x: 0.05, y: 0 }}
        style={[styles.card, { borderColor: theme.surfaceBorder }]}
      >
        <View style={styles.mainRow}>
          <LinearGradient colors={[accent, accentEnd]} style={[styles.iconCircle, { shadowColor: accent }]}>
            <Ionicons name={icon} size={22} color="#FFFFFF" />
          </LinearGradient>

          <Ionicons name="chevron-forward" size={14} color={theme.textMuted} />
        </View>

        <Text style={[styles.value, { color: theme.text, fontSize: size('number', 20) }]}>{value}</Text>
        <Text style={[styles.title, { color: theme.text, fontSize: size('cardTitle', 14) }]}>{title}</Text>

        <View style={styles.sparkline}>
          <Sparkline color={accent} points={points} />
        </View>
      </LinearGradient>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  cardFrame: {
    width: '30%',
    minHeight: 145,
    borderRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
    elevation: 7,
  },
  card: {
    flex: 1,
    padding: 10,
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
  },
  pressed: {
    opacity: 0.9,
    transform: [{ translateY: 2 }, { scale: 0.985 }],
  },
  iconCircle: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 19,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 7,
    elevation: 6,
  },
  mainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    width: '100%',
    marginTop: 4,
    fontSize: 14,
    fontWeight: '600',
  },
  value: {
    width: '100%',
    marginTop: 8,
    fontSize: 20,
    fontWeight: '700',
  },
  sparkline: {
    height: 18,
    marginTop: 4,
  },
});
