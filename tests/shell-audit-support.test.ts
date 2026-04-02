import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const auditDoc = readFileSync(join(root, 'docs/shell-manual-audit.md'), 'utf8');
const gateDoc = readFileSync(join(root, 'docs/shell-release-gate.md'), 'utf8');
const generatedTemplate = readFileSync(join(root, 'artifacts/shell-audit-template.md'), 'utf8');

test('shell manual audit doc includes the required live-review sections', () => {
  for (const phrase of [
    'Center dominance review',
    'Pane collapse and restore review',
    'Shell overflow review',
    'Compare shell consistency review',
    'Workspace empty-state review',
    'Shell accessibility and keyboard review',
    'npm run prepare:shell-audit',
  ]) {
    assert.match(auditDoc, new RegExp(phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
});

test('generated shell audit template includes workspace contract review entries', () => {
  for (const phrase of [
    '## Audit record',
    '## Core shell audit sections',
    'Workspace contract review',
    'overview',
    'slides',
    'shells',
    'theme',
    'compare',
    'diagnostics',
    'export',
    'Expected empty state:',
    'Shell accessibility and keyboard review completed',
  ]) {
    assert.match(generatedTemplate, new RegExp(phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
});

test('shell release gate references the manual audit workflow', () => {
  for (const phrase of [
    'npm run prepare:shell-audit',
    'manual audit template',
  ]) {
    assert.match(gateDoc, new RegExp(phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
});
