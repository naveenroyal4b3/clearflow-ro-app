import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { BarcodeScanner } from '@/components/BarcodeScanner';
import { Chips } from '@/components/Chips';
import { useReadOnlyReason } from '@/components/PlanNotice';
import { Button, Card, colors, Empty, Field, Notice, Screen, Select, styles as ui } from '@/components/ui';
import { errorMessage, money, newId, today } from '@/lib/format';
import { msg, t } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import {
  addToCart, cartCount, changeDue, cleanCode, counterMethods, createSalesDocument, ensureWalkInCustomer, productByCode, recordPayment, saveWorkspaceRecords,
  searchProducts, setCartQty, shortStock, soldCounts, taxBreakup, walkInCustomerId
} from '@/lib/shared';
import { supabase } from '@/lib/supabase';
import type { CartLine } from '@/lib/shared';

msg('On credit (pay later)');

// Counter billing (shops, restaurants, salons, stationery): scan a barcode with the camera, search
// or tap a product to add it, take cash, UPI or card (or bill on credit) and open the saved bill to
// print or share. A barcode not found can be linked to a product. Owner only.
export default function Counter() {
  const { data, organization, profile, reload } = useSession();
  const readOnly = useReadOnlyReason();
  const [cart, setCart] = useState<CartLine[]>([]);
  const [search, setSearch] = useState('');
  const [scanning, setScanning] = useState(false);
  const [unknown, setUnknown] = useState('');
  const [linkTo, setLinkTo] = useState('');
  const [customerId, setCustomerId] = useState(walkInCustomerId);
  const [method, setMethod] = useState('Cash');
  const [given, setGiven] = useState('');
  const [gst, setGst] = useState(Boolean(organization?.gstin));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const sold = useMemo(() => soldCounts(data.documents), [data.documents]);

  if (profile?.role !== 'owner') return <Screen><Notice>{t('Only the business owner can bill at the counter.')}</Notice></Screen>;

  const product = (id: string) => data.products.find(item => item.id === id);
  const priceOf = (id: string) => product(id)?.customer ?? 0;
  const sellable = data.products.filter(item => (item.customer ?? 0) > 0 || item.category === 'Services');
  const results = searchProducts(sellable, search, sold, search ? 20 : 12);
  const bill = taxBreakup(cart.map(line => ({ ...line, gst: product(line.productId)?.gst ?? 0 })), { gstEnabled: gst });
  const people = data.customers.filter(item => item.id !== walkInCustomerId);
  const unlinked = data.products.filter(item => !item.barcode).sort((a, b) => a.name.localeCompare(b.name));

  const add = (id: string) => { setCart(current => addToCart(current, id, priceOf(id))); setError(''); };
  const scanned = (code: string) => {
    setScanning(false);
    const found = productByCode(data.products, code);
    if (found) { add(found.id); return; }
    setUnknown(cleanCode(code));
    setLinkTo(unlinked[0]?.id || '');
  };
  const link = async () => {
    const item = product(linkTo);
    if (!item || !profile) return;
    if (readOnly) { Alert.alert(t('Can’t save'), readOnly); return; }
    setSaving(true);
    try {
      await saveWorkspaceRecords(supabase, profile, 'products', [{ ...item, barcode: unknown }]);
      await reload();
      add(item.id);
      setUnknown('');
    } catch (saveError) { setError(errorMessage(saveError, t('Save failed. Try again.'))); }
    finally { setSaving(false); }
  };
  const saveBill = async () => {
    if (!cart.length || !profile) return;
    if (readOnly) { Alert.alert(t('Can’t save'), readOnly); return; }
    const short = shortStock(cart, data.products);
    if (short.length) { const item = product(short[0].productId); setError(t('Only {stock} of {name} in stock. Add the stock in Purchases first.', { stock: item?.stock ?? 0, name: item?.name || '' })); return; }
    if (method === 'Credit' && customerId === walkInCustomerId) { setError(t('Choose the customer for a bill on credit.')); return; }
    setError('');
    setSaving(true);
    try {
      const day = today();
      if (customerId === walkInCustomerId) await ensureWalkInCustomer(supabase, profile, data.customers);
      const id = await createSalesDocument(supabase, { type: 'Invoice', customerId, date: day, due: day, gst, items: cart.map(line => ({ ...line, section: '' })) });
      if (id && method !== 'Credit') await recordPayment(supabase, { id: newId('PAY'), documentId: id, amount: bill.total, date: day, method, note: t('Paid at the counter'), settles: true });
      await reload();
      setCart([]); setGiven(''); setCustomerId(walkInCustomerId); setMethod('Cash'); setSearch('');
      if (id) router.push({ pathname: '/sales/[id]', params: { id: String(id) } });
    } catch (saveError) { setError(errorMessage(saveError, t('Save failed. Try again.'))); }
    finally { setSaving(false); }
  };

  if (unknown) {
    return (
      <Screen>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Text style={local.title}>{t('New barcode')}</Text>
        <Text style={local.note}>{t('No product has barcode {code}. Choose the product it is on; next time the scan adds it.', { code: unknown })}</Text>
        {unlinked.length ? <Select label={t('Product')} value={linkTo} onChange={setLinkTo} options={unlinked.map(item => ({ value: item.id, label: item.name }))} /> : <Empty text={t('No product has barcode {code}.', { code: unknown })} />}
        {unlinked.length ? <Button label={t('Link & add to bill')} onPress={link} disabled={saving || !linkTo} /> : null}
        <Button label={t('Cancel')} variant="secondary" onPress={() => setUnknown('')} />
      </Screen>
    );
  }

  return (
    <Screen>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button label={t('Scan barcode')} onPress={() => setScanning(true)} />
      <BarcodeScanner visible={scanning} onClose={() => setScanning(false)} onScan={scanned} />
      <Field label={t('Scan barcode or search')} value={search} onChangeText={setSearch} placeholder={t('Type a name or code')} autoCorrect={false} />
      <View style={local.grid}>
        {results.map(item => (
          <Pressable key={item.id} style={local.tile} onPress={() => add(item.id)} accessibilityRole="button" accessibilityLabel={t('{name} added', { name: item.name })}>
            <Text style={local.tileName} numberOfLines={2}>{item.name}</Text>
            <Text style={local.note}>{money(item.customer ?? 0)}{item.category !== 'Services' && typeof item.stock === 'number' ? ` · ${t('{stock} in stock', { stock: item.stock })}` : ''}</Text>
          </Pressable>
        ))}
      </View>
      {!results.length ? <Text style={local.note}>{data.products.length ? t('No product matches. Scan again or add the product in the catalogue.') : t('Add products to the catalogue first.')}</Text> : null}

      <Card>
        <Text style={local.title}>{t('Bill · {count} items', { count: cartCount(cart) })}</Text>
        {cart.length ? cart.map(line => (
          <View key={line.productId} style={local.line}>
            <View style={{ flex: 1 }}>
              <Text style={local.lineName} numberOfLines={2}>{product(line.productId)?.name || ''}</Text>
              <Text style={local.note}>{`${money(line.price)} × ${line.qty} = ${money(line.price * line.qty - line.discount)}`}</Text>
            </View>
            <Pressable style={local.step} onPress={() => setCart(setCartQty(cart, line.productId, line.qty - 1))} accessibilityRole="button" accessibilityLabel={t('Remove {name}', { name: product(line.productId)?.name || '' })}><Text style={local.stepText}>−</Text></Pressable>
            <Text style={local.qty}>{line.qty}</Text>
            <Pressable style={local.step} onPress={() => add(line.productId)} accessibilityRole="button" accessibilityLabel={t('{name} added', { name: product(line.productId)?.name || '' })}><Text style={local.stepText}>+</Text></Pressable>
          </View>
        )) : <Text style={local.note}>{t('Scan or tap items to add them to the bill.')}</Text>}
        {cart.length && bill.total !== bill.taxable ? <Text style={local.note}>{`${t('Taxable value')} ${money(bill.taxable)} · ${t('GST (product rates)')} ${money(bill.total - bill.taxable)}`}</Text> : null}
        <Text style={local.total}>{`${t('Total')} ${money(bill.total)}`}</Text>
      </Card>
      {cart.length ? (
        <>
          <Select label={t('Customer')} value={customerId} onChange={setCustomerId} options={[{ value: walkInCustomerId, label: t('Walk-in customer') }, ...people.map(item => ({ value: item.id, label: `${item.name} · ${item.phone}` }))]} />
          <Chips label={t('Paid by')} options={counterMethods} value={method} onChange={setMethod} format={value => t(value === 'Credit' ? 'On credit (pay later)' : value)} />
          {method === 'Cash' ? (
            <View style={ui.row}>
              <View style={ui.flex}><Field label={t('Cash received (₹)')} value={given} onChangeText={setGiven} keyboardType="decimal-pad" /></View>
              <View style={ui.flex}><Text style={ui.label}>{t('Change to give')}</Text><Text style={local.change}>{money(changeDue(bill.total, Number(given) || 0))}</Text></View>
            </View>
          ) : null}
          <View style={local.switchRow}>
            <Text style={local.label}>{t('Apply GST at each product’s rate')}</Text>
            <Switch value={gst} disabled={!organization?.gstin} onValueChange={setGst} trackColor={{ true: colors.teal, false: colors.line }} accessibilityLabel={t('Apply GST at each product’s rate')} />
          </View>
          <Button label={t('Save bill')} onPress={saveBill} disabled={saving} />
          <Button label={t('Clear')} variant="secondary" onPress={() => { setCart([]); setGiven(''); }} />
        </>
      ) : null}
    </Screen>
  );
}

const local = StyleSheet.create({
  title: { fontSize: 15, fontWeight: '700', color: colors.ink },
  note: { fontSize: 12, color: colors.muted },
  label: { fontSize: 14, color: colors.ink, flex: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { width: '48%', minHeight: 64, padding: 10, borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: '#fff', gap: 4 },
  tileName: { fontSize: 13, fontWeight: '700', color: colors.ink },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.line },
  lineName: { fontSize: 14, fontWeight: '600', color: colors.ink },
  step: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: colors.teal, alignItems: 'center', justifyContent: 'center' },
  stepText: { fontSize: 20, color: colors.teal, fontWeight: '700' },
  qty: { minWidth: 28, textAlign: 'center', fontSize: 15, fontWeight: '700', color: colors.ink },
  total: { fontSize: 22, fontWeight: '800', color: colors.ink, textAlign: 'right', marginTop: 8 },
  change: { fontSize: 22, fontWeight: '700', color: colors.teal, marginTop: 10 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 10 }
});
