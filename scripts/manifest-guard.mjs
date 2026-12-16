// Fails the build if the production manifest grows anything that makes the
// extension detectable by linkedin.com or asks for more than it needs.
// Run after `wxt build`; never on a dev build (dev adds tabs/scripting).
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const outDir = process.argv[2] ?? '.output/chrome-mv3';
const manifest = JSON.parse(readFileSync(join(outDir, 'manifest.json'), 'utf8'));

const EXPECTED_PERMISSIONS = ['sidePanel', 'storage'];
const EXPECTED_HOSTS = ['https://www.linkedin.com/*'];
const FORBIDDEN_KEYS = [
  'web_accessible_resources',
  'externally_connectable',
  'content_security_policy',
  'optional_permissions',
  'optional_host_permissions',
];

const errors = [];
const same = (a = [], b = []) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());

if (manifest.manifest_version !== 3) errors.push('manifest_version must be 3');
if (!same(manifest.permissions, EXPECTED_PERMISSIONS))
  errors.push(`permissions must be exactly ${EXPECTED_PERMISSIONS}, got ${manifest.permissions}`);
if (!same(manifest.host_permissions, EXPECTED_HOSTS))
  errors.push(
    `host_permissions must be exactly ${EXPECTED_HOSTS}, got ${manifest.host_permissions}`,
  );
for (const key of FORBIDDEN_KEYS) if (key in manifest) errors.push(`forbidden key: ${key}`);

const scripts = manifest.content_scripts ?? [];
if (scripts.length !== 1) errors.push(`expected exactly 1 content script, got ${scripts.length}`);
for (const cs of scripts) {
  if (cs.css?.length) errors.push('content scripts must not inject CSS into linkedin.com');
  if (cs.world && cs.world !== 'ISOLATED')
    errors.push(`content script world must be ISOLATED, got ${cs.world}`);
  if (!same(cs.matches, EXPECTED_HOSTS))
    errors.push(`content script matches must be ${EXPECTED_HOSTS}`);
}

const cssInContent = readdirSync(join(outDir, 'content-scripts')).filter((f) => f.endsWith('.css'));
if (cssInContent.length) errors.push(`content script bundle contains CSS: ${cssInContent}`);

if (errors.length) {
  console.error('Manifest guard failed:\n- ' + errors.join('\n- '));
  process.exit(1);
}
console.log('Manifest guard passed.');
