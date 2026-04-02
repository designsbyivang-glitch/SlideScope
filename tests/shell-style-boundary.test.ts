import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const shellCss = readFileSync(join(root, 'src/styles/shell.css'), 'utf8');
const paneContentCss = readFileSync(join(root, 'src/styles/pane-content.css'), 'utf8');
const globalCss = readFileSync(join(root, 'src/styles/global.css'), 'utf8');
const mainTsx = readFileSync(join(root, 'src/main.tsx'), 'utf8');

test('shell stylesheet owns persistent shell selectors', () => {
  for (const selector of ['.app-shell', '.top-bar', '.left-rail', '.context-pane', '.center-workspace', '.inspector-pane', '.pane-resizer']) {
    assert.match(shellCss, new RegExp(selector.replace('.', '\\.')));
  }
});

test('pane content stylesheet owns shared inspector and pane content selectors', () => {
  for (const selector of ['.pane-section', '.property-list', '.inspector-grid', '.field-label', '.token-binding-status', '.inline-field']) {
    assert.match(paneContentCss, new RegExp(selector.replace('.', '\\.')));
  }
});

test('main entrypoint loads decomposed shell and pane content stylesheets', () => {
  assert.match(mainTsx, /import '\.\/styles\/shell\.css';/);
  assert.match(mainTsx, /import '\.\/styles\/pane-content\.css';/);
});
