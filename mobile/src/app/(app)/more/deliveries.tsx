import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Chips } from '@/components/Chips';
import { DateField } from '@/components/DateField';
import { useReadOnlyReason } from '@/components/PlanNotice';
import { Button, Card, CardTitle, colors, Empty, Field, Notice, Screen, Select, styles as ui } from '@/components/ui';
import { isService } from '@/lib/catalog';
import { errorMessage, formatDate, money, newId, today } from '@/lib/format';
import { msg, t } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { billDeliveries, deleteDelivery, depositHeld, jarsHeld, monthlyBills, paymentMethods, regularCustomers, saveWorkspaceRecords } from '@/lib/shared';
import { supabase } from '@/lib/supabase';
import type { Delivery } from '@/lib/types';

const tabs = [msg('Day'), msg('Monthly bills'), msg('Jars & deposits')] as const;
type Entry = { qty: string; empties: string };

// Water can deliveries (packaged drinking water businesses): enter the day's cans and empties per
// customer, bill each customer once a month, and keep track of jars and deposits. Owner only.
export default function Deliveries() {
  const { data, organization, profile, reload } = useSession();
  const readOnly = useReadOnlyReason();
  const [tab, setTab] = useState<(typeof tabs)[number]>('Day');
  const [date, setDate] = useState(today());
  const goods = data.products.filter(item => !isService(item));
  const [productId, setProductId] = useState(() => (goods.find(item => /20\s*l/i.test(item.name)) || goods[0])?.id || '');
  const [extra, setExtra] = useState<string[]>([]);
  const [entries, setEntries] = useState<Record<string, Entry>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const months = Array.from({ length: 6 }, (_, index) => { const value = new Date(); value.setDate(1); value.setMonth(value.getMonth() - index); return today(value).slice(0, 7); });
  const [month, setMonth] = useState(months[0]);
  const [depositFor, setDepositFor] = useState('');
  const [deposit, setDeposit] = useState({ kind: 'Taken', jars: '1', amount: '', method: paymentMethods[0] });
  const deliveries = data.deliveries || [];
  const deposits = data.deposits || [];
  const name = (id: string) => data.customers.find(item => item.id === id)?.name || t('Customer');
  const gst = Boolean(organization?.gstin);

  if (profile?.role !== 'owner') return <Screen><Notice>{t('Only the business owner can see deliveries.')}</Notice></Screen>;
  if (!goods.length) return <Screen><Empty text={t('Add your 20 L can as a product first, from the ready-made list.')} /></Screen>;

  // The day's rows: regular customers, those delivered to that day, and any added now.
  const onDay = deliveries.filter(item => item.date === date && item.productId === productId);
  const ids = [...new Set([...regularCustomers(deliveries, data.customers, date).map(item => item.id), ...onDay.map(item => item.customerId), ...extra])].sort((a, b) => name(a).localeCompare(name(b)));
  const entryFor = (id: string): Entry => entries[`${date}|${productId}|${id}`] || { qty: String(onDay.find(item => item.customerId === id)?.qty ?? ''), empties: String(onDay.find(item => item.customerId === id)?.empties ?? '') };
  const setEntry = (id: string, change: Partial<Entry>) => setEntries(current => ({ ...current, [`${date}|${productId}|${id}`]: { ...entryFor(id), ...change } }));

  const saveDay = async () => {
    if (!profile) return;
    setError('');
    const save: Delivery[] = [];
    const remove: string[] = [];
    for (const id of ids) {
      const existing = onDay.find(item => item.customerId === id);
      if (existing?.documentId) continue;
      const entry = entryFor(id);
      const qty = Math.max(0, Number(entry.qty) || 0);
      const empties = Math.max(0, Math.round(Number(entry.empties) || 0));
      if (!qty && !empties) { if (existing) remove.push(existing.id); continue; }
      save.push({ id: existing?.id || newId('DL'), customerId: id, productId, date, qty, empties, note: existing?.note || '', documentId: '' });
    }
    if (!save.length && !remove.length) { setError(t('Enter the cans delivered or empties returned.')); return; }
    setSaving(true);
    try {
      if (save.length) await saveWorkspaceRecords(supabase, profile, 'deliveries', save);
      for (const id of remove) await deleteDelivery(supabase, profile.organization_id || '', id);
      await reload();
      setEntries({});
      setExtra([]);
      Alert.alert(t('Deliveries saved for {date}', { date: formatDate(date) }));
    } catch (saveError) {
      setError(errorMessage(saveError, t('Save failed. Try again.')));
    } finally {
      setSaving(false);
    }
  };

  const bill = (customerId: string) => {
    const entry = monthlyBills(deliveries, data.products, month, gst).find(item => item.customerId === customerId);
    if (!entry || !profile) return;
    Alert.alert(t('Make bill'), t('Make an invoice for {name}: {cans} cans, {amount}?', { name: name(customerId), cans: entry.cans, amount: money(entry.total) }), [
      { text: t('Cancel'), style: 'cancel' },
      { text: t('Make bill'), onPress: async () => {
        try {
          const due = new Date(); due.setDate(due.getDate() + 7);
          const id = await billDeliveries(supabase, profile.organization_id || '', { customerId, date: today(), due: today(due), gst, lines: entry.lines, deliveryIds: entry.deliveryIds });
          await reload();
          Alert.alert(t('Invoice {id} made', { id }));
        } catch (billError) {
          Alert.alert(t('Could not make the bill. Check that the cans are in stock, then try again.'), errorMessage(billError, ''));
        }
      } }
    ]);
  };

  const saveDeposit = async () => {
    if (!profile || !depositFor) return;
    const sign = deposit.kind === 'Refunded' ? -1 : 1;
    const amount = Number(deposit.amount);
    if (!(amount > 0)) { setError(t('Enter an amount above zero.')); return; }
    try {
      await saveWorkspaceRecords(supabase, profile, 'deposits', [{ id: newId('JD'), customerId: depositFor, date: today(), jars: sign * Math.round(Number(deposit.jars) || 0), amount: sign * amount, method: deposit.method, note: '' }]);
      await reload();
      setDepositFor('');
      setDeposit({ kind: 'Taken', jars: '1', amount: '', method: paymentMethods[0] });
    } catch (saveError) {
      setError(errorMessage(saveError, t('Save failed. Try again.')));
    }
  };

  const bills = monthlyBills(deliveries, data.products, month, gst);
  const holders = [...new Set([...deliveries.map(item => item.customerId), ...deposits.map(item => item.customerId)])].sort((a, b) => jarsHeld(deliveries, b) - jarsHeld(deliveries, a));

  return (
    <Screen>
      {readOnly ? <Notice tone="warning">{readOnly}</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Chips label={t('Deliveries')} options={tabs} value={tab} onChange={setTab} />

      {tab === 'Day' ? (
        <>
          <DateField label={t('Date')} value={date} onChange={value => { setDate(value); setExtra([]); }} maximumDate={new Date()} />
          <Select label={t('Product')} value={productId} options={goods.map(item => ({ value: item.id, label: item.name }))} onChange={setProductId} />
          {ids.length ? ids.map(id => {
            const billed = onDay.find(item => item.customerId === id)?.documentId;
            return (
              <View key={id} style={local.row}>
                <View style={ui.flex}>
                  <Text style={local.name}>{name(id)}</Text>
                  <Text style={local.note}>{billed ? t('Billed on {id}', { id: billed }) : t('{count} jars held', { count: jarsHeld(deliveries, id) })}</Text>
                </View>
                <TextInput style={local.input} value={entryFor(id).qty} onChangeText={qty => setEntry(id, { qty })} keyboardType="number-pad" placeholder={t('Cans')} placeholderTextColor={colors.muted} editable={!billed} accessibilityLabel={t('Cans delivered to {name}', { name: name(id) })} />
                <TextInput style={local.input} value={entryFor(id).empties} onChangeText={empties => setEntry(id, { empties })} keyboardType="number-pad" placeholder={t('Empties')} placeholderTextColor={colors.muted} editable={!billed} accessibilityLabel={t('Empties returned by {name}', { name: name(id) })} />
              </View>
            );
          }) : <Text style={local.note}>{t('No regular customers yet. Add a customer above to start.')}</Text>}
          <Select label={t('+ Add customer')} value="" placeholder={t('+ Add customer')} options={data.customers.filter(item => !ids.includes(item.id)).map(item => ({ value: item.id, label: item.name }))} onChange={id => setExtra(current => [...current, id])} />
          <Button label={t('Save deliveries')} onPress={saveDay} disabled={saving || Boolean(readOnly)} />
        </>
      ) : null}

      {tab === 'Monthly bills' ? (
        <>
          <Chips label={t('Month')} options={months} value={month} onChange={setMonth} format={value => new Intl.DateTimeFormat('en-IN', { month: 'short', year: 'numeric' }).format(new Date(`${value}-01T00:00:00`))} />
          {bills.map(entry => (
            <Card key={entry.customerId}>
              <View style={local.row}>
                <View style={ui.flex}>
                  <Text style={local.name}>{name(entry.customerId)}</Text>
                  <Text style={local.note}>{t('{cans} cans on {days} days', { cans: entry.cans, days: entry.days })}</Text>
                </View>
                <Text style={local.money}>{money(entry.total)}</Text>
              </View>
              <Button label={t('Make bill')} variant="secondary" onPress={() => bill(entry.customerId)} disabled={Boolean(readOnly)} />
            </Card>
          ))}
          {!bills.length ? <Empty text={t('Nothing to bill for this month.')} /> : null}
        </>
      ) : null}

      {tab === 'Jars & deposits' ? (
        <>
          {holders.map(id => {
            const held = depositHeld(deposits, id);
            return (
              <Card key={id}>
                <View style={local.row}>
                  <View style={ui.flex}>
                    <Text style={local.name}>{name(id)}</Text>
                    <Text style={local.note}>{t('{amount} held for {count} jars', { amount: money(held.amount), count: held.jars })}</Text>
                  </View>
                  <Text style={local.money}>{t('{count} jars held', { count: jarsHeld(deliveries, id) })}</Text>
                  <Pressable accessibilityRole="button" accessibilityLabel={t('Jar deposit')} hitSlop={10} onPress={() => setDepositFor(current => current === id ? '' : id)}>
                    <Ionicons name="wallet-outline" size={22} color={colors.teal} />
                  </Pressable>
                </View>
                {depositFor === id ? (
                  <View style={{ gap: 8 }}>
                    <CardTitle title={t('Jar deposit')} />
                    <Chips label={t('Deposit')} options={['Taken', 'Refunded']} value={deposit.kind} onChange={kind => setDeposit(current => ({ ...current, kind }))} />
                    <View style={local.row}>
                      <View style={ui.flex}><Field label={t('Jars')} value={deposit.jars} onChangeText={jars => setDeposit(current => ({ ...current, jars }))} keyboardType="number-pad" /></View>
                      <View style={ui.flex}><Field label={t('Amount (₹) *')} value={deposit.amount} onChangeText={amount => setDeposit(current => ({ ...current, amount }))} keyboardType="decimal-pad" /></View>
                    </View>
                    <Chips label={t('Paid by')} options={paymentMethods} value={deposit.method} onChange={method => setDeposit(current => ({ ...current, method }))} />
                    <Button label={t('Save deposit')} onPress={saveDeposit} disabled={Boolean(readOnly)} />
                  </View>
                ) : null}
              </Card>
            );
          })}
          {!holders.length ? <Empty text={t('No deliveries yet.')} /> : null}
        </>
      ) : null}
    </Screen>
  );
}

const local = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 },
  name: { fontSize: 15, fontWeight: '700', color: colors.ink },
  note: { fontSize: 12, color: colors.muted },
  money: { fontSize: 15, fontWeight: '800', color: colors.ink, fontVariant: ['tabular-nums'] },
  input: { width: 70, borderWidth: 1, borderColor: colors.line, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 8, fontSize: 15, color: colors.ink, backgroundColor: colors.paper, textAlign: 'center' }
});
