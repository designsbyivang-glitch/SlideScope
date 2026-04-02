import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const auditDoc = readFileSync(join(root, 'docs/stage2-manual-audit.md'), 'utf8');
const gateDoc = readFileSync(join(root, 'docs/stage2-final-hardening-gate.md'), 'utf8');
const generatedTemplate = readFileSync(join(root, 'artifacts/stage2-audit-template.md'), 'utf8');

test('Stage 2 manual audit doc includes the required live-review sections', () => {
  for (const phrase of [
    'Slides edit transaction review',
    'Geometry save/reload review',
    'Ownership boundary review',
    'Compare trustworthiness review',
    'Export trustworthiness review',
    'npm run prepare:stage2-audit',
  ]) {
    assert.match(auditDoc, new RegExp(phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
});

test('generated Stage 2 audit template includes the required review sections', () => {
  for (const phrase of [
    '## Audit record',
    '## Stage 2 audit sections',
    'Slides edit transaction review',
    'Geometry save/reload review',
    'Ownership boundary review',
    'Compare trustworthiness review',
    'Export trustworthiness review',
    'Overall result: pass / fail / incomplete',
  ]) {
    assert.match(generatedTemplate, new RegExp(phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
});

test('Stage 2 final hardening gate references the audit workflow and shell gate dependency', () => {
  for (const phrase of [
    'npm run test:stage2',
    'npm run validate:shell-gate',
    'npm run prepare:stage2-audit',
    'generated Stage 2 audit template',
  ]) {
    assert.match(gateDoc, new RegExp(phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
});
