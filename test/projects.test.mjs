import assert from 'node:assert/strict';
import test from 'node:test';
import { projectList, projectProgress, sectionQuotation, stageBar, stagesOf } from '../src/projects.js';

const stage = (id, customerId, name, order, start, end, status, amount = 0) => ({ id, customerId, name, order, start, end, status, amount });
const stages = [
  stage('S2', 'C1', 'Structure', 2, '2027-01-11', '2027-01-31', 'Running', 300000),
  stage('S1', 'C1', 'Foundation', 1, '2027-01-01', '2027-01-10', 'Done', 200000),
  stage('S3', 'C1', 'Plastering', 3, '2027-02-01', '2027-02-10', 'Not started', 100000),
  stage('S4', 'C2', 'Carpentry', 1, '2026-12-01', '2026-12-20', 'Running'),
  stage('S5', 'C3', 'Painting', 1, '', '', 'Done')
];
const customers = [{ id: 'C1', name: 'Ramesh Reddy' }, { id: 'C2', name: 'Annapurna Hotel' }, { id: 'C3', name: 'Zed Villa' }];

test('a site’s stages come in their order', () => {
  assert.deepEqual(stagesOf(stages, 'C1').map(item => item.id), ['S1', 'S2', 'S3']);
});

test('progress counts done stages, finds the running one and the late ones', () => {
  const progress = projectProgress(stagesOf(stages, 'C1'), '2027-02-05');
  assert.equal(progress.percent, 33);
  assert.equal(progress.current.name, 'Structure');
  assert.deepEqual(progress.late.map(item => item.name), ['Structure']);
  assert.equal(progress.amount, 600000);
  assert.equal(progress.amountDone, 200000);
  assert.equal(projectProgress([], '2027-01-01').percent, 0);
});

test('sites with late stages come first, finished sites last', () => {
  assert.deepEqual(projectList(stages, customers, '2027-01-05').map(item => item.name), ['Annapurna Hotel', 'Ramesh Reddy', 'Zed Villa']);
});

test('a stage’s bar sits on the site’s timeline', () => {
  const own = stagesOf(stages, 'C1');
  // 41 days from 1 Jan to 10 Feb.
  assert.deepEqual(stageBar(own[0], own), { left: 0, width: 24.39 });
  assert.deepEqual(stageBar(own[2], own), { left: 75.61, width: 24.39 });
  assert.equal(stageBar(stages[4], [stages[4]]), null);
});

test('the latest quotation in sections can bill a stage', () => {
  const documents = [
    { id: 'QT-1', type: 'Quotation', status: 'Sent', customerId: 'C1', date: '2026-12-20', items: [{ section: 'Foundation' }, { section: 'Structure' }, { section: '' }] },
    { id: 'QT-2', type: 'Quotation', status: 'Sent', customerId: 'C1', date: '2026-12-10', items: [{ section: 'Old' }] },
    { id: 'QT-3', type: 'Quotation', status: 'Sent', customerId: 'C1', date: '2026-12-25', items: [{ section: '' }] }
  ];
  assert.deepEqual(sectionQuotation(documents, 'C1'), { quotation: documents[0], sections: ['Foundation', 'Structure'] });
  assert.equal(sectionQuotation(documents, 'C2'), null);
});
