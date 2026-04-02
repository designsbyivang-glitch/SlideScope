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

assert.ok(existsSync(join(root, 'docs', 'stage2-final-hardening-gate.md')), 'Missing docs/stage2-final-hardening-gate.md');
pass('Stage 2 final hardening gate document exists');

const gateDoc = read('docs/stage2-final-hardening-gate.md');
for (const phrase of [
  '## Automated gate',
  '## Manual gate',
  '## Failing conditions',
  '## Exit rule',
  'npm run test:stage2',
  'npm run validate:shell-gate',
  'npm run prepare:stage2-audit',
]) {
  assert.match(gateDoc, new RegExp(phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `Stage 2 gate doc is missing required phrase: ${phrase}`);
}
pass('Stage 2 final hardening gate document includes required sections and workflow commands');

const packageJson = JSON.parse(read('package.json'));
assert.equal(typeof packageJson.scripts['test:stage2'], 'string', 'package.json is missing test:stage2');
assert.equal(typeof packageJson.scripts['validate:shell-gate'], 'string', 'package.json is missing validate:shell-gate');
assert.equal(typeof packageJson.scripts['validate:stage2-gate'], 'string', 'package.json is missing validate:stage2-gate');
pass('package.json exposes Stage 2 gate scripts');

const auditTemplate = read('artifacts/stage2-audit-template.md');
for (const phrase of [
  'Slides edit transaction review',
  'Geometry save/reload review',
  'Ownership boundary review',
  'Compare trustworthiness review',
  'Export trustworthiness review',
]) {
  assert.match(auditTemplate, new RegExp(phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `Stage 2 audit template is missing required phrase: ${phrase}`);
}
pass('generated Stage 2 audit template still covers the required workflow trust sections');

const testSource = read('package.json');
assert.match(testSource, /"test:stage2"/, 'Stage 2 gate expects package.json to expose test:stage2');
pass('Stage 2 automated coverage entrypoint still exists');

console.log('Stage 2 final hardening gate passed.');
for (const check of checks) {
  console.log(`- ${check.status}: ${check.message}`);
}
