import test from 'node:test';
import {mkdir,readFile,writeFile,access,rm} from 'node:fs/promises';
import {resolve,join,dirname} from 'node:path';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {releaseHash,readVerifiedRelease} from '../scripts/release-manifest.mjs';
test('Windows delta updater verifies, atomically switches, preserves data and removes obsolete files', {skip:process.platform !== 'win32'}, async t => {
const root=resolve('.tmp/release-update-test-'+Date.now()),install=join(root,'安装'),update=join(root,'差分'),data=join(root,'数据');
t.after(async()=>{assert(root.startsWith(resolve('.tmp')+'\\release-update-test-'));await rm(root,{recursive:true,force:true});});
const common='\uFEFF'+await readFile('release/windows/Common.ps1','utf8'),updater='\uFEFF'+await readFile('release/windows/Update.ps1','utf8');
async function put(path,content){await mkdir(dirname(path),{recursive:true});await writeFile(path,content);}
const shared={'windows/Common.ps1':common,'windows/Start.ps1':'','Start.cmd':'','Stop.cmd':''};
async function release(path,version,files){const entries=[];for(const [name,content] of Object.entries(files)){await put(join(path,name),content);entries.push({path:name,bytes:Buffer.byteLength(content),sha256:releaseHash(content)});}const m={schema:1,product:'Agentic-Galhub',developmentBuild:false,version,files:entries,buildId:releaseHash(JSON.stringify(entries))};await put(join(path,'release-manifest.json'),JSON.stringify(m));return m;}
const basePath=join(install,'versions/base');
const legacyConfig=join(basePath,'app/.runtime/fixed-media/local.json');
await put(legacyConfig,JSON.stringify({modelDirs:['old-library']}));
const old=await release(basePath,'0.1',{...shared,'app/change.txt':'old','app/delete.txt':'remove'});
const nextPath=join(root,'target');const next=await release(nextPath,'0.2',{...shared,'app/change.txt':'new','app/add.txt':'added'});
const pointer=JSON.stringify({versionPath:'versions/base',dataRoot:data,version:'0.1'});await put(join(install,'current.json'),pointer);await put(join(data,'marker.txt'),'preserve');
const changed=next.files.filter(f=>old.files.find(o=>o.path===f.path)?.sha256!==f.sha256);
const delta={schema:1,product:'Agentic-Galhub-update',baseVersion:old.version,targetVersion:next.version,baseBuildId:old.buildId,targetBuildId:next.buildId,targetManifestSha256:releaseHash(await readFile(join(nextPath,'release-manifest.json'))),changed,removed:['app/delete.txt']};
for(const f of changed)await put(join(update,'payload',f.path),await readFile(join(nextPath,f.path)));
await put(join(update,'update-manifest.json'),JSON.stringify(delta));await put(join(update,'target-manifest.json'),await readFile(join(nextPath,'release-manifest.json')));await put(join(update,'windows/Update.ps1'),updater);await put(join(update,'windows/Common.ps1'),common);
const run=()=>execFileSync('C:/Windows/System32/WindowsPowerShell/v1.0/powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-File',join(update,'windows/Update.ps1'),'-InstallRoot',install,'-NoLaunch'],{stdio:'pipe',windowsHide:true});
await put(join(update,'payload/app/change.txt'),'bad');assert.throws(run);assert.equal(await readFile(join(install,'current.json'),'utf8'),pointer);await put(join(update,'payload/app/change.txt'),'new');
run();const current=JSON.parse(await readFile(join(install,'current.json'),'utf8'));const installed=join(install,current.versionPath);assert.equal((await readVerifiedRelease(installed)).buildId,next.buildId);await assert.rejects(access(join(installed,'app/delete.txt')));assert.equal(await readFile(join(data,'marker.txt'),'utf8'),'preserve');run();
assert.equal(join(install,current.legacyMediaPath,'local.json'),legacyConfig);
assert.deepEqual(JSON.parse(await readFile(legacyConfig,'utf8')).modelDirs,['old-library']);
});
