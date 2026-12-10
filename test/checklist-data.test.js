import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { readChecklist, summarizeChecklist } from '../checklist-data.js';
import { checklistMilestones } from '../checklist-milestones.js';

const source = await readFile(new URL('../KETE_FEATURE_CHECKLIST.md', import.meta.url), 'utf8');

test('the Preview checklist includes every original item and its next step', () => {
  const groups = readChecklist(source);
  const items = groups.flatMap(group => group.items);
  assert.equal(items.length, 102);
  assert.equal(items.filter(item => item.nested).length, 4);
  assert.equal(items.filter(item => item.percent === 100).length, (source.match(/^\s*- \[x\]/gmi) || []).length);
  assert.ok(items.every(item => item.next.length > 10));
  assert.ok(summarizeChecklist(groups).percent > 0);
});

test('an unchecked item cannot be promoted to verified by its estimated stage', () => {
  const invalid = { ...checklistMilestones, '1A': [[100, 'Finish verification.'], ...checklistMilestones['1A'].slice(1)] };
  assert.throws(() => readChecklist(source.replace('- [x] Easy registration', '- [ ] Easy registration'), invalid), /Invalid checklist milestone/);
});

test('a missing milestone makes the build tests fail instead of hiding checklist items', () => {
  assert.throws(() => readChecklist(source.replace('- [ ] Nigeria NIN integration\n', '').replace('- [ ] Nigeria NIN integration\r\n', '')), /milestone/);
});

test('items awaiting owner input stay in order and verified items clear their input request', () => {
  const sample = '## 1. Compulsory features\n### A. Onboarding\n- [ ] Easy registration\n- [ ] Identity verification';
  const entries = { '1A': [[75, 'Verify delivery.', 'Connect email.'], [0, 'Test identification.', 'Approve a provider.']] };
  const pending = readChecklist(sample, entries);
  assert.deepEqual(pending[0].items.map(item => item.name), ['Easy registration', 'Identity verification']);
  const completed = readChecklist(sample.replace('- [ ] Easy registration', '- [x] Easy registration'), entries);
  assert.equal(completed[0].items[0].ownerAction, null);
  assert.equal(summarizeChecklist(completed).awaitingInput, summarizeChecklist(pending).awaitingInput - 1);
});
