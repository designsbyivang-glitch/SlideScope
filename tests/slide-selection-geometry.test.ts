import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const source = readFileSync(resolve(process.cwd(), 'src/features/slides/slide-selection-geometry.ts'), 'utf8');

test('slide selection geometry source exposes editable-selection filtering', () => {
  assert.match(source, /export function getEditableSelectionObjectIds\(/);
  assert.match(source, /object\.ownerType === 'slide'/);
  assert.match(source, /!object\.locked/);
  assert.match(source, /object\.visible/);
});

test('slide selection geometry source exposes overlap-target cycling helpers', () => {
  assert.match(source, /export function getSelectionTargetsAtPoint\(/);
  assert.match(source, /getGroupMemberIds\(slide, objects, object\.id\)/);
  assert.match(source, /\.sort\(\(left, right\) => right\.zIndex - left\.zIndex\)/);
  assert.match(source, /export function getNextSelectionAtPoint\(/);
  assert.match(source, /return targets\[\(currentIndex \+ 1\) % targets\.length\];/);
});
