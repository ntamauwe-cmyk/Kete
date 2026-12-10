import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');

test('portfolio panels opt in to keeping in-progress input across price refreshes', () => {
  assert.match(source('risk-limits.js'), /form class="planning-form risk-limit-form" data-preserve="risk-limits"/);
  assert.match(source('model-allocations.js'), /data-preserve="model-plans"/);
  assert.match(source('account-statement.js'), /data-preserve="statement"/);
  assert.match(source('account-statement.js'), /data-preserve-shown="statement"/);
  assert.match(source('tax-lots.js'), /data-preserve="lots:/);
  const workspace = source('investor-workspace.js');
  assert.match(workspace, /const kept = model\.view === 'portfolio' \? captureInputs\(host\) : null;/);
  assert.match(workspace, /if \(kept\) restoreInputs\(host, kept/);
  assert.match(workspace, /trackEdits\(host\)/);
});

test('saving or removing limits shows the stored values instead of restoring typed ones', () => {
  const limits = source('risk-limits.js');
  assert.match(limits, /await save\(values\); delete form\.dataset\.edited; onChange\(\);/);
  assert.match(limits, /await remove\(\); delete form\.dataset\.edited; onChange\(\);/);
});
