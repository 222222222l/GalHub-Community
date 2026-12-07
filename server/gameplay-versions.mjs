import {readFile, readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {assert, hash} from './util.mjs';
import {checkGameplay} from './gameplay-modules.mjs';
import {readGameplayPlayer} from './gameplay-players.mjs';

// Only built-in packages may supply historical players or server validators.
export function createGameplayVersions() {
  const archives = new Map(), validators = new Map();
  async function read(folder, manifest, builtin) {
    const pkg = {manifest, declarative: true, ...await readGameplayPlayer(folder, manifest)};
    if (!builtin) return pkg;
    const file = join(folder, 'validate.mjs');
    const source = await readFile(file, 'utf8').catch(error => {
      if (error.code !== 'ENOENT') throw error;
    });
    if (source !== undefined) {
      pkg.validatorHash = hash(source.replace(/\r\n/g, '\n'));
      const {default: validate} = await import(pathToFileURL(file).href);
      assert(typeof validate === 'function', '玩法参数校验入口无效');
      validators.set(manifest.id + '@' + manifest.version, validate);
    }
    return pkg;
  }
  return {
    async index(folder, manifest, builtin) {
      const current = await read(folder, manifest, builtin);
      if (!builtin) return current;
      const directory = join(folder, 'versions');
      const entries = await readdir(directory, {withFileTypes:true}).catch(error => {
        if (error.code !== 'ENOENT') throw error;
        return [];
      });
      const history = new Map();
      for (const entry of entries) {
        if (!entry.isDirectory() || !/^\d+\.\d+\.\d+$/.test(entry.name)) continue;
        const path = join(directory, entry.name);
        const old = JSON.parse(await readFile(join(path, 'manifest.json'), 'utf8'));
        assert(old.id === manifest.id && old.version === entry.name && old.version !== manifest.version &&
          old.format === 'gameplay/v1', '历史玩法清单与目录不符');
        old.capabilities.forEach(checkGameplay);
        history.set(old.version, await read(path, old, true));
      }
      archives.set(manifest.id, history);
      return current;
    },
    available(current) {
      const archived=archives.get(current?.manifest.id);
      return archived?.size ? [current,...archived.values()] : [];
    },
    name(current, version) {
      return current?.manifest.version === version ? current.manifest.name : archives.get(current?.manifest.id)?.get(version)?.manifest.name;
    },
    trusted(current, snapshot) {
      if (!current?.declarative || !snapshot?.manifest || current.manifest.version === snapshot.manifest.version) return current;
      return archives.get(current.manifest.id)?.get(snapshot.manifest.version);
    },
    compatible(pkg, latest) {
      if (!pkg?.manifest || pkg.manifest.version !== latest?.manifest.version) return [];
      return [...(archives.get(pkg.manifest.id)?.values() || [])];
    },
    validate(id, version, params) {
      try { validators.get(id + '@' + version)?.(params); }
      catch (error) { assert(false, '玩法配置无效：' + error.message); }
    }
  };
}
