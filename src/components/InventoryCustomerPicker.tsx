import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Text, TextInput } from '../font/AppTypography';
import { Button } from './NativePage';
import { apiFetch } from '../services/api';
import { ThemeColors } from '../theme/colors';
type Customer = { id: string; name?: string; phone?: string };
export function InventoryCustomerPicker({ project, seller, value, customerName, customerPhone, onChange, theme }: {
  project: string; seller: string; value: string; customerName?: string; customerPhone?: string;
  onChange: (id: string) => void; theme: ThemeColors;
}) {
  const [search, setSearch] = useState(''), [keyword, setKeyword] = useState('');
  const [rows, setRows] = useState<Customer[]>([]), [page, setPage] = useState(1), [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(false), [error, setError] = useState(''), [retry, setRetry] = useState(0);
  useEffect(() => { setSearch(''); setKeyword(''); setPage(1); }, [project, seller]);
  useEffect(() => { const timer = setTimeout(() => { setKeyword(search.trim()); setPage(1); }, 300); return () => clearTimeout(timer); }, [search]);
  useEffect(() => {
    if (!project || !seller) { setRows([]); return; }
    let active = true; setLoading(true); setError('');
    apiFetch<{ rows: Customer[]; totalPages: number }>(`/inventories/customer-leads?${new URLSearchParams({ project_id: project, seller_id: seller, keyword, page: String(page) })}`)
      .then(data => { if (active) { setRows(data.rows); setPages(data.totalPages); } })
      .catch(e => { if (active) { setRows([]); setError(e.message); } }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [project, seller, keyword, page, retry]);
  const selected = rows.find(row => row.id === value);
  return <View style={{ gap: 8 }}>
    <Text style={{ color: theme.textMuted }} fontCategory="label">Customer / Lead</Text>
    {!project || !seller ? <Text style={{ color: theme.textMuted }}>Select project and selling employee first.</Text> : <>
      {!!value && <View style={{ padding: 10, borderWidth: 1, borderColor: theme.primary, borderRadius: 10 }}><Text style={{ color: theme.text }}>{selected?.name || customerName || 'Selected customer'}</Text><Text style={{ color: theme.textMuted }}>{selected?.phone || customerPhone || ''}</Text><Button label="Clear Customer" theme={theme} onPress={() => onChange('')} /></View>}
      <TextInput accessibilityLabel="Search customer name or mobile" placeholder="Search customer name or mobile" placeholderTextColor={theme.textMuted} value={search} onChangeText={setSearch} style={{ minHeight: 44, paddingHorizontal: 12, borderWidth: 1, borderRadius: 10, borderColor: theme.surfaceBorder, color: theme.text }} />
      {loading ? <Text style={{ color: theme.textMuted }}>Loading customers...</Text> : rows.map(row => <Pressable key={row.id} accessibilityRole="radio" accessibilityState={{ checked: value === row.id }} onPress={() => onChange(row.id)} style={{ padding: 10, borderWidth: 1, borderRadius: 10, borderColor: value === row.id ? theme.primary : theme.surfaceBorder }}><Text style={{ color: theme.text }}>{value === row.id ? '● ' : '○ '}{row.name || 'Unnamed customer'}</Text><Text style={{ color: theme.textMuted }}>{row.phone || 'No mobile number'}</Text></Pressable>)}
      {!loading && !rows.length && !error && <Text style={{ color: theme.textMuted }}>No assigned customers found.</Text>}
      {!!error && <><Text style={{ color: theme.danger }}>{error}</Text><Button label="Try Again" theme={theme} onPress={() => setRetry(value => value + 1)} /></>}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><Button label="Previous" theme={theme} disabled={loading || page <= 1} onPress={() => setPage(value => value - 1)} /><Text style={{ color: theme.textMuted }}>{page}/{pages}</Text><Button label="Next" theme={theme} disabled={loading || page >= pages} onPress={() => setPage(value => value + 1)} /></View>
    </>}
  </View>;
}
