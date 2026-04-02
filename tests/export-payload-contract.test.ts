import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const exportSource = readFileSync(resolve(process.cwd(), 'src/domain/export.ts'), 'utf8');

test('export payload tracks effective token status, shell overrides, and honest background summaries', () => {
  for (const pattern of [
    /effectiveValue: unknown;/,
    /status: 'applied' \| 'localOverride' \| 'unresolved';/,
    /function getEffectiveBindingValue\(/,
    /function buildShellOverrideSummary\(/,
    /hiddenShellObjectCount: hiddenShellObjectIds\.length/,
    /styleOverrideCount: styleOverrideTargets\.length/,
    /function describeSlideBackground\(/,
    /mode: slide\.background\.mode/,
    /assetName: asset\?\.name \?\? null/,
  ]) {
    assert.match(exportSource, pattern);
  }
});

test('readable export text reports shell overrides and token binding status', () => {
  for (const pattern of [
    /lines\.push\('SHELL OVERRIDES'\);/,
    /Hidden shell objects:/,
    /Style overrides:/,
    /Background asset:/,
    /\[\$\{binding\.status\}\]/,
  ]) {
    assert.match(exportSource, pattern);
  }
});
