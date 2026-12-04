import {readFile,lstat} from 'node:fs/promises';
import {resolve,join,sep} from 'node:path';
import {createHash} from 'node:crypto';

export const releaseHash = bytes => createHash('sha256').update(bytes).digest('hex');

export async function readVerifiedRelease(directory) {
  const root = resolve(directory);
  const manifest = JSON.parse(await readFile(join(root,'release-manifest.json'),'utf8'));
  if (manifest.schema !== 1 || manifest.product !== 'Agentic-Galhub' || manifest.developmentBuild || !Array.isArray(manifest.files)) throw Error('Expected a distributable Agentic-Galhub release');
  const paths = new Set();
  for (const file of manifest.files) {
    const name = file.path;
    if (typeof name !== 'string' || !name || /[\\:]|^\/|(^|\/)\.\.?($|\/)/.test(name) || paths.has(name.toLowerCase())) throw Error('Invalid release path');
    paths.add(name.toLowerCase());
    const target = resolve(root,name);
    if (!target.startsWith(root+sep) || !(await lstat(target)).isFile()) throw Error('Invalid release file');
    let parent = root;
    for (const segment of name.split('/')) {
      parent = join(parent,segment);
      if ((await lstat(parent)).isSymbolicLink()) throw Error('Linked release input refused');
    }
    const bytes = await readFile(target);
    if (bytes.length !== file.bytes || releaseHash(bytes) !== file.sha256) throw Error('Release hash mismatch for '+name);
  }
  if (releaseHash(JSON.stringify(manifest.files)) !== manifest.buildId) throw Error('Release build ID mismatch');
  return manifest;
}
