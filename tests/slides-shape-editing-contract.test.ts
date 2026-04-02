import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const inspectorSource = readFileSync(resolve(process.cwd(), 'src/features/slides/slide-inspector.tsx'), 'utf8');
const themeSource = readFileSync(resolve(process.cwd(), 'src/domain/theme.ts'), 'utf8');
const compareSource = readFileSync(resolve(process.cwd(), 'src/features/compare/compare-workspace.tsx'), 'utf8');
const shellSource = readFileSync(resolve(process.cwd(), 'src/features/shells/shell-workspace.tsx'), 'utf8');
const validationSource = readFileSync(resolve(process.cwd(), 'src/domain/validation.ts'), 'utf8');
const factorySource = readFileSync(resolve(process.cwd(), 'src/domain/object-factories.ts'), 'utf8');

test('slides inspector exposes shape fill, stroke, and shadow controls', () => {
  for (const pattern of [
    /<span>Fill mode<\/span>/,
    /<span>Stroke<\/span>/,
    /<span>Shadow<\/span>/,
    /label="Shadow X"/,
    /label="Shadow Y"/,
    /label="Blur"/,
    /label="Spread"/,
    /label="Shadow color"/,
  ]) {
    assert.match(inspectorSource, pattern);
  }
});

test('shape presentation uses a shared border-radius helper across slide, compare, and shell rendering', () => {
  assert.match(themeSource, /export function resolveShapeBorderRadius\(/);
  assert.match(compareSource, /resolveShapeBorderRadius\(object, resolvedShape\.radius\)/);
  assert.match(shellSource, /resolveShapeBorderRadius\(object, shapeStyle\?\.radius \?\? object\.cornerRadius\)/);
});

test('shape normalization preserves fill-mode and gradient fields through reload', () => {
  for (const pattern of [
    /fillMode: baseObject\.fillMode \?\? 'solid'/,
    /gradient: baseObject\.gradient/,
    /startColor: baseObject\.gradient\.startColor \?\? baseObject\.fill \?\? '#DBEAFE'/,
    /endColor: baseObject\.gradient\.endColor \?\? baseObject\.fill \?\? '#93C5FD'/,
  ]) {
    assert.match(validationSource, pattern);
  }
});

test('shape factory seeds full style fields and duplication keeps style payload intact', () => {
  for (const pattern of [
    /fillMode: 'solid'/,
    /gradient: null/,
    /stroke: \{/,
    /shadow: null/,
    /return \{\n    \.\.\.source,/,
  ]) {
    assert.match(factorySource, pattern);
  }
});


test('image presentation path stays shared across slides, compare, and shells', () => {
  for (const pattern of [
    /objectFit: resolvedImage\?\.objectFit \?\? 'cover'/,
    /objectPosition: resolvedImage\?\.objectPosition/,
    /transform: resolvedImage\?\.transform/,
    /transformOrigin: resolvedImage\?\.transformOrigin/,
  ]) {
    assert.match(readFileSync(resolve(process.cwd(), 'src/features/slides/slide-canvas.tsx'), 'utf8'), pattern);
  }
  assert.match(compareSource, /objectFit: resolvedImage\.objectFit/);
  assert.match(shellSource, /objectFit: imageStyle\?\.objectFit \?\? 'cover'/);
});
