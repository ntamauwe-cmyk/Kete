import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { readChecklist } from '../checklist-data.js';
import { ownerTodos, remainingMarkup, sortRemaining } from '../remaining-work.js';

const groups = readChecklist(readFileSync(new URL('../KETE_FEATURE_CHECKLIST.md', import.meta.url), 'utf8'));
const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

test('every open checklist item lands in exactly one group, and verified ones in none', () => {
  const buckets = sortRemaining(groups);
  const open = groups.flatMap(group => group.items).filter(item => item.percent < 100).length;
  assert.equal(buckets.owner.length + buckets.external.length + buckets.build.length, open);
  assert.ok(buckets.owner.every(row => row.ownerAction));
  assert.ok(buckets.owner.some(row => row.id === '1.L.2'), 'the staffed mailbox is an owner item');
  const ids = Object.values(buckets).flat().map(row => row.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.every(id => /^(1\.[A-Z]|\d)\.\d+$/.test(id)), ids.find(id => !/^(1\.[A-Z]|\d)\.\d+$/.test(id)));
});

test('the summary shows the dated to-do list and escapes text', () => {
  const html = remainingMarkup(groups, { escape: esc });
  assert.match(html, new RegExp(`updated ${ownerTodos.updated}`));
  assert.equal((html.match(/<li><b>/g) || []).length >= ownerTodos.items.length, true);
  assert.match(html, /Needs your input/);
  assert.doesNotMatch(html, /<script/i);
});
