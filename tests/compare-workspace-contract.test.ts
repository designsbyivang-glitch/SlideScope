import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const source = readFileSync(resolve(process.cwd(), 'src/features/compare/compare-workspace.tsx'), 'utf8');

test('compare workspace normalizes pair state through the compare-state helper', () => {
  assert.match(source, /import \{ buildComparePreferencePatch, resolveCompareSelection \} from '\.\/compare-state';/);
  assert.match(source, /const patch = buildComparePreferencePatch\(uiPreferences, compare\);/);
  assert.match(source, /updateUiPreferences\(patch\);/);
});

test('compare workspace exposes honest incomplete-pair UI and right-side auto selection option', () => {
  assert.match(source, /Auto next comparable slide/);
  assert.match(source, /No second slide available/);
  assert.match(source, /Select a second slide to complete the compare pair\./);
  assert.match(source, /Pair status/);
  assert.match(source, /Ready for compare/);
});
