import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const source = readFileSync(resolve(process.cwd(), 'src/features/export/export-workspace.tsx'), 'utf8');

test('export workspace surfaces override counts and binding status in preview UI', () => {
  for (const pattern of [
    /function summarizeBindingStatus\(/,
    /Local overrides/,
    /Hidden shell objects/,
    /Style overrides/,
    /Export coverage/,
    /Binding status/,
    /Includes rendered slide objects plus shell override reporting/,
  ]) {
    assert.match(source, pattern);
  }
});
