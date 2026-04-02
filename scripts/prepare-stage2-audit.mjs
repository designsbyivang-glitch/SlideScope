import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const outputDir = join(root, 'artifacts');
const outputFile = join(outputDir, 'stage2-audit-template.md');

mkdirSync(outputDir, { recursive: true });

const sections = [
  {
    title: 'Slides edit transaction review',
    checks: [
      'Drag no longer creates visible save/undo churn mid-move',
      'Resize no longer creates visible save/undo churn mid-resize',
      'Keyboard nudge batches into sane commit behavior',
      'Inspector text fields use draft/commit behavior instead of per-keystroke commit',
    ],
  },
  {
    title: 'Geometry save/reload review',
    checks: [
      'Text geometry survives save/reload',
      'Image frame, crop, focal, radius, and opacity survive save/reload',
      'Shape fill, stroke, radius, opacity, and shadow survive save/reload',
      'Shell-aware snapping matches the rendered slide structure',
    ],
  },
  {
    title: 'Ownership boundary review',
    checks: [
      'Shell-owned objects can be inspected in Slides',
      'Shell-owned objects cannot be deleted, duplicated, grouped, or nudged from Slides',
      'Mixed local/inherited selection remains understandable',
      'Inspector shows shell/local counts and override visibility',
    ],
  },
  {
    title: 'Compare trustworthiness review',
    checks: [
      'Compare pair stays stable across workspace changes',
      'Compare does not silently compare the same slide on both sides when only one slide exists',
      'Preferred sibling fallback feels reasonable',
      'Incomplete compare state is honest and readable',
    ],
  },
  {
    title: 'Export trustworthiness review',
    checks: [
      'Export object list matches the saved slide',
      'Export X/Y/W/H matches the saved slide',
      'Token bindings report effective status honestly',
      'Shell overrides are reported honestly',
      'Export preview is readable enough to use as a rebuild reference',
    ],
  },
];

const lines = [
  '# Stage 2 Audit Template',
  '',
  '## Audit record',
  '',
  '- Build under review:',
  '- Reviewer:',
  '- Date:',
  '- Sample project used:',
  '',
  '## Stage 2 audit sections',
  '',
];

for (const section of sections) {
  lines.push(`### ${section.title}`);
  lines.push('');
  lines.push('- Result: pass / fail / incomplete');
  lines.push('- Notes:');
  lines.push('');
  for (const check of section.checks) {
    lines.push(`- [ ] ${check}`);
  }
  lines.push('');
}

lines.push('## Overall result');
lines.push('');
lines.push('- Overall result: pass / fail / incomplete');
lines.push('- Blocking issues:');
lines.push('- Follow-up phase needed:');
lines.push('');

writeFileSync(outputFile, `${lines.join('\n')}\n`, 'utf8');
console.log(`Prepared Stage 2 audit template at ${outputFile}`);
