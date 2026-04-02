import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const root = process.cwd();
const contractsPath = join(root, 'src', 'features', 'workspaces', 'workspace-contracts.ts');
const outputDir = join(root, 'artifacts');
const outputPath = join(outputDir, 'shell-audit-template.md');

const source = readFileSync(contractsPath, 'utf8');

const entries = [...source.matchAll(/(overview|slides|shells|theme|compare|diagnostics|export):\s*\{([\s\S]*?)\n\s*\},/g)].map((match) => {
  const workspace = match[1];
  const block = match[2];
  const getField = (pattern, label) => {
    const fieldMatch = block.match(pattern);
    assert.ok(fieldMatch, `Missing ${label} for workspace ${workspace}`);
    return fieldMatch[1];
  };
  return {
    workspace,
    leftRole: getField(/leftPane:\s*\{\s*presence:\s*'[^']+',\s*role:\s*'([^']+)'\s*\}/, 'left pane role'),
    centerRole: getField(/center:\s*\{\s*presence:\s*'[^']+',\s*role:\s*'([^']+)'\s*\}/, 'center role'),
    rightRole: getField(/rightPane:\s*\{\s*presence:\s*'[^']+',\s*role:\s*'([^']+)'\s*\}/, 'right pane role'),
    emptyStateExpectation: getField(/emptyStateExpectation:\s*'([^']+)'/, 'empty state expectation'),
  };
});

assert.equal(entries.length, 7, 'Expected seven workspace contract entries in audit template generation');

const lines = [
  '# SlideScope Shell Audit Template',
  '',
  'Use this template during live review of the running app after shell-sensitive passes.',
  '',
  '## Audit record',
  '',
  '- Artifact reviewed:',
  '- Date reviewed:',
  '- Reviewer:',
  '- Viewport size(s):',
  '- Theme(s):',
  '- Build/dev status observed:',
  '',
  '## Core shell audit sections',
  '',
  '- [ ] Center dominance review completed',
  '- [ ] Pane collapse and restore review completed',
  '- [ ] Shell overflow review completed',
  '- [ ] Compare shell consistency review completed',
  '- [ ] Workspace empty-state review completed',
  '- [ ] Shell accessibility and keyboard review completed',
  '',
  '## Workspace contract review',
  '',
];

for (const entry of entries) {
  lines.push(`### ${entry.workspace}`);
  lines.push('');
  lines.push(`- Left pane role: ${entry.leftRole}`);
  lines.push(`- Center role: ${entry.centerRole}`);
  lines.push(`- Right pane role: ${entry.rightRole}`);
  lines.push(`- Expected empty state: ${entry.emptyStateExpectation}`);
  lines.push('- Result: pass / fail / not reviewed');
  lines.push('- Notes:');
  lines.push('');
}

lines.push('## Review summary');
lines.push('');
lines.push('- Overall result: pass / fail / incomplete');
lines.push('- Blocking issues:');
lines.push('- Follow-up required before another shell-sensitive pass:');
lines.push('');

mkdirSync(outputDir, { recursive: true });
writeFileSync(outputPath, `${lines.join('\n')}\n`, 'utf8');
console.log(`Prepared shell audit template at ${outputPath}`);
