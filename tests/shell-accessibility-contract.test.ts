import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const appShellSource = readFileSync(join(root, 'src/app/AppShell.tsx'), 'utf8');
const shellCss = readFileSync(join(root, 'src/styles/shell.css'), 'utf8');
const gateDoc = readFileSync(join(root, 'docs/shell-release-gate.md'), 'utf8');

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

test('AppShell exposes shell accessibility affordances for keyboard users', () => {
  for (const snippet of [
    'Skip to workspace',
    "aria-current={workspace === uiPreferences.activeWorkspace ? 'page' : undefined}",
    'aria-controls={contextPaneId}',
    'aria-controls={inspectorPaneId}',
    'aria-expanded={!isLeftPaneCollapsed}',
    'aria-expanded={!isRightPaneCollapsed}',
    'role="separator"',
    'aria-orientation="vertical"',
    'aria-valuemin={min}',
    'aria-valuemax={max}',
    'aria-valuenow={currentWidth}',
    "case 'ArrowLeft':",
    "case 'ArrowRight':",
    "case 'Home':",
    "case 'End':",
    'tabIndex={-1}',
  ]) {
    assert.match(appShellSource, new RegExp(escapeRegex(snippet)));
  }
});

test('shell stylesheet exposes focus-visible treatment for shell controls', () => {
  for (const snippet of [
    '.skip-link',
    '.skip-link:focus-visible',
    '.pane-reopen-handle:focus-visible',
    '.pane-resizer:focus-visible',
    '.pane-resizer:focus-visible::before',
    ".rail-button[aria-current='page']",
  ]) {
    assert.match(shellCss, new RegExp(escapeRegex(snippet)));
  }
});

test('shell release gate documents keyboard and accessibility expectations', () => {
  for (const phrase of [
    'shell accessibility affordances remain wired for keyboard users',
    'shell keyboard access still works for workspace navigation, pane toggles, resizers, and skip-to-workspace focus',
  ]) {
    assert.match(gateDoc, new RegExp(escapeRegex(phrase)));
  }
});
