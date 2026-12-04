import {parentPort,workerData} from 'node:worker_threads';
import {writeFile} from 'node:fs/promises';
import {compileWebgal} from './webgal-runtime.mjs';
import {webgalZip} from './webgal-export.mjs';
import {hash} from './util.mjs';

try {
  parentPort.postMessage({phase:'compile'});
  const build=await compileWebgal(workerData.project);
  parentPort.postMessage({phase:'archive'});
  const bytes=webgalZip(build.files);
  await writeFile(workerData.output,bytes,{mode:0o600});
  parentPort.postMessage({phase:'complete',manifest:build.manifest,bytes:bytes.length,sha256:hash(bytes)});
} catch(error) { parentPort.postMessage({phase:'failed',error:error.message}); }
