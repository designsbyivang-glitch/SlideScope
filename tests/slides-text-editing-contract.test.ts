import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const source = readFileSync(resolve(process.cwd(), 'src/features/slides/slide-canvas.tsx'), 'utf8');

test('slides canvas supports draft-based inline text editing', () => {
  assert.match(source, /const \[editingTextObjectId, setEditingTextObjectId\] = useState<string \| null>\(null\);/);
  assert.match(source, /const \[textEditDraft, setTextEditDraft\] = useState\(''\);/);
  assert.match(source, /const beginTextEdit = useCallback\(/);
  assert.match(source, /const commitTextEdit = useCallback\(/);
  assert.match(source, /const cancelTextEdit = useCallback\(/);
});

test('slides canvas renders an inline textarea editor and avoids dragging while text editing', () => {
  assert.match(source, /if \(tool === 'pan' \|\| isTextEditing\) \{/);
  assert.match(source, /onDoubleClick=\{\(event\) => \{/);
  assert.match(source, /<textarea[\s\S]*className="canvas-object__text-editor"[\s\S]*value=\{textEditDraft\}/);
  assert.match(source, /onBlur=\{onCommitTextEdit\}/);
  assert.match(source, /if \(\(event\.metaKey \|\| event\.ctrlKey\) && event\.key === 'Enter'\) \{/);
  assert.match(source, /if \(event\.key === 'Escape'\) \{/);
});
