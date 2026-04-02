import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const canvasSource = readFileSync(resolve(process.cwd(), 'src/features/slides/slide-canvas.tsx'), 'utf8');
const appStateSource = readFileSync(resolve(process.cwd(), 'src/state/app-context.tsx'), 'utf8');
const inspectorSource = readFileSync(resolve(process.cwd(), 'src/features/slides/slide-inspector.tsx'), 'utf8');


test('slides canvas source exposes local vs inherited selection ownership handling', () => {
  assert.match(canvasSource, /const localSelectedObjectIds = useMemo\(/);
  assert.match(canvasSource, /object\.ownerType === 'slide'/);
  assert.match(canvasSource, /const inheritedSelectedObjectIds = useMemo\(/);
  assert.match(canvasSource, /object\.ownerType === 'shell'/);
  assert.match(canvasSource, /Duplicate only applies to slide-local objects in the Slides workspace\./);
  assert.match(canvasSource, /Inherited shell objects can be inspected here, but duplicate, delete, grouping, and nudge only apply to slide-local objects\./);
});

test('slides app-state source prevents slide-context destructive actions from mutating shell-owned objects', () => {
  assert.match(appStateSource, /return Boolean\(object && object\.ownerType === 'slide' && object\.ownerId === slideId\);/);
  assert.match(appStateSource, /const selectedIds = selection\.selectedObjectIds\.filter\(/);
  assert.match(appStateSource, /const localSelectedIds = selection\.selectedObjectIds\.filter\(/);
});

test('slides inspector source surfaces shell ownership and override visibility', () => {
  assert.match(inspectorSource, /Slides behavior/);
  assert.match(inspectorSource, /Inspectable only · hide\/restore per slide/);
  assert.match(inspectorSource, /Ownership/);
  assert.match(inspectorSource, /Overrides/);
  assert.match(inspectorSource, /Shell-owned objects can be inspected in Slides, but reusable edits belong in the Shells workspace\./);
});
