import { Text } from '../font/AppTypography';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemeColors } from '../theme/colors';
import { useFontSettings } from '../font/FontSettingsContext';
import { AppTab } from '../types/navigation';
import { useBookingKycAlerts } from '../services/booking-kyc-alerts';

const items = [
  { label: 'Dashboard', icon: 'grid-outline' },
  { label: 'Form', icon: 'document-text-outline' },
  { label: 'Chat', icon: 'chatbubble-ellipses-outline' },
  { label: 'Reports', icon: 'bar-chart-outline' },
  { label: 'Attendance', icon: 'calendar-outline' },
] as const;

type BottomNavigationProps = {
  activeTab: AppTab;
  onSelect: (tab: AppTab) => void;
  theme: ThemeColors;
  chatUnread?: number;
};

export function BottomNavigation({ activeTab, chatUnread = 0, onSelect, theme }: BottomNavigationProps) {
  const { size } = useFontSettings();
  const { unread: kycUnread } = useBookingKycAlerts();
  const totalChatUnread = chatUnread + kycUnread;
  return (
    <View style={[styles.bar, { backgroundColor: theme.surface, borderTopColor: theme.surfaceBorder }]}>
      {items.map((item) => {
        const active = item.label === activeTab;
        return (
          <Pressable key={item.label} onPress={() => onSelect(item.label)} style={styles.item}>
            <View>
              <Ionicons name={item.icon} size={25} color={active ? theme.primary : theme.textMuted} />
              {item.label === 'Chat' && totalChatUnread > 0 && (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{totalChatUnread > 99 ? '99+' : totalChatUnread}</Text>
                </View>
              )}
            </View>
            <Text style={[styles.label, { color: active ? theme.primary : theme.textMuted, fontSize: size('menu', 11) }, active && styles.activeLabel]}>{item.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    height: 78,
    flexDirection: 'row',
    borderTopWidth: 1,
  },
  item: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  label: {
    fontSize: 11,
  },
  activeLabel: {
    fontWeight: '600',
  },
  badge: {
    position: 'absolute',
    top: -8,
    right: -10,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: '#EF4444',
    borderWidth: 2,
    borderColor: '#091522',
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
  },
});
