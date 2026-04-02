import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const root = process.cwd();

function read(relativePath) {
  return readFileSync(join(root, relativePath), 'utf8');
}

const checks = [];
function pass(message) {
  checks.push({ status: 'PASS', message });
}

assert.ok(existsSync(join(root, 'docs', 'shell-release-gate.md')), 'Missing docs/shell-release-gate.md');
pass('shell release gate document exists');

const gateDoc = read('docs/shell-release-gate.md');
for (const phrase of [
  'Automated gate',
  'Manual gate',
  'center workspace remains dominant',
  'no shell-level horizontal overflow at normal desktop widths',
  'Shells workspace still reads like a real editing surface, not a thumbnail preview',
  'shell keyboard access still works for workspace navigation, pane toggles, resizers, and skip-to-workspace focus',
  'npm run validate:shell-gate',
]) {
  assert.match(gateDoc, new RegExp(phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `Shell gate document is missing required phrase: ${phrase}`);
}
pass('shell release gate document includes required automated and manual checklist entries');

const packageJson = JSON.parse(read('package.json'));
assert.equal(typeof packageJson.scripts['validate:shell-gate'], 'string', 'package.json is missing validate:shell-gate script');
pass('package.json exposes validate:shell-gate');

const shellCss = read('src/styles/shell.css');
for (const pattern of [
  /\.app-shell\s*\{[^}]*height:\s*100vh;/s,
  /\.app-shell\s*\{[^}]*grid-template-rows:\s*56px\s+minmax\(0,\s*1fr\);/s,
  /\.shell-body\s*\{[^}]*grid-template-columns:\s*64px\s+minmax\(0,\s*var\(--left-pane-width,\s*256px\)\)\s+minmax\(0,\s*1fr\)\s+minmax\(0,\s*var\(--right-pane-width,\s*360px\)\);/s,
  /\.center-workspace\s*\{[^}]*min-width:\s*0;[^}]*min-height:\s*0;[^}]*overflow:\s*auto;/s,
  /\.left-rail,\s*\.context-pane,\s*\.inspector-pane\s*\{[^}]*min-width:\s*0;[^}]*min-height:\s*0;/s,
]) {
  assert.match(shellCss, pattern, `shell.css is missing a required shell protection rule: ${pattern}`);
}
for (const pattern of [
  /\.skip-link\s*\{/s,
  /\.skip-link:focus-visible\s*\{/s,
  /\.pane-reopen-handle:focus-visible/s,
  /\.pane-resizer:focus-visible/s,
  /\.rail-button\[aria-current='page'\]/s,
]) {
  assert.match(shellCss, pattern, `shell.css is missing required shell accessibility treatment: ${pattern}`);
}
pass('shell.css still protects the viewport, shell grid, center workspace contract, and shell focus treatment');

const defaults = read('src/domain/defaults.ts');
for (const pattern of [
  /activeWorkspace:\s*'slides'/,
  /leftPaneWidth:\s*256/,
  /rightPaneWidth:\s*360/,
  /leftPaneCollapsed:\s*false/,
  /rightPaneCollapsed:\s*false/,
]) {
  assert.match(defaults, pattern, `DEFAULT_UI_PREFERENCES is missing required shell default: ${pattern}`);
}
pass('default UI preferences still expose the expected shell defaults');

const uiPreferencesState = read('src/state/ui-preferences-state.ts');
for (const snippet of [
  'export function clampPaneWidth',
  'export function normalizeUiPreferences',
  'export function getWorkspacePaneCollapsedState',
  'export function getSafePaneWidth',
  'export function buildPaneResizePreferences',
  'export function buildPaneCollapsePreferences',
  'min: 220',
  'max: 320',
  'min: 320',
  'max: 420',
]) {
  assert.match(uiPreferencesState, new RegExp(snippet.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `ui-preferences-state is missing shell resilience helper: ${snippet}`);
}
pass('ui preference helpers still clamp and restore pane widths through shell-safe helpers');

const storageSource = read('src/persistence/storage.ts');
for (const snippet of [
  'import { normalizeUiPreferences }',
  'return normalizeUiPreferences({',
  'JSON.stringify(normalizeUiPreferences(preferences))',
]) {
  assert.match(storageSource, new RegExp(snippet.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `storage boundary is missing UI preference normalization: ${snippet}`);
}
pass('UI preference persistence boundaries still normalize pane widths on load and save');

const appShell = read('src/app/AppShell.tsx');
for (const workspace of ['overview', 'slides', 'shells', 'theme', 'compare', 'diagnostics', 'export']) {
  assert.match(appShell, new RegExp(`'${workspace}'`), `AppShell is missing workspace contract entry: ${workspace}`);
}
for (const snippet of [
  'buildPaneCollapsePreferences',
  'buildPaneResizePreferences',
  'getSafePaneWidth',
  'getWorkspacePaneCollapsedState',
  'uiPreferences.leftPaneWidth !== safeLeftPaneWidth || uiPreferences.rightPaneWidth !== safeRightPaneWidth',
  'Skip to workspace',
  'aria-controls={contextPaneId}',
  'aria-controls={inspectorPaneId}',
  'role="separator"',
  'aria-orientation="vertical"',
]) {
  assert.match(appShell, new RegExp(snippet.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `AppShell is missing shell resilience usage: ${snippet}`);
}
pass('AppShell still declares the expected workspace contract entries, shell-safe pane restore behavior, and shell accessibility affordances');

console.log('Shell release gate passed.');
for (const check of checks) {
  console.log(`- ${check.status}: ${check.message}`);
}
