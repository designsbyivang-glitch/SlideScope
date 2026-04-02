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

assert.ok(existsSync(join(root, 'docs', 'shell-manual-audit.md')), 'Missing docs/shell-manual-audit.md');
pass('shell manual audit document exists');

const auditDoc = read('docs/shell-manual-audit.md');
for (const phrase of [
  'Center dominance review',
  'Pane collapse and restore review',
  'Shell overflow review',
  'Compare shell consistency review',
  'Workspace empty-state review',
  'npm run prepare:shell-audit',
]) {
  assert.match(auditDoc, new RegExp(phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `Manual audit doc is missing required phrase: ${phrase}`);
}
pass('shell manual audit document includes the required review sections and audit workflow');

const packageJson = JSON.parse(read('package.json'));
assert.equal(typeof packageJson.scripts['prepare:shell-audit'], 'string', 'package.json is missing prepare:shell-audit');
assert.equal(typeof packageJson.scripts['validate:shell-audit-support'], 'string', 'package.json is missing validate:shell-audit-support');
pass('package.json exposes shell audit preparation and validation scripts');

const generatedTemplate = read('artifacts/shell-audit-template.md');
for (const phrase of [
  '## Audit record',
  '## Core shell audit sections',
  'Center dominance review completed',
  'Workspace contract review',
  'overview',
  'slides',
  'shells',
  'compare',
  'Expected empty state:',
  'Overall result: pass / fail / incomplete',
]) {
  assert.match(generatedTemplate, new RegExp(phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `Generated shell audit template is missing phrase: ${phrase}`);
}
pass('generated shell audit template includes required audit sections and workspace contract review entries');

const gateDoc = read('docs/shell-release-gate.md');
for (const phrase of [
  'npm run prepare:shell-audit',
  'manual audit template',
]) {
  assert.match(gateDoc, new RegExp(phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `Shell release gate doc is missing audit workflow phrase: ${phrase}`);
}
pass('shell release gate references the manual audit workflow and generated template');

console.log('Shell audit support validation passed.');
for (const check of checks) {
  console.log(`- ${check.status}: ${check.message}`);
}
