import { forwardRef } from 'react';
import { StyleSheet, Text as NativeText, TextInput as NativeTextInput, TextInputProps, TextProps } from 'react-native';

import { FontCategory, TEXT_WEIGHT_VALUES, useFontSettings } from './FontSettingsContext';

// Keep stronger styles for headings, actions and emphasis. Only regular text
// follows the user's reading preference.
export const Text = forwardRef<NativeText, TextProps & { fontCategory?: FontCategory }>(function AppText({ style, fontCategory, ...props }, ref) {
  const { preferences, size } = useFontSettings();
  const flattened = StyleSheet.flatten(style);
  const existing = flattened?.fontWeight;
  const emphasized = existing === 'bold' || (existing !== undefined && Number(existing) >= 600);
  const scaledSize = fontCategory && flattened?.fontSize !== undefined ? size(fontCategory, flattened.fontSize) : undefined;
  const scaledLineHeight = scaledSize && flattened?.lineHeight ? Math.max(flattened.lineHeight, Math.ceil(scaledSize * 1.4)) : undefined;
  return <NativeText {...props} ref={ref} style={[style, scaledSize !== undefined && { fontSize: scaledSize }, scaledLineHeight !== undefined && { lineHeight: scaledLineHeight }, !emphasized && { fontWeight: TEXT_WEIGHT_VALUES[preferences.textWeight] }]} />;
});

export const TextInput = forwardRef<NativeTextInput, TextInputProps & { fontCategory?: FontCategory }>(function AppTextInput({ style, fontCategory, ...props }, ref) {
  const { preferences, size } = useFontSettings();
  const flattened = StyleSheet.flatten(style);
  const scaledSize = fontCategory ? size(fontCategory, Math.max(14, flattened?.fontSize ?? 14)) : undefined;
  return <NativeTextInput {...props} ref={ref} style={[style, scaledSize !== undefined && { fontSize: scaledSize }, { fontWeight: TEXT_WEIGHT_VALUES[preferences.textWeight] }]} />;
});
