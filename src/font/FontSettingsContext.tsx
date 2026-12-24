import * as SecureStore from 'expo-secure-store';
import { createContext, PropsWithChildren, useContext, useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';

export const FONT_CATEGORIES = ['header', 'menu', 'label', 'content', 'input', 'chatMessage', 'cardTitle', 'number'] as const;
export const FONT_LEVELS = ['small', 'default', 'large', 'extraLarge'] as const;

export const TEXT_WEIGHTS = ['normal', 'medium', 'semiBold'] as const;
export type TextWeight = typeof TEXT_WEIGHTS[number];
export const TEXT_WEIGHT_LABELS: Record<TextWeight, string> = { normal: 'Normal', medium: 'Medium', semiBold: 'Semi Bold' };
export const TEXT_WEIGHT_VALUES = { normal: '400', medium: '500', semiBold: '600' } as const;

export type FontCategory = typeof FONT_CATEGORIES[number];
export type FontLevel = typeof FONT_LEVELS[number];
export type FontOverride = FontLevel | 'overall';

export type FontPreferences = {
  overall: FontLevel;
  textWeight: TextWeight;
  categories: Record<FontCategory, FontOverride>;
};

export const FONT_LEVEL_LABELS: Record<FontLevel, string> = { small: 'Small', default: 'Default', large: 'Large', extraLarge: 'Extra Large' };
export const FONT_CATEGORY_LABELS: Record<FontCategory, string> = { header: 'Header', menu: 'Menu', label: 'Labels', content: 'Content', input: 'Input & Typing', chatMessage: 'Chat Messages', cardTitle: 'Card Titles', number: 'Numbers' };
const FONT_SCALES: Record<FontLevel, number> = { small: 0.9, default: 1, large: 1.12, extraLarge: 1.2 };
const STORAGE_KEY = 'leadflow-font-preferences-v1';

export const DEFAULT_FONT_PREFERENCES: FontPreferences = {
  overall: 'default',
  textWeight: 'medium',
  categories: Object.fromEntries(FONT_CATEGORIES.map((category) => [category, 'overall'])) as Record<FontCategory, FontOverride>,
};

type FontSettingsValue = {
  preferences: FontPreferences;
  reset: () => void;
  setTextWeight: (weight: TextWeight) => void;
  setCategory: (category: FontCategory, level: FontOverride) => void;
  setOverall: (level: FontLevel) => void;
  size: (category: FontCategory, baseSize: number) => number;
};

const FontSettingsContext = createContext<FontSettingsValue | null>(null);

function validPreferences(value: unknown): FontPreferences {
  const candidate = value as Partial<FontPreferences> | null;
  const overall = FONT_LEVELS.includes(candidate?.overall as FontLevel) ? candidate!.overall as FontLevel : 'default';
  const categories = { ...DEFAULT_FONT_PREFERENCES.categories };
  FONT_CATEGORIES.forEach((category) => {
    const selected = candidate?.categories?.[category];
    if (selected === 'overall' || FONT_LEVELS.includes(selected as FontLevel)) categories[category] = selected as FontOverride;
  });
  const textWeight = TEXT_WEIGHTS.includes(candidate?.textWeight as TextWeight) ? candidate!.textWeight as TextWeight : 'medium';
  return { overall, categories, textWeight };
}

async function readPreferences() {
  const raw = Platform.OS === 'web' ? globalThis.localStorage?.getItem(STORAGE_KEY) : await SecureStore.getItemAsync(STORAGE_KEY);
  if (!raw) return DEFAULT_FONT_PREFERENCES;
  try { return validPreferences(JSON.parse(raw)); } catch { return DEFAULT_FONT_PREFERENCES; }
}

async function writePreferences(preferences: FontPreferences) {
  const value = JSON.stringify(preferences);
  if (Platform.OS === 'web') globalThis.localStorage?.setItem(STORAGE_KEY, value);
  else await SecureStore.setItemAsync(STORAGE_KEY, value);
}

export function FontSettingsProvider({ children }: PropsWithChildren) {
  const [loaded, setLoaded] = useState(false);
  const [preferences, setPreferences] = useState<FontPreferences>(DEFAULT_FONT_PREFERENCES);
  useEffect(() => { let active = true; void readPreferences().catch(() => DEFAULT_FONT_PREFERENCES).then((saved) => { if (active) { setPreferences(saved); setLoaded(true); } }); return () => { active = false; }; }, []);
  useEffect(() => { if (loaded) void writePreferences(preferences).catch(() => undefined); }, [preferences, loaded]);

  const value = useMemo<FontSettingsValue>(() => ({
    preferences,
    setTextWeight: (textWeight) => setPreferences((current) => ({ ...current, textWeight })),
    reset: () => setPreferences(DEFAULT_FONT_PREFERENCES),
    setCategory: (category, level) => setPreferences((current) => ({ ...current, categories: { ...current.categories, [category]: level } })),
    setOverall: (overall) => setPreferences((current) => ({ ...current, overall })),
    size: (category, baseSize) => {
      const selection = preferences.categories[category];
      const level = selection === 'overall' ? preferences.overall : selection;
      return Math.max(10, Math.round(baseSize * FONT_SCALES[level]));
    },
  }), [preferences]);

  return <FontSettingsContext.Provider value={value}>{children}</FontSettingsContext.Provider>;
}

export function useFontSettings() {
  const value = useContext(FontSettingsContext);
  if (!value) throw new Error('useFontSettings must be used inside FontSettingsProvider.');
  return value;
}
