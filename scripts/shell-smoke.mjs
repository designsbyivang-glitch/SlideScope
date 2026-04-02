import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const root = process.cwd();
const distAssets = join(root, 'dist', 'assets');
assert.ok(existsSync(distAssets), 'dist/assets was not found. Run the build before shell smoke validation.');

const cssFile = readdirSync(distAssets).find((entry) => entry.endsWith('.css'));
assert.ok(cssFile, 'No built CSS asset found in dist/assets.');
const builtCss = readFileSync(join(distAssets, cssFile), 'utf8');
for (const selector of ['.app-shell', '.top-bar', '.left-rail', '.context-pane', '.center-workspace', '.inspector-pane', '.pane-resizer']) {
  assert.match(builtCss, new RegExp(selector.replace('.', '\\.')), `Built CSS is missing required shell selector: ${selector}`);
}

const appShellSource = readFileSync(join(root, 'src/app/AppShell.tsx'), 'utf8');
for (const workspace of ['overview', 'slides', 'shells', 'theme', 'compare', 'diagnostics', 'export']) {
  assert.match(appShellSource, new RegExp(`'${workspace}'`), `App shell source is missing workspace contract entry: ${workspace}`);
}

const mainSource = readFileSync(join(root, 'src/main.tsx'), 'utf8');
for (const styleImport of ["./styles/shell.css", "./styles/pane-content.css"]) {
  assert.match(mainSource, new RegExp(styleImport.replace('.', '\\.')), `Main entrypoint is missing stylesheet import: ${styleImport}`);
}

console.log('Shell smoke passed. Verified built shell selectors, workspace contract entries, and stylesheet imports.');
