import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const source = readFileSync(join(process.cwd(), 'src/state/project-history-state.ts'), 'utf8');

test('project history source exposes transient-update support', () => {
  for (const pattern of [
    /export function projectFilesDiffer/,
    /options: \{ stampProjectUpdatedAt\?: boolean \} = \{\}/,
    /if \(options\.stampProjectUpdatedAt === false\)/,
    /nextState: updatedProjectFile/,
  ]) {
    assert.match(source, pattern);
  }
});
