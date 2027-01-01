// Project stages for builders and contractors: each site (a customer) has stages with planned
// dates, a status and the amount paid at that stage. Used by the website and the app.

/** Stored statuses; show them with t(status). */
export const stageStatuses = ['Not started', 'Running', 'Done'];

/** The usual stages of a building job, in order. The same names as the BOQ sections. */
export const stageTemplate = ['Foundation', 'Structure', 'Brickwork', 'Plastering', 'Flooring', 'Electrical', 'Plumbing', 'Painting', 'Woodwork', 'Finishing'];

const round2 = value => Math.round(value * 100) / 100;

/** A site's stages in their order. */
export function stagesOf(stages, customerId) {
  return stages.filter(stage => stage.customerId === customerId).sort((a, b) => (a.order - b.order) || (a.start || '').localeCompare(b.start || ''));
}

/**
 * Where a site stands: stages done out of all, as a percentage; the stage running now (or the next
 * to start); stages past their planned end and not done; and the stage amounts done and in all.
 * @param {{ name: string, start?: string, end?: string, status: string, amount?: number }[]} stages
 * @param {string} today 'YYYY-MM-DD'
 */
export function projectProgress(stages, today) {
  const done = stages.filter(stage => stage.status === 'Done');
  const current = stages.find(stage => stage.status === 'Running') || stages.find(stage => stage.status !== 'Done');
  return {
    total: stages.length,
    done: done.length,
    percent: stages.length ? Math.round(done.length / stages.length * 100) : 0,
    current: current || null,
    late: stages.filter(stage => stage.status !== 'Done' && stage.end && stage.end < today),
    amount: round2(stages.reduce((sum, stage) => sum + (Number(stage.amount) || 0), 0)),
    amountDone: round2(done.reduce((sum, stage) => sum + (Number(stage.amount) || 0), 0))
  };
}

/**
 * Every site with stages, with its progress; sites with work left first, those with late stages
 * at the top.
 * @param {{ customerId: string }[]} stages
 * @param {{ id: string, name: string }[]} customers
 */
export function projectList(stages, customers, today) {
  const ids = [...new Set(stages.map(stage => stage.customerId))];
  return ids.map(id => {
    const own = stagesOf(stages, id);
    return { customerId: id, name: customers.find(item => item.id === id)?.name || '', stages: own, progress: projectProgress(own, today) };
  }).sort((a, b) => Number(a.progress.percent === 100) - Number(b.progress.percent === 100) || b.progress.late.length - a.progress.late.length || a.name.localeCompare(b.name));
}

/**
 * Where a stage's bar sits on the site's timeline, as percentages of its width. Stages without
 * both dates get no bar.
 * @param {{ start?: string, end?: string }} stage
 * @param {{ start?: string, end?: string }[]} stages All the site's stages, which set the span.
 */
export function stageBar(stage, stages) {
  const starts = stages.map(item => item.start).filter(Boolean).sort();
  const ends = stages.map(item => item.end).filter(Boolean).sort();
  if (!stage.start || !stage.end || !starts.length || !ends.length) return null;
  const day = value => Date.parse(`${value}T00:00:00Z`) / 86400000;
  const from = day(starts[0]);
  const span = Math.max(1, day(ends[ends.length - 1]) + 1 - from);
  const left = (day(stage.start) - from) / span * 100;
  const width = (day(stage.end) + 1 - day(stage.start)) / span * 100;
  return { left: round2(Math.max(0, left)), width: round2(Math.max(1, Math.min(100 - left, width))) };
}

/**
 * The latest quotation for a site that has BOQ sections, and those sections; a stage with the same
 * name as a section can be billed from it.
 * @param {{ id: string, type: string, status: string, customerId: string, date: string, items: { section?: string }[] }[]} documents
 */
export function sectionQuotation(documents, customerId) {
  const quotation = documents
    .filter(doc => doc.type === 'Quotation' && doc.status !== 'Cancelled' && doc.customerId === customerId && doc.items.some(item => item.section))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))[0];
  return quotation ? { quotation, sections: [...new Set(quotation.items.map(item => item.section).filter(Boolean))] } : null;
}
