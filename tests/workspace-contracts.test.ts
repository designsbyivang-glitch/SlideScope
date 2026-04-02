import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const contractSource = readFileSync(join(root, 'src/features/workspaces/workspace-contracts.ts'), 'utf8');
const appShellSource = readFileSync(join(root, 'src/app/AppShell.tsx'), 'utf8');
const contractDoc = readFileSync(join(root, 'docs/workspace-shell-contracts.md'), 'utf8');

test('workspace contract source declares all required workspace entries', () => {
  for (const workspace of ['overview', 'slides', 'shells', 'theme', 'compare', 'diagnostics', 'export']) {
    assert.match(contractSource, new RegExp(`${workspace}:\\s*\\{`));
  }
  for (const field of ['leftPane', 'center', 'rightPane', 'emptyStateExpectation']) {
    assert.match(contractSource, new RegExp(field));
  }
});

test('AppShell binds workspace contract metadata onto shell panes', () => {
  for (const snippet of [
    'WORKSPACE_SHELL_CONTRACTS',
    'const workspaceContract = WORKSPACE_SHELL_CONTRACTS[uiPreferences.activeWorkspace];',
    'data-workspace={uiPreferences.activeWorkspace}',
    'data-pane-role={workspaceContract.leftPane.role}',
    'data-pane-role={workspaceContract.center.role}',
    'data-pane-role={workspaceContract.rightPane.role}',
    'data-empty-state-expectation={workspaceContract.emptyStateExpectation}',
  ]) {
    assert.match(appShellSource, new RegExp(snippet.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
});

test('workspace shell contract document stays aligned to repo validation rules', () => {
  for (const phrase of [
    'left pane role',
    'center role',
    'right pane role',
    'empty-state expectation',
    'npm run validate:workspace-contracts',
  ]) {
    assert.match(contractDoc, new RegExp(phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
});
