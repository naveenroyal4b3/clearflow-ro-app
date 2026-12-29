import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { DateField } from '@/components/DateField';
import { useReadOnlyReason } from '@/components/PlanNotice';
import { Button, Card, CardTitle, Empty, Field, Notice, Screen, styles as ui } from '@/components/ui';
import { errorMessage, money, today } from '@/lib/format';
import { t } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { amountDue, createCreditNote, loadWorkspace, returnable, setSalesDocumentStatus } from '@/lib/shared';
import { supabase } from '@/lib/supabase';

// Goods a customer sends back against an invoice: how many of each item came back. A credit note is
// made at the invoice's prices, the goods go back in stock and the invoice balance comes down.
export default function ReturnItems() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, profile, setData } = useSession();
  const readOnly = useReadOnlyReason();
  const invoice = data.documents.find(item => item.id === id && item.type === 'Invoice');
  const items = invoice ? returnable(invoice, data.documents) : [];
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [date, setDate] = useState(today());
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  if (!invoice || !profile || invoice.status === 'Cancelled') return <Screen><Empty text={t('This document is no longer available.')} /></Screen>;
  if (!items.length) return <Screen><Empty text={t('Everything on {id} has already been returned.', { id: invoice.id })} /></Screen>;

  const save = async () => {
    if (readOnly) { Alert.alert(t('Can’t create documents'), readOnly); return; }
    const chosen = items.map(item => ({ ...item, qty: Math.round(Number((quantities[item.productId] || '0').replace(',', '.')) * 1000) / 1000 }));
    if (chosen.some(item => !Number.isFinite(item.qty) || item.qty < 0)) { Alert.alert(t('Check the quantities'), t('Enter numbers only.')); return; }
    const returned = chosen.filter(item => item.qty > 0);
    if (!returned.length) { Alert.alert(t('Nothing to return'), t('Enter how many came back for at least one item.')); return; }
    const over = returned.find(item => item.qty > (items.find(left => left.productId === item.productId)?.qty || 0));
    if (over) { Alert.alert(t('Check the quantities'), t('Only {qty} of {name} can still be returned.', { qty: items.find(left => left.productId === over.productId)?.qty || 0, name: over.name })); return; }
    if (date < invoice.date) { Alert.alert(t('Check the date'), t('A credit note cannot be dated before its invoice.')); return; }
    setSaving(true);
    try {
      const note = await createCreditNote(supabase, { invoiceId: invoice.id, date, reason: reason.trim(), items: returned.map(item => ({ productId: item.productId, qty: item.qty })) });
      const fresh = await loadWorkspace(supabase, profile);
      // Returns that clear what was left to pay settle the invoice.
      const updated = fresh.documents.find(item => item.id === invoice.id);
      if (updated?.status === 'Pending' && amountDue(updated) <= 0.5) { await setSalesDocumentStatus(supabase, invoice.id, 'Paid'); updated.status = 'Paid'; }
      setData(() => fresh);
      router.replace({ pathname: '/sales/[id]', params: { id: note } });
    } catch (error) {
      setSaving(false);
      Alert.alert(t('Credit note not made'), errorMessage(error, t('Try again.')));
    }
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: t('Return items on {id}', { id: invoice.id }) }} />
      <Notice>{t('Enter how many of each item came back. A credit note is made at the invoice’s prices, the items go back into stock and the invoice balance comes down.')}</Notice>
      <Card>
        <CardTitle title={t('Items returned')} />
        {items.map(item => (
          <View key={item.productId} style={{ gap: 2 }}>
            <Field label={item.name} hint={t('up to {qty} {unit} · {price} each', { qty: item.qty, unit: t(item.unit), price: money(item.price) })} value={quantities[item.productId] || ''} onChangeText={qty => setQuantities(current => ({ ...current, [item.productId]: qty }))} keyboardType="decimal-pad" placeholder="0" />
          </View>
        ))}
      </Card>
      <DateField label={t('Date')} value={date} onChange={setDate} />
      <Field label={t('Reason')} value={reason} onChangeText={setReason} placeholder={t('e.g. unsold cases, damaged, wrong item')} maxLength={200} />
      <Text style={ui.hint}>{t('The credit note goes in your GSTR-1 files and lowers the GST for the month.')}</Text>
      <Button label={saving ? t('Saving…') : t('Make credit note')} onPress={save} disabled={saving} />
    </Screen>
  );
}
