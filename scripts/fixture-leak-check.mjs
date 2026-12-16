// Fails if anything that looks like real LinkedIn data or markup is committed.
// Test data must be synthetic: see test/fixtures/README.md.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOTS = ['src', 'test', 'e2e', 'docs'];
const allowlist = new Set(JSON.parse(readFileSync('test/fixtures/allowlist.json', 'utf8')).allowed);

const RULES = [
  { name: 'LinkedIn CDN URL', re: /licdn\.com/g },
  { name: 'real-looking member id', re: /ACoA[A-Za-z0-9_-]{20,}/g },
  { name: 'real-looking invitation/entity id', re: /urn:li:[a-zA-Z_]+:\d{12,}/g },
  {
    name: 'profile URL outside the synthetic test- namespace',
    re: /linkedin\.com\/in\/(?!test-|<)[A-Za-z0-9%_-]+/g,
  },
];

const files = [];
const walk = (dir) => {
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return;
  }
  for (const name of entries) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(ts|tsx|js|mjs|json|html|md)$/.test(name)) files.push(p);
  }
};
ROOTS.forEach(walk);

const hits = [];
for (const file of files) {
  const text = readFileSync(file, 'utf8');
  for (const { name, re } of RULES) {
    for (const m of text.matchAll(re)) {
      if (!allowlist.has(m[0])) hits.push(`${relative('.', file)}: ${name}: ${m[0].slice(0, 60)}`);
    }
  }
}

if (hits.length) {
  console.error('Possible real LinkedIn data in the repo:\n- ' + hits.join('\n- '));
  process.exit(1);
}
console.log(`Fixture leak check passed (${files.length} files).`);
