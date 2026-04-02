import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const uiPreferencesSource = readFileSync(join(root, 'src/state/ui-preferences-state.ts'), 'utf8');
const defaultsSource = readFileSync(join(root, 'src/domain/defaults.ts'), 'utf8');

test('ui preference helper source preserves the shell workspace contract', () => {
  for (const snippet of [
    'export function mergeUiPreferences',
    'export function setActiveWorkspacePreference',
    'export function setSelectedShellPreference',
    'export function resolveSelectedShellId',
    'export function syncUiPreferencesWithOpenedProject',
    'lastOpenedProjectId',
    'activeWorkspace',
    'selectedShellId',
  ]) {
    assert.match(uiPreferencesSource, new RegExp(snippet.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
});

test('default UI preferences preserve expected shell defaults', () => {
  for (const pattern of [
    /activeWorkspace:\s*'slides'/,
    /leftPaneWidth:\s*256/,
    /rightPaneWidth:\s*360/,
    /leftPaneCollapsed:\s*false/,
    /rightPaneCollapsed:\s*false/,
  ]) {
    assert.match(defaultsSource, pattern);
  }
});
