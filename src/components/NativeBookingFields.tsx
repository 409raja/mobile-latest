import { Text } from '../font/AppTypography';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Card, Field, Label, Select } from './NativePage';
import { ThemeColors } from '../theme/colors';
import bookingFields from '../data/booking-fields.json';

export function calculatePricing(data: Record<string, string>) {
  const result = { ...data };
  for (let i = 0; i < bookingFields.priceRows.length; i++) {
    if (i === 2) continue;
    const rate = data[`price_${i}_rate`]; const area = data[`price_${i}_area`];
    if (rate !== undefined && rate !== '' && area !== undefined && area !== '') result[`price_${i}_total`] = (Number(rate) * Number(area)).toFixed(2);
  }
  result.price_2_total = (Number(result.price_0_total || 0) - Number(result.price_1_total || 0)).toFixed(2);
  result.price_total = [2, 3, 4, 5, 6, 7, 8].reduce((total, index) => total + Number(result[`price_${index}_total`] || 0), 0).toFixed(2);
  return result;
}

export function NativeBookingFields({ form, onChange, theme }: { form: Record<string, string>; onChange: (data: Record<string, string>) => void; theme: ThemeColors }) {
  const [expanded, setExpanded] = useState('Booking & payment');
  function change(key: string, value: string) { onChange(calculatePricing({ ...form, [key]: value })); }
  return <>{bookingFields.groups.map(group => <Card theme={theme} key={group.title}><Pressable accessibilityRole="button" accessibilityState={{ expanded: expanded === group.title }} onPress={() => setExpanded(expanded === group.title ? '' : group.title)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: theme.primary, fontWeight: '800' }} fontCategory="content">{group.title} {expanded === group.title ? '−' : '+'}</Text></Pressable>{expanded === group.title && group.fields.map(item => item.type === 'select' ? <Select key={item.key} theme={theme} label={item.label} value={form[item.key] || ''} options={[{ value: '', label: 'Select' }, ...('options' in item ? item.options || [] : []).map(value => ({ value, label: value }))]} onChange={value => change(item.key, value)} /> : <Field key={item.key} theme={theme} label={item.label + (item.type === 'date' ? ' (YYYY-MM-DD)' : '')} value={form[item.key] || ''} onChange={value => change(item.key, value)} numeric={item.type === 'number'} multiline={item.type === 'textarea' || item.key.includes('address')} />)}</Card>)}<Card theme={theme}><Label theme={theme}>Consideration / cost sheet</Label>{bookingFields.priceRows.map((label, index) => <View key={label} style={{ gap: 8, paddingVertical: 10 }}><Text style={{ color: theme.text, fontWeight: '700' }} fontCategory="content">{label}</Text>{index === 2 ? <Label theme={theme}>₹{form.price_2_total || '0'}</Label> : <>{['rate', 'area', 'total'].map(key => <Field key={key} theme={theme} label={`${label} ${key}`} value={form[`price_${index}_${key}`] || ''} onChange={value => change(`price_${index}_${key}`, value)} numeric />)}</>}</View>)}<Text style={{ color: theme.primary, fontWeight: '800', fontSize: 20 }} fontCategory="content">Total: ₹{form.price_total || '0'}</Text></Card></>;
}
