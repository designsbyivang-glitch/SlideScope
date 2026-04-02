import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const root = process.cwd();
const workspaceKeys = ['overview', 'slides', 'shells', 'theme', 'compare', 'diagnostics', 'export'];

function read(relativePath) {
  return readFileSync(join(root, relativePath), 'utf8');
}

const checks = [];
function pass(message) {
  checks.push({ status: 'PASS', message });
}

assert.ok(existsSync(join(root, 'docs', 'workspace-shell-contracts.md')), 'Missing docs/workspace-shell-contracts.md');
pass('workspace shell contract document exists');

const contractDoc = read('docs/workspace-shell-contracts.md');
for (const phrase of [
  'left pane role',
  'center role',
  'right pane role',
  'empty-state expectation',
  'npm run validate:workspace-contracts',
]) {
  assert.match(contractDoc, new RegExp(phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `Workspace contract document is missing phrase: ${phrase}`);
}
pass('workspace shell contract document includes required headings and validation rule');

const contractSource = read('src/features/workspaces/workspace-contracts.ts');
assert.match(contractSource, /export const WORKSPACE_SHELL_CONTRACTS/, 'Missing WORKSPACE_SHELL_CONTRACTS export');
for (const workspace of workspaceKeys) {
  assert.match(contractSource, new RegExp(`${workspace}:\\s*\\{`), `Missing workspace contract entry: ${workspace}`);
}
for (const requiredField of ['leftPane', 'center', 'rightPane', 'emptyStateExpectation']) {
  assert.match(contractSource, new RegExp(requiredField), `Missing workspace contract field: ${requiredField}`);
}
pass('workspace contract source declares all workspaces and required contract fields');

const packageJson = JSON.parse(read('package.json'));
assert.equal(typeof packageJson.scripts['validate:workspace-contracts'], 'string', 'package.json is missing validate:workspace-contracts script');
pass('package.json exposes validate:workspace-contracts');

const appShell = read('src/app/AppShell.tsx');
for (const snippet of [
  'WORKSPACE_SHELL_CONTRACTS',
  'const workspaceContract = WORKSPACE_SHELL_CONTRACTS[uiPreferences.activeWorkspace];',
  'data-workspace={uiPreferences.activeWorkspace}',
  'data-pane-role={workspaceContract.leftPane.role}',
  'data-pane-presence={workspaceContract.leftPane.presence}',
  'data-pane-role={workspaceContract.center.role}',
  'data-pane-role={workspaceContract.rightPane.role}',
  'data-empty-state-expectation={workspaceContract.emptyStateExpectation}',
]) {
  assert.match(appShell, new RegExp(snippet.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `AppShell is missing workspace contract binding: ${snippet}`);
}
pass('AppShell binds workspace contract metadata onto shell regions');

const sourceByFile = {
  'src/features/workspaces/workspaces.tsx': ['slides:no-slide-selected'],
  'src/features/shells/shell-workspace.tsx': ['shells:no-shell-selected'],
  'src/features/theme/theme-inspector.tsx': ['theme:no-token-selected'],
  'src/features/compare/compare-workspace.tsx': ['compare:no-slide-pair-selected'],
  'src/features/diagnostics/diagnostics-workspace.tsx': ['diagnostics:no-issues-in-filter', 'diagnostics:no-active-issue'],
  'src/features/export/export-workspace.tsx': ['export:no-slide-selected'],
};
for (const [file, ids] of Object.entries(sourceByFile)) {
  const source = read(file);
  for (const id of ids) {
    assert.match(source, new RegExp(id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `${file} is missing expected empty-state id: ${id}`);
  }
}
pass('workspace sources expose the expected empty-state identifiers');

console.log('Workspace contract validation passed.');
for (const check of checks) {
  console.log(`- ${check.status}: ${check.message}`);
}
