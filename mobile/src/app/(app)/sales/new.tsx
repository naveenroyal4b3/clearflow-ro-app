import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { Chips } from '@/components/Chips';
import { DateField } from '@/components/DateField';
import { useReadOnlyReason } from '@/components/PlanNotice';
import { Button, Card, CardTitle, colors, Field, Notice, Screen, Select, styles as ui } from '@/components/ui';
import { errorMessage, money, today } from '@/lib/format';
import { msg, t } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { boqSections, createSalesDocument, ensureWalkInCustomer, labourTrades, taxBreakup, walkInCustomerId } from '@/lib/shared';
import { supabase } from '@/lib/supabase';
import type { SalesDocument } from '@/lib/types';

type Line = { productId: string; qty: string; price: string; discount: string; section: string };
const types = [msg('Quotation'), msg('Invoice')] as const;

function plusDays(date: string, days: number) {
  const value = new Date(`${date}T00:00:00`);
  value.setDate(value.getDate() + days);
  return today(value);
}

export default function NewDocument() {
  const { data, organization, profile, reload } = useSession();
  const readOnly = useReadOnlyReason();
  const product = (id: string) => data.products.find(item => item.id === id);
  const newLine = (): Line => ({ productId: '', qty: '1', price: '', discount: '0', section: '' });
  // from=<quotation id>: an invoice with the quotation's customer, items, prices and GST choice.
  const { from, section } = useLocalSearchParams<{ from?: string; section?: string }>();
  const quotation = data.documents.find(item => item.id === from);
  const quoted = (quotation?.items || []).filter(item => product(item.productId))
    .map(item => ({ productId: item.productId, qty: String(item.qty), price: String(item.price), discount: String(item.discount || 0), section: item.section || '' }));
  // A bill of quantities (contractors): lines grouped into sections. From a quotation in sections,
  // an invoice can bill some sections now (one stage) and the rest later.
  const quotedSections = [...new Set(quoted.map(line => line.section).filter(Boolean))];
  const [boq, setBoq] = useState(quotedSections.length > 0);
  const [billing, setBilling] = useState<string[]>(section && quotedSections.includes(section) ? [section] : quotedSections);
  const offerBoq = quotedSections.length > 0 || (organization?.business_types || []).some(type => labourTrades.includes(type));
  const quotedFor = (sections: string[]) => quoted.filter(line => !line.section || sections.includes(line.section));
  const [type, setType] = useState<SalesDocument['type']>(quotation ? 'Invoice' : 'Quotation');
  const [customerId, setCustomerId] = useState(quotation?.customerId || '');
  const [date, setDate] = useState(today());
  const [due, setDue] = useState(plusDays(today(), 14));
  // Only a GST-registered business may charge GST.
  const [gst, setGst] = useState(Boolean(organization?.gstin) && (quotation ? quotation.gst : true));
  const [lines, setLines] = useState<Line[]>(() => { const chosen = quotedFor(billing); return chosen.length ? chosen : quoted.length ? quoted : [newLine()]; });
  const toggleBilling = (section: string) => {
    const next = billing.includes(section) ? billing.filter(item => item !== section) : [...billing, section];
    setBilling(next);
    const chosen = quotedFor(next);
    setLines(chosen.length ? chosen : [newLine()]);
  };
  const [error, setError] = useState('');

  const update = (index: number, change: Partial<Line>) => setLines(current => current.map((line, i) => i === index ? { ...line, ...change } : line));
  const parsed = lines.map(line => ({ productId: line.productId, qty: Number(line.qty), price: Number(line.price), discount: Number(line.discount) || 0, gst: product(line.productId)?.gst ?? 0, section: boq ? line.section.trim() : '' }));
  // An item with no product yet is not an error to show; saving just waits for it.
  const unpicked = parsed.some(line => !line.productId);
  const lineError = parsed.some(line => line.productId && (!(line.qty > 0) || !(line.price >= 0)))
    ? t('Check item quantities and prices.')
      : parsed.some(line => line.discount < 0 || line.discount > line.qty * line.price) ? t('A discount cannot be more than the line amount.') : '';
  const bill = taxBreakup(parsed, { gstEnabled: gst });

  // Without a GSTIN the switch stays off and explains how to add one.
  const applyGst = (value: boolean) => {
    if (!value || organization?.gstin) { setGst(value); return; }
    Alert.alert(t('Add your GSTIN first'), t('Only a GST-registered business can charge GST. Add your GSTIN in Business details, then come back to this invoice.'), [
      { text: t('Cancel'), style: 'cancel' },
      { text: t('Add GSTIN'), onPress: () => router.push('/more/business') }
    ]);
  };

  const save = async () => {
    setError('');
    try {
      if (customerId === walkInCustomerId && profile) await ensureWalkInCustomer(supabase, profile, data.customers);
      const id = await createSalesDocument(supabase, { type, customerId, date, due, gst, items: parsed });
      await reload();
      router.replace({ pathname: '/sales/[id]', params: { id } });
    } catch (saveError) {
      setError(errorMessage(saveError, t('Save failed. Try again.')));
    }
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: type === 'Quotation' ? t('New quotation') : t('New invoice') }} />
      {readOnly ? <Notice tone="warning">{readOnly}</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Chips label={t('Document type')} options={types} value={type} onChange={setType} />
      <Select label={t('Customer *')} value={customerId} options={[...(data.customers.some(item => item.id === walkInCustomerId) ? [] : [{ value: walkInCustomerId, label: t('Walk-in customer') }]), ...data.customers.map(item => ({ value: item.id, label: item.id === walkInCustomerId ? t('Walk-in customer') : `${item.name} · ${item.phone}` }))]} onChange={setCustomerId} placeholder={t('Choose customer')} />
      <DateField label={t('Document date')} value={date} onChange={setDate} />
      <DateField label={type === 'Quotation' ? t('Valid until') : t('Due date')} value={due} onChange={setDue} optional />

      {offerBoq ? (
        <Card>
          <View style={local.row}>
            <View style={ui.flex}><CardTitle title={t('Group items into sections (BOQ)')} note={t('Each section gets its own subtotal on the PDF.')} /></View>
            <Switch value={boq} onValueChange={setBoq} trackColor={{ true: colors.teal, false: colors.line }} accessibilityLabel={t('Group items into sections (BOQ)')} />
          </View>
          {quotedSections.length && type === 'Invoice' ? (
            <View style={{ gap: 6 }}>
              <Text style={ui.label}>{t('Sections to bill now')}</Text>
              {quotedSections.map(section => (
                <View key={section} style={local.row}>
                  <Text style={[ui.hint, ui.flex]}>{section}</Text>
                  <Switch value={billing.includes(section)} onValueChange={() => toggleBilling(section)} trackColor={{ true: colors.teal, false: colors.line }} accessibilityLabel={section} />
                </View>
              ))}
            </View>
          ) : null}
        </Card>
      ) : null}

      {lines.map((line, index) => (
        <Card key={index}>
          <View style={local.row}>
            <Text style={[ui.label, ui.flex]}>{t('Item {number}', { number: index + 1 })}</Text>
            {lines.length > 1 ? (
              <Pressable accessibilityRole="button" accessibilityLabel={t('Remove item {number}', { number: index + 1 })} hitSlop={10} onPress={() => setLines(current => current.filter((_, i) => i !== index))}>
                <Ionicons name="trash-outline" size={20} color={colors.red} />
              </Pressable>
            ) : null}
          </View>
          {boq ? <Field label={t('Section')} value={line.section} onChangeText={section => update(index, { section })} placeholder={`${t('e.g. Foundation')} · ${boqSections.slice(1, 4).join(', ')}`} maxLength={80} /> : null}
          <Select label={t('Product')} value={line.productId} options={data.products.map(item => ({ value: item.id, label: `${item.name} · ${money(item.customer ?? 0)}` }))} onChange={productId => update(index, { productId, price: String(product(productId)?.customer ?? 0) })} placeholder={t('Choose product')} />
          <View style={local.row}>
            <View style={ui.flex}><Field label={t('Qty')} value={line.qty} onChangeText={qty => update(index, { qty })} keyboardType="decimal-pad" /></View>
            <View style={ui.flex}><Field label={t('Unit price ₹')} value={line.price} onChangeText={price => update(index, { price })} keyboardType="decimal-pad" /></View>
            <View style={ui.flex}><Field label={t('Discount ₹')} value={line.discount} onChangeText={discount => update(index, { discount })} keyboardType="decimal-pad" /></View>
          </View>
        </Card>
      ))}
      <Button label={t('Add another item')} variant="secondary" onPress={() => setLines(current => [...current, { ...newLine(), section: current[current.length - 1]?.section || '' }])} />

      <Card>
        <View style={local.row}>
          <View style={ui.flex}>
            <CardTitle title={t('Apply GST')} note={organization?.gstin ? t('At each product’s rate.') : t('Add your GSTIN in More → Business details to charge GST.')} />
          </View>
          <Switch value={gst} onValueChange={applyGst} trackColor={{ true: colors.teal, false: colors.line }} accessibilityLabel={t('Apply GST')} />
        </View>
        {bill.discount ? <Total label={t('Discount')} value={`−${money(bill.discount)}`} /> : null}
        <Total label={t('Taxable value')} value={money(bill.taxable)} />
        <Total label={gst ? t('GST (product rates)') : t('GST (not applied)')} value={money(bill.total - bill.taxable)} />
        <Total label={t('Total')} value={money(bill.total)} strong />
      </Card>
      {lineError ? <Notice tone="warning">{lineError}</Notice> : null}
      <Button label={type === 'Quotation' ? t('Save quotation') : t('Save invoice')} onPress={save} disabled={Boolean(readOnly) || Boolean(lineError) || unpicked || !customerId || !date} />
    </Screen>
  );
}

function Total({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={local.row}>
      <Text style={[strong ? local.strong : ui.hint, ui.flex]}>{label}</Text>
      <Text style={[local.money, strong && local.strong]}>{value}</Text>
    </View>
  );
}

const local = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  money: { fontSize: 15, fontWeight: '700', color: colors.ink, fontVariant: ['tabular-nums'] },
  strong: { fontSize: 17, fontWeight: '800', color: colors.ink }
});
