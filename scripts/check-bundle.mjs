// Fails the build when a shipped file contains a server credential, a server-only variable name or a plain-HTTP URL.
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { findExposures, insecureUrls } from '../data-protection.js';

const root = new URL('../dist/', import.meta.url);
async function* files(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* files(path);
    else if (/\.(js|html|css|json|txt|svg|webmanifest)$/.test(entry.name)) yield path;
  }
}
const problems = [];
let count = 0;
for await (const path of files(root.pathname.replace(/^\/([A-Za-z]:)/, '$1'))) {
  count++;
  const text = await readFile(path, 'utf8');
  for (const issue of findExposures(text)) problems.push(`${path}: ${issue}`);
  for (const url of insecureUrls(text)) problems.push(`${path}: insecure URL ${url}`);
}
if (!count) { console.error('No built files found. Run the build first.'); process.exit(1); }
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
console.log(`Bundle check passed for ${count} shipped files.`);
