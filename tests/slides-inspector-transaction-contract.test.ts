import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const source = readFileSync(join(process.cwd(), 'src/features/slides/slide-inspector.tsx'), 'utf8');

test('slide inspector text inputs use local draft state instead of committing on every keystroke', () => {
  for (const pattern of [
    /const \[draftValue, setDraftValue\] = useState\(value\);/,
    /onChange=\{\(event\) => setDraftValue\(event\.target\.value\)\}/,
    /onBlur=\{commitDraft\}/,
    /event\.key === 'Enter'/,
    /event\.key === 'Escape'/,
  ]) {
    assert.match(source, pattern);
  }
});

test('slide inspector text areas commit on blur or modifier-enter instead of every keystroke', () => {
  for (const pattern of [
    /textarea[\s\S]*onChange=\{\(event\) => setDraftValue\(event\.target\.value\)\}/,
    /textarea[\s\S]*onBlur=\{commitDraft\}/,
    /\(event\.metaKey \|\| event\.ctrlKey\) && event\.key === 'Enter'/,
  ]) {
    assert.match(source, pattern);
  }
});
