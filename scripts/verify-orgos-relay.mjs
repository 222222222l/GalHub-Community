import { execFileSync } from 'node:child_process';
import { accessSync, mkdtempSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

// Integration check only. The Foundation checkout owns the case and the browser verifier.
const galhub = fileURLToPath(new URL('../', import.meta.url));
const { values } = parseArgs({
  options: {
    foundation: { type: 'string' },
    assets: { type: 'string' },
    'asset-rights': { type: 'string' },
    help: { type: 'boolean' }
  }
});
if (values.help || !values.foundation) {
  console.log('npm run verify:orgos-relay -- --foundation <OrgOS checkout> [--assets <PNG/WAV directory> --asset-rights <provenance>]');
  process.exit(values.help ? 0 : 1);
}
if (Boolean(values.assets) !== Boolean(values['asset-rights'])) throw new Error('Supply --assets and --asset-rights together.');
const foundation = resolve(values.foundation);
const verifier = join(foundation, 'demos', 'galhub');
for (const name of ['export.mjs', 'replay.mjs']) accessSync(join(verifier, name));
const sha = execFileSync('git', ['-C', galhub, 'rev-parse', 'HEAD'], {encoding: 'utf8'}).trim();
const archive = join(foundation, '.orgos-local');
mkdirSync(archive, {recursive: true});
const out = mkdtempSync(join(archive, 'galhub-relay-' + sha.slice(0, 8) + '-'));
console.log('Galhub ' + sha + '\nEvidence directory: ' + out);
const run = (script, args) => execFileSync(process.execPath, [join(verifier, script), ...args],
  {cwd: foundation, stdio: 'inherit', windowsHide: true});
const media = values.assets ? ['--assets', resolve(values.assets), '--asset-rights', values['asset-rights']] : [];
run('export.mjs', ['--source', galhub, '--revision', sha, '--out', out, ...media]);
run('replay.mjs', ['--before', join(out, 'before.html'), '--after', join(out, 'after.html'), '--out-dir', out, '--check']);
