import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { Chips } from '@/components/Chips';
import { DateField } from '@/components/DateField';
import { useReadOnlyReason } from '@/components/PlanNotice';
import { Button, Card, CardTitle, colors, Empty, Field, Notice, Screen, Select, styles as ui } from '@/components/ui';
import { errorMessage, formatDate, money, newId, today } from '@/lib/format';
import { msg, t } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { deleteLabourRecord, projectList, projectProgress, saveWorkspaceRecords, sectionQuotation, stageStatuses, stageTemplate, stagesOf, walkInCustomerId } from '@/lib/shared';
import { supabase } from '@/lib/supabase';
import type { ProjectStage } from '@/lib/types';

const starts = [msg('Usual stages'), msg('Quotation sections'), msg('Empty')] as const;
type Draft = { id: string; name: string; start: string; end: string; status: string; amount: string; order: string; note: string };

// Projects (builders and contractors): each site's stages with planned dates, status and the stage
// payment. A stage named like a section of the site's quotation can be billed from it. Owner only.
export default function Projects() {
  const { data, profile, reload } = useSession();
  const readOnly = useReadOnlyReason();
  const [projectId, setProjectId] = useState('');
  const [site, setSite] = useState('');
  const [start, setStart] = useState<(typeof starts)[number]>('Usual stages');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const stages = data.stages || [];
  const day = today();

  if (profile?.role !== 'owner') return <Screen><Notice>{t('Only the business owner can see projects.')}</Notice></Screen>;

  const run = async (work: () => Promise<void>) => {
    if (readOnly) { Alert.alert(t('Can’t save'), readOnly); return; }
    setError('');
    setSaving(true);
    try { await work(); await reload(); }
    catch (saveError) { setError(errorMessage(saveError, t('Save failed. Try again.'))); }
    finally { setSaving(false); }
  };
  const save = (entries: ProjectStage[]) => saveWorkspaceRecords(supabase, profile, 'stages', entries);
  const name = (id: string) => data.customers.find(item => item.id === id)?.name || t('Customer');

  const createProject = () => {
    if (!site) { setError(t('Choose the site.')); return; }
    const boq = sectionQuotation(data.documents, site);
    if (start === 'Quotation sections' && !boq) { setError(t('This site has no quotation in sections yet. Choose the usual stages instead.')); return; }
    const names = start === 'Usual stages' ? stageTemplate : start === 'Quotation sections' && boq ? boq.sections : [];
    run(async () => {
      if (names.length) await save(names.map((stage, index) => ({ id: newId('ST'), customerId: site, name: stage, start: '', end: '', status: 'Not started', doneOn: '', amount: 0, order: index + 1, note: '' })));
      setProjectId(site);
      setSite('');
      if (!names.length) setDraft({ id: '', name: '', start: '', end: '', status: 'Not started', amount: '', order: '1', note: '' });
    });
  };

  const saveDraft = () => {
    if (!draft) return;
    if (!draft.name.trim()) { setError(t('Enter the stage name.')); return; }
    if (draft.start && draft.end && draft.end < draft.start) { setError(t('The planned end cannot be before the start.')); return; }
    const old = stages.find(item => item.id === draft.id);
    run(async () => {
      await save([{ id: draft.id || newId('ST'), customerId: projectId, name: draft.name.trim(), start: draft.start, end: draft.end, status: draft.status, doneOn: draft.status === 'Done' ? (old?.doneOn || today()) : '', amount: Math.max(0, Number(draft.amount.replace(',', '.')) || 0), order: Math.round(Number(draft.order) || 0), note: draft.note }]);
      setDraft(null);
    });
  };

  const setStatus = (stage: ProjectStage, status: string) => run(() => save([{ ...stage, status, doneOn: status === 'Done' ? (stage.doneOn || today()) : '' }]));
  const remove = (stage: ProjectStage) => Alert.alert(t('Delete this stage?'), stage.name, [
    { text: t('Cancel'), style: 'cancel' },
    { text: t('Delete'), style: 'destructive', onPress: () => run(async () => { await deleteLabourRecord(supabase, profile.organization_id || '', 'project_stages', stage.id); setDraft(null); }) }
  ]);

  // All projects.
  if (!projectId || !stages.some(stage => stage.customerId === projectId) && !draft) {
    const list = projectList(stages, data.customers, day);
    const free = data.customers.filter(item => item.id !== walkInCustomerId && !stages.some(stage => stage.customerId === item.id));
    return (
      <Screen>
        {error ? <Notice tone="error">{error}</Notice> : null}
        {list.map(item => (
          <Pressable key={item.customerId} onPress={() => setProjectId(item.customerId)} accessibilityRole="button">
            <Card>
              <Text style={local.name}>{item.name}</Text>
              <Bar percent={item.progress.percent} />
              <Text style={local.note}>{t('{done} of {total} stages done ({percent}%)', { done: item.progress.done, total: item.progress.total, percent: item.progress.percent })}</Text>
              {item.progress.current ? <Text style={local.note}>{t('Now: {stage}', { stage: item.progress.current.name })}</Text> : null}
              {item.progress.late.length ? <Text style={local.late}>{t('{count} stages late', { count: item.progress.late.length })}</Text> : null}
            </Card>
          </Pressable>
        ))}
        {!list.length ? <Empty text={t('No projects yet. Start one for a site with the usual stages, or with the sections of its quotation.')} /> : null}
        <Card>
          <CardTitle title={t('New project')} note={t('Choose the site and how to start its stages. You can change them later.')} />
          {free.length ? (
            <>
              <Select label={t('Site / client *')} value={site} placeholder={t('Choose customer')} options={free.map(item => ({ value: item.id, label: item.name }))} onChange={setSite} />
              <Chips label={t('Start with')} options={starts} value={start} onChange={setStart} />
              <Button label={t('Create project')} onPress={createProject} disabled={saving || Boolean(readOnly)} />
            </>
          ) : <Text style={local.note}>{t('Add the client as a customer first.')}</Text>}
        </Card>
      </Screen>
    );
  }

  // One project.
  const own = stagesOf(stages, projectId);
  const progress = projectProgress(own, day);
  const boq = sectionQuotation(data.documents, projectId);
  return (
    <Screen>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button label={t('All projects')} variant="link" onPress={() => { setProjectId(''); setDraft(null); }} />
      <Card>
        <Text style={local.title}>{name(projectId)}</Text>
        <Bar percent={progress.percent} />
        <Text style={local.note}>{t('{done} of {total} stages done ({percent}%)', { done: progress.done, total: progress.total, percent: progress.percent })}</Text>
        {progress.amount ? <Text style={local.note}>{t('Stage payments: {done} of {total}', { done: money(progress.amountDone), total: money(progress.amount) })}</Text> : null}
      </Card>
      {own.map(stage => {
        const late = stage.status !== 'Done' && stage.end && stage.end < day;
        return (
          <Card key={stage.id}>
            <View style={local.row}>
              <View style={ui.flex}>
                <Text style={local.name}>{stage.name}</Text>
                <Text style={local.note}>{[stage.start || stage.end ? `${stage.start ? formatDate(stage.start) : '—'} – ${stage.end ? formatDate(stage.end) : '—'}` : '', stage.amount ? money(stage.amount) : ''].filter(Boolean).join(' · ')}</Text>
                {late ? <Text style={local.late}>{t('Late')}</Text> : null}
              </View>
              <Button label={t('Edit')} variant="link" onPress={() => setDraft({ id: stage.id, name: stage.name, start: stage.start, end: stage.end, status: stage.status, amount: stage.amount ? String(stage.amount) : '', order: String(stage.order), note: stage.note })} />
            </View>
            <Chips label={t('Status of {stage}', { stage: stage.name })} options={stageStatuses} value={stage.status} onChange={status => setStatus(stage, status)} />
            {boq?.sections.includes(stage.name) ? <Button label={t('Bill this stage')} variant="secondary" onPress={() => router.push({ pathname: '/sales/new', params: { from: boq.quotation.id, section: stage.name } })} disabled={Boolean(readOnly)} /> : null}
            {draft?.id === stage.id ? <StageForm draft={draft} setDraft={setDraft} onSave={saveDraft} onDelete={() => remove(stage)} saving={saving} /> : null}
          </Card>
        );
      })}
      {draft && !draft.id ? <Card><StageForm draft={draft} setDraft={setDraft} onSave={saveDraft} saving={saving} /></Card> : (
        <Button label={t('Add stage')} variant="secondary" onPress={() => setDraft({ id: '', name: '', start: '', end: '', status: 'Not started', amount: '', order: String((own[own.length - 1]?.order || 0) + 1), note: '' })} />
      )}
      {boq ? <Text style={local.note}>{t('Stages named like the sections of {id} can be billed from it.', { id: boq.quotation.id })}</Text> : null}
    </Screen>
  );
}

function StageForm({ draft, setDraft, onSave, onDelete, saving }: { draft: Draft; setDraft: (draft: Draft | null) => void; onSave: () => void; onDelete?: () => void; saving: boolean }) {
  const set = (change: Partial<Draft>) => setDraft({ ...draft, ...change });
  return (
    <View style={{ gap: 10 }}>
      <CardTitle title={draft.id ? t('Edit stage') : t('Add stage')} />
      <Field label={t('Stage *')} value={draft.name} onChangeText={name => set({ name })} placeholder={stageTemplate.slice(0, 3).join(', ')} maxLength={80} />
      <DateField label={t('Planned start')} value={draft.start} onChange={start => set({ start })} optional />
      <DateField label={t('Planned end')} value={draft.end} onChange={end => set({ end })} optional />
      <Field label={t('Stage payment (₹)')} value={draft.amount} onChangeText={amount => set({ amount })} keyboardType="decimal-pad" />
      <Field label={t('Order')} value={draft.order} onChangeText={order => set({ order })} keyboardType="number-pad" />
      <Field label={t('Note')} value={draft.note} onChangeText={note => set({ note })} maxLength={200} />
      <Button label={t('Save stage')} onPress={onSave} disabled={saving} />
      {onDelete ? <Button label={t('Delete stage')} variant="danger" onPress={onDelete} /> : null}
      <Button label={t('Cancel')} variant="link" onPress={() => setDraft(null)} />
    </View>
  );
}

function Bar({ percent }: { percent: number }) {
  return (
    <View style={local.track} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: percent }}>
      <View style={[local.fill, { width: `${percent}%` }]} />
    </View>
  );
}

const local = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 18, fontWeight: '800', color: colors.ink },
  name: { fontSize: 15, fontWeight: '700', color: colors.ink },
  note: { fontSize: 12, color: colors.muted, lineHeight: 18 },
  late: { fontSize: 12, fontWeight: '700', color: colors.red },
  track: { height: 8, borderRadius: 99, backgroundColor: colors.line, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 99, backgroundColor: colors.teal }
});
