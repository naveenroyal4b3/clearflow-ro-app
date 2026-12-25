import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { Chips } from './Chips';
import { Button, Card, CardTitle, colors, Field, Notice, styles as ui } from './ui';
import { errorMessage, formatDate, money, newId, today } from '@/lib/format';
import { t } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { amountDue, amountPaid, deletePayment, documentTotal, paymentMethods, recordPayment } from '@/lib/shared';
import { supabase } from '@/lib/supabase';
import type { SalesDocument } from '@/lib/types';

// An invoice's payments for the owner: an advance, part payments or the rest. A payment that covers
// what is due marks the invoice Paid.
export function PaymentsCard({ doc, readOnly }: { doc: SalesDocument; readOnly: string }) {
  const { reload } = useSession();
  const due = amountDue(doc);
  const [amount, setAmount] = useState(String(due || ''));
  const [method, setMethod] = useState(paymentMethods[0]);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const value = Math.round(Number(amount) * 100) / 100;
  const valid = value > 0 && value <= due + 0.5;

  const save = async () => {
    setError('');
    setSaving(true);
    try {
      const settles = value >= due - 0.5;
      await recordPayment(supabase, { id: newId('PAY'), documentId: doc.id, amount: value, date: today(), method, note: note.trim(), settles });
      await reload();
      setNote('');
    } catch (saveError) {
      setError(errorMessage(saveError, t('Save failed. Try again.')));
    } finally {
      setSaving(false);
    }
  };

  const remove = (id: string) => Alert.alert(t('Delete this payment?'), t('Use it only for a payment recorded by mistake.'), [
    { text: t('Cancel'), style: 'cancel' },
    { text: t('Delete'), style: 'destructive', onPress: async () => {
      try { await deletePayment(supabase, id); await reload(); }
      catch (deleteError) { Alert.alert(t('Not deleted'), errorMessage(deleteError, t('Try again.'))); }
    } }
  ]);

  return (
    <Card>
      <CardTitle title={t('Payments')} note={t('{paid} paid · {due} due', { paid: money(amountPaid(doc)), due: money(due) })} />
      {(doc.payments || []).map(payment => (
        <View key={payment.id} style={local.row}>
          <Text style={[ui.hint, ui.flex]}>{`${formatDate(payment.date)} · ${t(payment.method)}${payment.note ? ` · ${payment.note}` : ''}`}</Text>
          <Text style={local.money}>{money(payment.amount)}</Text>
          {readOnly ? null : (
            <Pressable accessibilityRole="button" accessibilityLabel={t('Delete payment')} hitSlop={10} onPress={() => remove(payment.id)}>
              <Ionicons name="trash-outline" size={18} color={colors.red} />
            </Pressable>
          )}
        </View>
      ))}
      {due > 0 && !readOnly ? (
        <View style={{ gap: 8 }}>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <Field label={t('Amount received (₹) *')} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
          <Text style={ui.label}>{t('Paid by')}</Text>
          <Chips label={t('Paid by')} options={paymentMethods} value={method} onChange={setMethod} format={option => t(option)} />
          <Field label={t('Note')} value={note} onChangeText={setNote} maxLength={200} placeholder={t('e.g. advance, UPI ref')} />
          <Button label={value >= due - 0.5 ? t('Save payment (fully paid)') : t('Save part payment')} onPress={save} disabled={saving || !valid} />
          {value > due + 0.5 ? <Text style={ui.hint}>{t('That is more than the {due} still due.', { due: money(due) })}</Text> : null}
        </View>
      ) : due === 0 && documentTotal(doc) > 0 ? <Text style={ui.hint}>{t('This invoice is fully paid.')}</Text> : null}
    </Card>
  );
}

const local = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  money: { fontSize: 15, fontWeight: '700', color: colors.ink, fontVariant: ['tabular-nums'] }
});
