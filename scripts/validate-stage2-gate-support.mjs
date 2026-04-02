import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const root = process.cwd();
const checks = [];

function read(relativePath) {
  return readFileSync(join(root, relativePath), 'utf8');
}

function pass(message) {
  checks.push({ status: 'PASS', message });
}

assert.ok(existsSync(join(root, 'docs', 'stage2-manual-audit.md')), 'Missing docs/stage2-manual-audit.md');
pass('Stage 2 manual audit document exists');

const auditDoc = read('docs/stage2-manual-audit.md');
for (const phrase of [
  'Slides edit transaction review',
  'Geometry save/reload review',
  'Ownership boundary review',
  'Compare trustworthiness review',
  'Export trustworthiness review',
  'npm run prepare:stage2-audit',
]) {
  assert.match(auditDoc, new RegExp(phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `Stage 2 manual audit doc is missing required phrase: ${phrase}`);
}
pass('Stage 2 manual audit document includes the required review sections and audit workflow');

const packageJson = JSON.parse(read('package.json'));
assert.equal(typeof packageJson.scripts['prepare:stage2-audit'], 'string', 'package.json is missing prepare:stage2-audit');
assert.equal(typeof packageJson.scripts['validate:stage2-gate-support'], 'string', 'package.json is missing validate:stage2-gate-support');
assert.equal(typeof packageJson.scripts['validate:stage2-gate'], 'string', 'package.json is missing validate:stage2-gate');
pass('package.json exposes Stage 2 audit preparation and validation scripts');

const generatedTemplate = read('artifacts/stage2-audit-template.md');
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
  assert.match(generatedTemplate, new RegExp(phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `Generated Stage 2 audit template is missing phrase: ${phrase}`);
}
pass('generated Stage 2 audit template includes required Stage 2 review sections');

const gateDoc = read('docs/stage2-final-hardening-gate.md');
for (const phrase of [
  'npm run prepare:stage2-audit',
  'generated Stage 2 audit template',
  'npm run validate:shell-gate',
]) {
  assert.match(gateDoc, new RegExp(phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `Stage 2 gate doc is missing required phrase: ${phrase}`);
}
pass('Stage 2 final hardening gate references the audit workflow and shell gate dependency');

console.log('Stage 2 gate support validation passed.');
for (const check of checks) {
  console.log(`- ${check.status}: ${check.message}`);
}
