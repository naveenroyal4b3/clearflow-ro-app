import { useState } from 'react';
import { Alert, Linking, StyleSheet, Switch, Text, View } from 'react-native';
import { Chips } from '@/components/Chips';
import { DateField } from '@/components/DateField';
import { useReadOnlyReason } from '@/components/PlanNotice';
import { Button, Card, CardTitle, colors, Empty, Field, Notice, Screen, Select, styles as ui } from '@/components/ui';
import { errorMessage, formatDate, money, newId, today } from '@/lib/format';
import { msg, t } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { addDays, attendanceStatuses, deleteLabourRecord, paymentMethods, paySheet, paySheetText, saveWorkspaceRecords, walkInCustomerId, weekStart, workerBalance, workerPaymentKinds } from '@/lib/shared';
import { supabase } from '@/lib/supabase';
import type { Attendance, Worker } from '@/lib/types';

const tabs = [msg('Attendance'), msg('Pay sheet'), msg('Workers')] as const;
const blankWorker = { id: '', name: '', phone: '', skill: '', wage: '', active: true };

// Labour (builders, interior, exterior and painting contractors): who worked each day and at which
// site, the weekly pay sheet with advances, and the workers with their daily wage. Owner only.
export default function Labour() {
  const { data, organization, profile, reload } = useSession();
  const readOnly = useReadOnlyReason();
  const [tab, setTab] = useState<(typeof tabs)[number]>('Attendance');
  const [date, setDate] = useState(today());
  const [marks, setMarks] = useState<Record<string, { status?: string; site?: string }>>({});
  const [week, setWeek] = useState(today());
  const [form, setForm] = useState(blankWorker);
  const [payFor, setPayFor] = useState('');
  const [pay, setPay] = useState({ kind: 'Wages', amount: '', method: paymentMethods[0] });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const workers = data.workers || [];
  const attendance = data.attendance || [];
  const payments = data.workerPayments || [];
  const sites = data.customers.filter(item => item.id !== walkInCustomerId).map(item => ({ value: item.id, label: item.name }));

  if (profile?.role !== 'owner') return <Screen><Notice>{t('Only the business owner can see labour.')}</Notice></Screen>;

  const onDay = attendance.filter(item => item.date === date);
  const shown = workers.filter(worker => worker.active || onDay.some(item => item.workerId === worker.id));
  const lastSite = (workerId: string) => attendance.filter(item => item.workerId === workerId && item.customerId && item.date < date).sort((a, b) => b.date.localeCompare(a.date))[0]?.customerId || '';
  const markFor = (worker: Worker) => {
    const entry = onDay.find(item => item.workerId === worker.id);
    const mark = marks[`${date}|${worker.id}`] || {};
    return { entry, status: mark.status ?? entry?.status ?? '', site: mark.site ?? (entry ? entry.customerId : lastSite(worker.id)) };
  };
  const setMark = (workerId: string, change: { status?: string; site?: string }) => setMarks(current => ({ ...current, [`${date}|${workerId}`]: { ...current[`${date}|${workerId}`], ...change } }));

  const run = async (work: () => Promise<void>, done: string) => {
    if (readOnly) { Alert.alert(t('Can’t save'), readOnly); return; }
    setError('');
    setSaving(true);
    try { await work(); await reload(); Alert.alert(done); }
    catch (saveError) { setError(errorMessage(saveError, t('Save failed. Try again.'))); }
    finally { setSaving(false); }
  };

  const saveDay = () => {
    if (!profile) return;
    const save: Attendance[] = [];
    const remove: string[] = [];
    for (const worker of shown) {
      const { entry, status, site } = markFor(worker);
      if (!status) { if (entry) remove.push(entry.id); continue; }
      if (entry && entry.status === status && entry.customerId === site) continue;
      save.push({ id: entry?.id || newId('AT'), workerId: worker.id, date, status, wage: entry ? entry.wage : worker.dailyWage, customerId: site, note: entry?.note || '' });
    }
    if (!save.length && !remove.length) { setError(t('Nothing changed.')); return; }
    run(async () => {
      if (save.length) await saveWorkspaceRecords(supabase, profile, 'attendance', save);
      for (const id of remove) await deleteLabourRecord(supabase, profile.organization_id || '', 'attendance', id);
      setMarks({});
    }, t('Attendance saved for {date}', { date: formatDate(date) }));
  };

  const saveWorker = () => {
    if (!profile) return;
    if (!form.name.trim()) { setError(t('Enter the worker’s name.')); return; }
    run(async () => {
      await saveWorkspaceRecords(supabase, profile, 'workers', [{ id: form.id || newId('WK'), name: form.name.trim(), phone: form.phone.trim(), skill: form.skill.trim(), dailyWage: Math.max(0, Number(form.wage.replace(',', '.')) || 0), active: form.active }]);
      setForm(blankWorker);
    }, t('Worker saved'));
  };

  const savePayment = () => {
    if (!profile || !payFor) return;
    const amount = Math.round(Number(pay.amount.replace(',', '.')) * 100) / 100;
    if (!(amount > 0)) { setError(t('Enter an amount above zero.')); return; }
    run(async () => {
      await saveWorkspaceRecords(supabase, profile, 'workerPayments', [{ id: newId('WP'), workerId: payFor, date: today(), amount, kind: pay.kind, method: pay.method, note: '' }]);
      setPayFor('');
      setPay({ kind: 'Wages', amount: '', method: paymentMethods[0] });
    }, t('Payment saved'));
  };

  const from = weekStart(week);
  const to = addDays(from, 6);
  const rows = paySheet(workers, attendance, payments, from, to);
  const shareSheet = () => {
    const text = paySheetText(rows, {
      title: t('{business} pay sheet, {from} to {to}', { business: organization?.name || '', from: formatDate(from), to: formatDate(to) }),
      line: row => t('{name}: {days} days, earned {earned}, advances {advances}, paid {paid}, balance {balance}', { name: row.name, days: row.days, earned: money(row.earned), advances: money(row.advances), paid: money(row.paid), balance: money(row.balance) }),
      total: t('Total earned {earned}. Balance to pay {balance}.', { earned: money(rows.reduce((sum, row) => sum + row.earned, 0)), balance: money(rows.reduce((sum, row) => sum + Math.max(0, row.balance), 0)) })
    });
    Linking.openURL(`https://wa.me/?text=${encodeURIComponent(text)}`).catch(() => Alert.alert(t('WhatsApp is not installed')));
  };

  const payCard = (workerId: string) => payFor === workerId ? (
    <View style={{ gap: 8 }}>
      <CardTitle title={t('Pay {name}', { name: workers.find(item => item.id === workerId)?.name || '' })} />
      <Chips label={t('Type')} options={workerPaymentKinds} value={pay.kind} onChange={kind => setPay(current => ({ ...current, kind }))} />
      <Field label={t('Amount (₹) *')} value={pay.amount} onChangeText={amount => setPay(current => ({ ...current, amount }))} keyboardType="decimal-pad" />
      <Chips label={t('Paid by')} options={paymentMethods} value={pay.method} onChange={method => setPay(current => ({ ...current, method }))} />
      <Button label={t('Save payment')} onPress={savePayment} disabled={saving || Boolean(readOnly)} />
    </View>
  ) : null;
  const openPay = (workerId: string) => {
    const due = workerBalance(workerId, attendance, payments).due;
    setPay({ kind: 'Wages', amount: due > 0 ? String(due) : '', method: paymentMethods[0] });
    setPayFor(current => current === workerId ? '' : workerId);
  };

  return (
    <Screen>
      {readOnly ? <Notice tone="warning">{readOnly}</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Chips label={t('Labour')} options={tabs} value={tab} onChange={value => { setTab(value); setError(''); }} />

      {tab === 'Attendance' ? (
        shown.length ? (
          <>
            <DateField label={t('Date')} value={date} onChange={setDate} maximumDate={new Date()} />
            <Button label={t('Mark all present')} variant="secondary" onPress={() => shown.forEach(worker => { if (!markFor(worker).status) setMark(worker.id, { status: 'Present' }); })} />
            {shown.map(worker => {
              const mark = markFor(worker);
              return (
                <Card key={worker.id}>
                  <View style={local.row}>
                    <View style={ui.flex}>
                      <Text style={local.name}>{worker.name}</Text>
                      <Text style={local.note}>{[worker.skill, money(mark.entry ? mark.entry.wage : worker.dailyWage)].filter(Boolean).join(' · ')}</Text>
                    </View>
                  </View>
                  <Chips label={t('Attendance for {name}', { name: worker.name })} options={attendanceStatuses} value={mark.status} onChange={status => setMark(worker.id, { status: status === mark.status ? '' : status })} />
                  {sites.length ? <Select label={t('Site')} value={mark.site} placeholder={t('No site')} options={[{ value: '', label: t('No site') }, ...sites]} onChange={site => setMark(worker.id, { site })} /> : null}
                </Card>
              );
            })}
            <Button label={saving ? t('Saving…') : t('Save attendance')} onPress={saveDay} disabled={saving || Boolean(readOnly)} />
          </>
        ) : <Empty text={t('Add your masons, helpers and other workers with their daily wage to start.')} />
      ) : null}

      {tab === 'Pay sheet' ? (
        <>
          <DateField label={t('Week')} value={week} onChange={setWeek} />
          <Text style={local.note}>{t('{from} to {to}', { from: formatDate(from), to: formatDate(to) })}</Text>
          {rows.map(row => (
            <Card key={row.workerId}>
              <View style={local.row}>
                <View style={ui.flex}>
                  <Text style={local.name}>{row.name}</Text>
                  <Text style={local.note}>{t('{days} days · earned {earned} · advances {advances} · paid {paid}', { days: row.days, earned: money(row.earned), advances: money(row.advances), paid: money(row.paid) })}</Text>
                </View>
                <Text style={local.money}>{money(row.balance)}</Text>
              </View>
              <Button label={t('Pay')} variant="secondary" onPress={() => openPay(row.workerId)} disabled={Boolean(readOnly)} />
              {payCard(row.workerId)}
            </Card>
          ))}
          {rows.length ? <Button label={t('Share on WhatsApp')} variant="secondary" onPress={shareSheet} /> : <Empty text={t('No attendance in this week.')} />}
          <Text style={local.note}>{t('Balance is everything earned up to the end of the week minus everything paid. A minus balance is an advance still to be worked off.')}</Text>
        </>
      ) : null}

      {tab === 'Workers' ? (
        <>
          <Card>
            <CardTitle title={form.id ? t('Edit worker') : t('Add worker')} note={t('Daily wage is what one full day pays. A half day pays half.')} />
            <Field label={t('Name *')} value={form.name} onChangeText={name => setForm(current => ({ ...current, name }))} maxLength={120} />
            <Field label={t('Work')} value={form.skill} onChangeText={skill => setForm(current => ({ ...current, skill }))} placeholder={t('e.g. Mason, Helper')} maxLength={60} />
            <Field label={t('Phone')} value={form.phone} onChangeText={phone => setForm(current => ({ ...current, phone }))} keyboardType="phone-pad" maxLength={18} />
            <Field label={t('Daily wage (₹) *')} value={form.wage} onChangeText={wage => setForm(current => ({ ...current, wage }))} keyboardType="decimal-pad" />
            <View style={local.row}>
              <Text style={[local.note, ui.flex]}>{t('Working now (shows in attendance)')}</Text>
              <Switch value={form.active} onValueChange={active => setForm(current => ({ ...current, active }))} />
            </View>
            <Button label={t('Save worker')} onPress={saveWorker} disabled={saving || Boolean(readOnly)} />
            {form.id ? <Button label={t('Cancel')} variant="link" onPress={() => setForm(blankWorker)} /> : null}
          </Card>
          {workers.map(worker => {
            const balance = workerBalance(worker.id, attendance, payments).due;
            return (
              <Card key={worker.id}>
                <View style={local.row}>
                  <View style={ui.flex}>
                    <Text style={local.name}>{worker.name}{worker.active ? '' : ` · ${t('Inactive')}`}</Text>
                    <Text style={local.note}>{[worker.skill, t('{wage} a day', { wage: money(worker.dailyWage) }), worker.phone].filter(Boolean).join(' · ')}</Text>
                  </View>
                  <Text style={local.money}>{money(balance)}</Text>
                </View>
                <View style={local.row}>
                  <View style={ui.flex}><Button label={t('Pay')} variant="secondary" onPress={() => openPay(worker.id)} disabled={Boolean(readOnly)} /></View>
                  <View style={ui.flex}><Button label={t('Edit')} variant="secondary" onPress={() => setForm({ id: worker.id, name: worker.name, phone: worker.phone, skill: worker.skill, wage: String(worker.dailyWage), active: worker.active })} /></View>
                </View>
                {payCard(worker.id)}
              </Card>
            );
          })}
        </>
      ) : null}
    </Screen>
  );
}

const local = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { fontSize: 15, fontWeight: '700', color: colors.ink },
  note: { fontSize: 12, color: colors.muted, lineHeight: 18 },
  money: { fontSize: 15, fontWeight: '800', color: colors.ink, fontVariant: ['tabular-nums'] }
});
