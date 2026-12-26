import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { TradeChips } from '@/components/BusinessTypes';
import { useReadOnlyReason } from '@/components/PlanNotice';
import { Button, colors, Empty, Notice, styles as ui } from '@/components/ui';
import { isService, type CatalogItem } from '@/lib/catalog';
import { errorMessage, newId } from '@/lib/format';
import { t } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { applianceGroup, applianceGroups, catalogFor, saveWorkspaceRecords } from '@/lib/shared';
import { supabase } from '@/lib/supabase';
import type { Product } from '@/lib/types';

type Row = { kind: 'group'; key: string; label: string; count: number } | { kind: 'item'; item: CatalogItem; added: boolean };

// Add many ready-made products at once: tick what the business sells (shown for its types of
// business), then give each a price and stock on the next step. Items left without a price are skipped.
export default function AddFromList() {
  const { data, organization, profile, reload } = useSession();
  const readOnly = useReadOnlyReason();
  const [types, setTypes] = useState<string[]>(organization?.business_types || []);
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [step, setStep] = useState<'pick' | 'price'>('pick');
  const [prices, setPrices] = useState<Record<string, { price: string; stock: string }>>({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const have = new Set(data.products.map(item => item.name.trim().toLowerCase()));
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const items = catalogFor(types).filter(item => words.every(word => item.name.toLowerCase().includes(word)));
  const byName = new Map(catalogFor([]).map(item => [item.name, item]));
  const groupLabel = (key: string) => applianceGroups.find(([value]) => value === key)?.[1] || 'Other';
  const rows: Row[] = [];
  const groups = new Map<string, CatalogItem[]>();
  for (const item of items) {
    const key = applianceGroup(item);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(item);
  }
  for (const [key, list] of groups) {
    rows.push({ kind: 'group', key, label: groupLabel(key), count: list.length });
    for (const item of list) rows.push({ kind: 'item', item, added: have.has(item.name.toLowerCase()) });
  }
  const toggle = (name: string) => setPicked(current => current.includes(name) ? current.filter(item => item !== name) : [...current, name]);
  const toggleGroup = (key: string) => {
    const names = (groups.get(key) || []).filter(item => !have.has(item.name.toLowerCase())).map(item => item.name);
    const all = names.every(name => picked.includes(name));
    setPicked(current => all ? current.filter(name => !names.includes(name)) : [...new Set([...current, ...names])]);
  };
  const chosen = picked.map(name => byName.get(name)).filter((item): item is CatalogItem => Boolean(item));

  const save = async () => {
    setError('');
    if (!profile) return;
    const products: Product[] = chosen.flatMap(item => {
      const price = Number(prices[item.name]?.price);
      if (!(price > 0)) return [];
      const stock = isService(item) ? 0 : Math.max(0, Number(prices[item.name]?.stock) || 0);
      return [{ id: newId('P'), name: item.name, category: item.category, description: '', hsn: item.hsn, unit: item.unit, gst: item.gst, image: '', stock, customer: price, technician: price, shop: price }];
    });
    if (!products.length) { setError(t('Enter a price for at least one product.')); return; }
    setSaving(true);
    try {
      for (let start = 0; start < products.length; start += 100) await saveWorkspaceRecords(supabase, profile, 'products', products.slice(start, start + 100));
      await reload();
      router.back();
    } catch (saveError) {
      setError(errorMessage(saveError, t('Save failed. Try again.')));
    } finally {
      setSaving(false);
    }
  };

  if (step === 'price') {
    return (
      <View style={ui.screen}>
        <Stack.Screen options={{ title: t('Set prices') }} />
        <FlatList
          data={chosen}
          keyExtractor={item => item.name}
          contentContainerStyle={ui.padded}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={
            <View style={{ gap: 8, marginBottom: 8 }}>
              {error ? <Notice tone="error">{error}</Notice> : null}
              <Text style={local.note}>{t('Your selling price to customers. Items left without a price are not added.')}</Text>
            </View>
          }
          renderItem={({ item }) => (
            <View style={local.priceRow}>
              <View style={ui.flex}>
                <Text style={local.name}>{item.name}</Text>
                <Text style={local.note}>{`${t(item.category)} · ${item.unit} · GST ${item.gst}%`}</Text>
              </View>
              <TextInput style={local.input} value={prices[item.name]?.price || ''} onChangeText={price => setPrices(current => ({ ...current, [item.name]: { stock: current[item.name]?.stock || '', price } }))} keyboardType="decimal-pad" placeholder={t('₹ per {unit}', { unit: item.unit })} placeholderTextColor={colors.muted} accessibilityLabel={t('Price of {name}', { name: item.name })} />
              {isService(item) ? <View style={local.stockGap} /> : (
                <TextInput style={[local.input, local.stock]} value={prices[item.name]?.stock || ''} onChangeText={stock => setPrices(current => ({ ...current, [item.name]: { price: current[item.name]?.price || '', stock } }))} keyboardType="decimal-pad" placeholder={t('Stock')} placeholderTextColor={colors.muted} accessibilityLabel={t('Stock of {name}', { name: item.name })} />
              )}
            </View>
          )}
          ListFooterComponent={
            <View style={{ gap: 10, marginTop: 14 }}>
              <Text style={local.note}>{t('Technician and shop prices start the same; change them any time in the catalogue.')}</Text>
              <Button label={t('Add products')} onPress={save} disabled={saving || Boolean(readOnly)} />
              <Button label={t('Back')} variant="link" onPress={() => setStep('pick')} />
            </View>
          }
        />
      </View>
    );
  }

  return (
    <View style={ui.screen}>
      <Stack.Screen options={{ title: t('Add from ready-made list') }} />
      <FlatList
        data={rows}
        keyExtractor={row => row.kind === 'group' ? `group-${row.key}` : row.item.name}
        contentContainerStyle={ui.padded}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={{ gap: 10, marginBottom: 6 }}>
            {readOnly ? <Notice tone="warning">{readOnly}</Notice> : null}
            <Text style={ui.label}>{t('Type of business')}</Text>
            <TradeChips value={types} onChange={setTypes} />
            <View style={local.search}>
              <Ionicons name="search" size={18} color={colors.muted} />
              <TextInput value={query} onChangeText={setQuery} placeholder={t('Search, e.g. emulsion, MCB, plywood')} placeholderTextColor={colors.muted} style={local.searchInput} autoCorrect={false} />
            </View>
            <Button label={t('Add one product myself')} variant="link" onPress={() => router.replace('/catalog/edit')} />
          </View>
        }
        ListEmptyComponent={<Empty text={t('No ready-made items for these types.')} />}
        renderItem={({ item: row }) => row.kind === 'group' ? (
          <View style={local.group}>
            <Text style={[local.groupText, ui.flex]}>{`${t(row.label)} (${row.count})`}</Text>
            <Pressable accessibilityRole="button" hitSlop={8} onPress={() => toggleGroup(row.key)}><Text style={local.link}>{t('Select all')}</Text></Pressable>
          </View>
        ) : (
          <Pressable style={local.row} disabled={row.added} onPress={() => toggle(row.item.name)} accessibilityRole="checkbox" accessibilityState={{ checked: picked.includes(row.item.name), disabled: row.added }}>
            <Ionicons name={row.added ? 'checkmark-done' : picked.includes(row.item.name) ? 'checkbox' : 'square-outline'} size={22} color={row.added ? colors.muted : colors.teal} />
            <Text style={[local.name, ui.flex, row.added && { color: colors.muted }]}>{row.item.name}</Text>
            <Text style={local.note}>{row.added ? t('Added') : row.item.unit}</Text>
          </Pressable>
        )}
      />
      <View style={local.footer}>
        <Button label={picked.length ? t('Next: set prices ({count})', { count: picked.length }) : t('Tick at least one product.')} onPress={() => setStep('price')} disabled={!picked.length} />
      </View>
    </View>
  );
}

const local = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: colors.line, borderRadius: 10, paddingHorizontal: 12, backgroundColor: colors.paper },
  searchInput: { flex: 1, paddingVertical: 10, fontSize: 15, color: colors.ink },
  group: { flexDirection: 'row', alignItems: 'center', paddingTop: 14, paddingBottom: 6, borderBottomWidth: 1, borderColor: colors.line },
  groupText: { fontSize: 14, fontWeight: '800', color: colors.ink },
  link: { fontSize: 13, fontWeight: '700', color: colors.teal },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9 },
  name: { fontSize: 14, color: colors.ink },
  note: { fontSize: 12, color: colors.muted },
  footer: { padding: 12, borderTopWidth: 1, borderColor: colors.line, backgroundColor: colors.paper },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, borderBottomWidth: 1, borderColor: colors.line },
  input: { width: 96, borderWidth: 1, borderColor: colors.line, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 8, fontSize: 14, color: colors.ink, backgroundColor: colors.paper },
  stock: { width: 64 },
  stockGap: { width: 64 }
});
