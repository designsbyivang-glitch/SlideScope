import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const source = readFileSync(resolve(process.cwd(), 'src/features/slides/slide-canvas.tsx'), 'utf8');

test('slides canvas uses editable selection ids for align/distribute controls', () => {
  assert.match(source, /const editableSelectedObjectIds = useMemo\(/);
  assert.match(source, /const canAlign = editableSelectedCount >= 2;/);
  assert.match(source, /const canDistribute = editableSelectedCount >= 3;/);
  assert.match(source, /const bounds = getSelectionBounds\(editableSelectedObjectIds, projectFile\.objects\);/);
  assert.match(source, /const items = editableSelectedObjectIds/);
});

test('slides canvas preserves drag behavior and uses Alt-click overlap cycling', () => {
  assert.match(source, /const cyclePoint = event\.altKey \? \{ clientX: event\.clientX, clientY: event\.clientY \} : undefined;/);
  assert.match(source, /if \(!event\.altKey && !object\.locked && object\.ownerType === 'slide'\) \{/);
  assert.match(source, /getNextSelectionAtPoint\(slide, projectFile\.objects, slidePoint, selection\.selectedObjectIds, objectId\)/);
});


test('slides canvas snapping uses rendered object set including shell-owned objects', () => {
  assert.match(source, /function getSnapCandidates\(\s*slideWidth: number,\s*slideHeight: number,\s*renderableObjects: SceneObject\[\],/s);
  assert.match(source, /renderableObjects\.forEach\(\(object\) => \{/);
  assert.match(source, /excludeIds\.includes\(object\.id\)/);
  assert.match(source, /const candidates = getSnapCandidates\(slideSize\.width, slideSize\.height, sortedObjects, dragState\.objectIds, uiPreferences\.showGrid\);/);
  assert.match(source, /const candidates = getSnapCandidates\(slideSize\.width, slideSize\.height, sortedObjects, \[current\.id\], uiPreferences\.showGrid\);/);
});
