import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const uiPreferencesSource = readFileSync(join(root, 'src/state/ui-preferences-state.ts'), 'utf8');
const storageSource = readFileSync(join(root, 'src/persistence/storage.ts'), 'utf8');
const appShellSource = readFileSync(join(root, 'src/app/AppShell.tsx'), 'utf8');
const gateDoc = readFileSync(join(root, 'docs/shell-release-gate.md'), 'utf8');

test('ui preference helpers define shell-safe pane clamping and restore helpers', () => {
  for (const snippet of [
    'export function clampPaneWidth',
    'export function normalizeUiPreferences',
    'export function getWorkspacePaneCollapsedState',
    'export function getSafePaneWidth',
    'export function buildPaneResizePreferences',
    'export function buildPaneCollapsePreferences',
    "min: 220",
    "max: 320",
    "min: 320",
    "max: 420",
  ]) {
    assert.match(uiPreferencesSource, new RegExp(snippet.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
});

test('storage normalizes UI preferences on both load and save boundaries', () => {
  for (const snippet of [
    'import { normalizeUiPreferences }',
    'return normalizeUiPreferences({',
    'JSON.stringify(normalizeUiPreferences(preferences))',
  ]) {
    assert.match(storageSource, new RegExp(snippet.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
});

test('AppShell resolves pane collapse and width behavior through shell-safe helpers', () => {
  for (const snippet of [
    'buildPaneCollapsePreferences',
    'buildPaneResizePreferences',
    'getSafePaneWidth',
    'getWorkspacePaneCollapsedState',
    "uiPreferences.leftPaneWidth !== safeLeftPaneWidth || uiPreferences.rightPaneWidth !== safeRightPaneWidth",
  ]) {
    assert.match(appShellSource, new RegExp(snippet.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
});

test('shell release gate documents pane-width and collapse-state resilience expectations', () => {
  for (const phrase of [
    'pane widths normalize to shell-safe min/max ranges before restore',
    'collapse-state persistence stays scoped to shell UI preferences',
    'pane widths or restore behavior drift unintentionally',
  ]) {
    assert.match(gateDoc, new RegExp(phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
});
