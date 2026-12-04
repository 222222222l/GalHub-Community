import {exportProjectPackage,inspectProjectPackage} from '../server/project-package.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {cp, mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createApp} from '../server/index.mjs';
import {Store} from '../server/store.mjs';
import {addManualTurn, createProject} from '../server/engine.mjs';
import {createPlugins} from '../server/plugins.mjs';
import {createStudioTools} from '../server/studio-tools.mjs';
import {cropRgba, decodeRgbaPng, encodeRgbaPng} from '../server/png-alpha.mjs';
import {hash} from '../server/util.mjs';

const id = 'native-portrait-crop';
const bundle = fileURLToPath(new URL('../resources/plugins/native-portrait-crop/', import.meta.url));
const manifest = JSON.parse(await readFile(join(bundle, 'manifest.json'), 'utf8'));
const pluginPath = '/api/plugins/' + id;
const capability = 'portrait.crop';
const toolName = 'game_portrait_crop';
const temporary = async t => {
  const root = await mkdtemp(join(tmpdir(), 'gal-plugins-'));
  t.after(() => rm(root, {recursive: true, force: true}));
  return root;
};

test('trusted catalog isolates broken packages, rejects engine and name/capability conflicts, repairs a damaged installation', async t => {
  const root = await temporary(t), store = new Store(root);
  await store.init();
  const directory = join(root, 'catalog');
  for (const [packageId, overrides] of Object.entries({
    [id]: {}, incompatible: {engineApiVersion: 999},
    duplicate: {name: '另一个插件'}, namesake: {capabilities: [{...manifest.capabilities[0], id: 'other'}]},
    broken: {}, missing: {}
  })) {
    const folder = join(directory, packageId);
    await cp(bundle, folder, {recursive: true});
    await writeFile(join(folder, 'manifest.json'), packageId === 'broken' ? '{' : JSON.stringify({...manifest, ...overrides, id: packageId}));
  }
  await rm(join(directory, 'missing', manifest.entry));
  let plugins = await createPlugins(store, {directory});
  for (const bad of ['broken', 'missing']) {
    await assert.rejects(plugins.change(bad, true), /修复发行包/);
    assert.match(plugins.describe([], true).plugins.find(p => p.id === bad).error, new RegExp(bad));
  }
  await assert.rejects(plugins.change('incompatible', true), /版本不兼容/);
  await Promise.all([plugins.change(id, true), plugins.change(id, true)]);
  for (const duplicate of ['duplicate', 'namesake']) await assert.rejects(plugins.change(duplicate, true), /冲突/);
  assert.deepEqual(plugins.readyCapabilities().map(c => c.id), [capability]);
  const installed = join(root, 'plugins', 'installed.json');
  const snapshot = JSON.parse(await readFile(installed, 'utf8'));
  snapshot[id].source = '';
  await store.atomic(installed, snapshot);
  plugins = await createPlugins(store, {directory});
  assert.deepEqual(plugins.readyCapabilities(), []);
  assert.match(plugins.describe([], true).plugins.find(p => p.id === id).error, /重新安装/);
  await plugins.change(id, true);
  assert.equal(plugins.readyCapabilities()[0].id, capability);
  await Promise.all([plugins.change(id, false), plugins.change(id, false)]);
  assert.deepEqual(JSON.parse(await readFile(installed, 'utf8')), {});
  await writeFile(installed, '{');
  plugins = await createPlugins(store, {directory});
  assert.deepEqual(plugins.readyCapabilities(), []);
  assert.match(plugins.describe([], true).plugins.find(p => p.id === id).error, /安装记录损坏/);
  await plugins.change(id, true);
  assert.equal((await createPlugins(store, {directory})).readyCapabilities()[0].id, capability);
});

test('migration enables the old built-in once and leaves fresh preconfigured workspaces empty', async t => {
  const root = await temporary(t);
  const old = new Store(join(root, 'old'));
  await old.init();
  await old.put('workflows', {id: 'old-builtin'});
  let plugins = await createPlugins(old, {legacySettings: {builtinWorkflowsInitialized: true}});
  assert.equal(plugins.readyCapabilities()[0].id, capability);
  await plugins.change(id, false);
  plugins = await createPlugins(old, {legacySettings: {builtinWorkflowsInitialized: true}});
  assert.deepEqual(plugins.readyCapabilities(), []);
  const fresh = join(root, 'preview');
  await mkdir(fresh);
  await writeFile(join(fresh, 'settings.json'), JSON.stringify({provider: 'demo', comfy: {}}));
  const app = await createApp({dataDir: fresh, seedExample: false});
  assert.deepEqual(app.queue.plugins.readyCapabilities(), []);
  app.queue.stop();
});

test('HTTP, CLI and assistant share installed capability, crop job identity and project uninstall protection across restart', {timeout: 30000}, async t => {
  const root = await temporary(t);
  let app, base;
  async function start() {
    app = await createApp({dataDir: root, seedExample: false});
    await new Promise(resolve => app.server.listen(0, '127.0.0.1', resolve));
    base = 'http://127.0.0.1:' + app.server.address().port;
  }
  async function stop() {
    if (!app?.server.listening) return;
    app.queue.stop();
    await Promise.allSettled([...app.queue.runs.values()]);
    app.server.closeAllConnections();
    await new Promise(resolve => app.server.close(resolve));
  }
  const request = (path, method = 'GET', body, headers = {}) => fetch(base + path, {
    method, headers: {'Content-Type': 'application/json', ...headers}, body: body === undefined ? undefined : JSON.stringify(body)
  });
  async function login(secret) {
    const response = await request('/api/auth/login', 'POST', {token: secret});
    assert.equal(response.status, 200);
    const Cookie = response.headers.get('set-cookie').split(';')[0];
    const {token} = await (await request('/api/auth/me', 'GET', undefined, {Cookie})).json();
    return {Cookie, 'X-Studio-Token': token};
  }
  await start();
  t.after(stop);
  const tokenFile = join(root, 'initial-admin-token.txt');
  const secret = (await readFile(tokenFile, 'utf8')).trim();
  let admin = await login(secret);
  const editorToken = await (await request('/api/auth/tokens', 'POST', {name:'editor', role:'editor'}, admin)).json();
  const editor = await login(editorToken.token);
  const catalog = async (method = 'GET', headers = admin) => {
    const res = await request(method === 'GET' ? '/api/plugins' : pluginPath, method, undefined, headers);
    assert.equal(res.status, 200);
    return res.json();
  };
  const tools = async () => (await (await request('/api/studio-agent/info', 'GET', undefined, admin)).json()).tools;
  await app.queue.plugins.change('studio-assistant',true);
  const initial = await catalog('GET', editor);
  assert.equal(initial.canManage, false);
  assert.equal(initial.plugins.find(p=>p.id===id).status, 'not-installed');
  assert.equal(initial.plugins.find(p=>p.id===id).installed,false);
  const toggle = (body, headers = admin) => request(pluginPath+'/enabled','PUT',body,headers);
  assert.equal((await toggle({enabled:false})).status,409);
  assert.equal((await toggle({enabled:true},editor)).status,403);
  assert.equal((await toggle({enabled:true},{Cookie:admin.Cookie})).status,403);
  assert.equal((await toggle({enabled:'false'})).status,400);
  assert.equal((await toggle({enabled:false,bundle:'not accepted'})).status,400);
  assert.equal((await request(pluginPath, 'PUT', {}, editor)).status, 403);
  assert.equal((await request(pluginPath, 'PUT', {}, {Cookie:admin.Cookie})).status, 403);
  assert.equal((await request(pluginPath, 'PUT', {entry:'x'}, admin)).status, 400);
  assert.equal((await request(pluginPath, 'PUT', {version:'0.0.1'}, admin)).status, 409);
  assert.equal((await tools()).some(t => t.name === toolName), false);
  let p = await createProject(app.store, {title:'裁切', premise:'透明角色', characters:[{id:'lead', name:'主角'}]});
  p = await addManualTurn(app.store, p.id, {revision:p.revision, sessionId:p.sessions[0].id,
    scene:{title:'开场',location:'窗前',lines:[{speaker:'lead',text:'可以播放。'}],cast:[{characterId:'lead',position:'left'}],choices:[],ending:'完',stateDelta:{},media:{}}});
  const pixels = Buffer.alloc(32 * 32 * 4);
  for (let i=0; i<pixels.length; i+=4) pixels.set([i%241, i%131, 19, i%3===0 ? 0 : i%5===0 ? 128 : 255], i);
  const image = {width:32,height:32,pixels}, original = encodeRgbaPng(image), filename = hash(original) + '.png';
  await writeFile(join(root,'assets',filename), original);
  p = await app.store.get('projects',p.id);
  p.characters[0].designPortrait = {filename,mime:'image/png',url:'/assets/'+filename};
  await app.store.put('projects', p);
  const rect = {x:4,y:3,width:21,height:24};
  const args = {revision:p.revision,characterId:'lead',sourceFilename:filename,rect};
  const route = '/api/projects/'+p.id+'/character-crop';
  assert.equal((await request(route, 'POST', args, editor)).status, 409);
  const installed = (await catalog('PUT')).plugins.find(p=>p.id===id);
  assert.equal(installed.status,'ready');
  assert.equal(installed.installed,true);
  assert.equal(installed.enabled,true);
  assert.equal((await toggle({enabled:false,version:'0.0.1'})).status,409);
  const cap = installed.capabilities[0];
  assert.deepEqual(app.queue.plugins.readyCapabilities().find(c=>c.id===capability), cap);
  assert.deepEqual((await tools()).find(t => t.name === toolName).parameters, cap.parameters);
  const {stdout} = await promisify(execFile)(process.execPath, [fileURLToPath(new URL('../scripts/game-tools.mjs', import.meta.url)), 'list', '--url', base, '--token-file', tokenFile]);
  assert.equal(JSON.parse(stdout).find(t => t.name === toolName).capabilityId, capability);
  const execute = createStudioTools({store:app.store,queue:app.queue,getSettings:app.getSettings,projectId:p.id,scope:'project',role:'editor'});
  assert.deepEqual((await execute('game_inspect',{section:'help'})).capabilities.find(c=>c.id===capability),cap);

  const attach = app.queue.attach.bind(app.queue);
  const reached = Promise.withResolvers(), release = Promise.withResolvers();
  app.queue.attach = async job => { reached.resolve(); await release.promise; return attach(job); };
  try {
    const [res, assistant] = await Promise.all([request(route, 'POST', args, editor), execute(toolName,args)]);
    assert.equal(res.status,202);
    const receipt = await res.json();
    assert.equal(receipt.id,assistant.id);
    await reached.promise;
    const blocked=await request(pluginPath,'DELETE',{},admin);
    assert.equal(blocked.status,409);
    assert.deepEqual((await blocked.json()).pluginConflict.projects,[{id:p.id,title:p.title,archived:false}]);
    assert.equal((await catalog()).plugins.find(p=>p.id===id).status,'ready');
    assert.equal((await tools()).some(t => t.name === toolName),true);
    const switched = await toggle({enabled:false,version:manifest.version});
    assert.equal(switched.status,200);
    const disabled = (await switched.json()).plugins.find(p=>p.id===id);
    assert.equal(disabled.status,'disabled');
    assert.equal(disabled.installed,true);
    assert.equal(disabled.enabled,false);
    assert.equal(disabled.activeJobs,1);
    assert.equal(disabled.capabilities[0].ready,false);
    assert.equal((await tools()).some(tool => tool.name === toolName),false);
    assert.equal((await request(route,'POST',args,editor)).status,409);
    release.resolve();
    await app.queue.runs.get(receipt.id);
    const job = app.queue.jobs.get(receipt.id);
    assert.equal(job.status,'ready',job.error);
    assert.equal(job.attachment,'applied');
    assert.equal(job.plugin.version,manifest.version);
    const bytes = await readFile(join(root,'assets',job.asset.filename));
    assert.deepEqual(decodeRgbaPng(bytes),cropRgba(image,rect));
    assert.equal((await app.store.get('projects',p.id)).characters[0].portrait.filename,job.asset.filename);
    const oldId = 'old-running-crop';
    const oldJob = {...job,id:oldId,status:'running'};
    delete oldJob.plugin;
    await app.store.put('jobs',oldJob);
    await stop();
    await start();
    admin = await login(secret);
    assert.equal((await catalog()).plugins.find(p=>p.id===id).status,'disabled');
    assert.equal(app.queue.jobs.get(receipt.id).status,'ready');
    assert.equal(app.queue.jobs.get(oldId).status,'interrupted');
    assert.equal((await request(pluginPath,'DELETE',{},admin)).status,409);
    assert.equal((await request('/api/jobs/'+oldId+'/retry','POST',{},admin)).status,409);
    const playback = await request('/api/viewer/play/'+p.id,'GET',undefined,admin);
    assert.equal(playback.status,200);
    assert.ok((await playback.text()).includes(bytes.toString('base64')));
    assert.deepEqual(await readFile(join(root,'assets',filename)),original);
    assert.equal((await toggle({enabled:true})).status,200);
    const retried = await request('/api/jobs/'+oldId+'/retry','POST',{},admin);
    assert.equal(retried.status,200);
    assert.equal((await retried.json()).id,oldId);
    await app.queue.runs.get(oldId);
    assert.equal(app.queue.jobs.get(oldId).status,'ready');
    assert.equal(app.queue.jobs.get(oldId).asset.filename,job.asset.filename);
  } finally {
    release.resolve();
    await stop();
  }
});


test('workspace uninstall serializes with admissions and retains project ownership after archive and restart',async t=>{
  const store=new Store(await temporary(t));
  await store.init();
  const plugins=await createPlugins(store);
  const a=await createProject(store,{title:'使用方',premise:'历史',characters:[]});
  const b=await createProject(store,{title:'仅浏览',premise:'未使用',characters:[]});
  await plugins.change('live2d-studio',true);
  await assert.rejects(plugins.use(b.id,'live2d.author',()=>{throw Error('无效输入');}),/无效输入/);
  await plugins.change('live2d-studio',false);
  await plugins.change('live2d-studio',true);
  const entered=Promise.withResolvers(),finish=Promise.withResolvers();
  const use=plugins.use(a.id,'live2d.author',()=>{entered.resolve();return finish.promise;});
  const blocked=async (registry,archived)=>assert.rejects(registry.change('live2d-studio',false),error=>
    error.status===409 && JSON.stringify(error.pluginConflict.projects)===JSON.stringify([{id:a.id,title:a.title,archived}]));
  await entered.promise;
  try {
    await plugins.setEnabled('live2d-studio',false);
    await assert.rejects(plugins.use(b.id,'live2d.author',()=>assert.fail('new plugin execution')),/禁用/);
    await blocked(plugins,false);
  } finally { finish.resolve(); await use; }
  const saved=await store.get('projects',a.id);
  assert.equal(saved.revision,a.revision);
  const restored=await inspectProjectPackage(store,await exportProjectPackage(store,saved));
  assert.deepEqual(restored.project.usedPlugins,['live2d-studio']);
  assert.equal((await store.get('projects',b.id)).usedPlugins,undefined);
  await store.transaction(a.id,a.revision,p=>{p.archivedAt=new Date().toISOString();});
  const restarted=await createPlugins(store);
  await blocked(restarted,true);
  assert.equal(restarted.has('live2d.author'),false);
  await restarted.setEnabled('live2d-studio',true);
  assert.ok(restarted.has('live2d.author'));
});

test('legacy job, model and assistant records identify owners without requiring a project usage stamp',async t=>{
  const store=new Store(await temporary(t));
  await store.init();
  const registry=await createPlugins(store);
  const owner=await createProject(store,{title:'既有工程',premise:'历史',characters:[]});
  const unused=await createProject(store,{title:'浏览工程',premise:'未使用',characters:[]});
  await store.transaction(owner.id,undefined,p=>{p.live2dEvents=[{type:'live2d.saved'}];});
  await store.put('jobs',{id:'old-provider',projectId:owner.id,backend:'api',apiProfile:{protocol:'novelai-image'},status:'ready'});
  await store.put('jobs',{id:'old-enhanced',projectId:owner.id,enhancePrompt:true,status:'failed'});
  await store.put('jobs',{id:'old-crop',projectId:owner.id,target:'portrait-crop',status:'ready'});
  const chats=join(store.root,'studio-agent','chats');
  await mkdir(chats,{recursive:true});
  await store.atomic(join(chats,'used.json'),{projectId:owner.id,turns:[{}]});
  await store.atomic(join(chats,'empty.json'),{projectId:unused.id,turns:[]});
  for(const id of ['novelai','live2d-studio','prompt-enhancer','native-portrait-crop','studio-assistant']){
    await registry.change(id,true);
    await assert.rejects(registry.change(id,false),e=>e.status===409 && e.pluginConflict.projects.length===1 && e.pluginConflict.projects[0].id===owner.id);
  }
});

test('processor work holds its executable and a compatible workshop upgrade keeps occupied project nodes', async t => {
  const root=await temporary(t),store=new Store(root);
  await store.init();
  const directory=join(root,'catalog'),processorId='image-refinery',processorCapability='asset.image-edit';
  const source=fileURLToPath(new URL('../resources/plugins/image-refinery/',import.meta.url));
  const target=join(directory,processorId),manifestFile=join(target,'manifest.json');
  await cp(source,target,{recursive:true});
  const original=JSON.parse(await readFile(manifestFile,'utf8'));
  let plugins=await createPlugins(store,{directory});
  await plugins.change(processorId,true);
  const started=Promise.withResolvers(),finish=Promise.withResolvers();
  const operation=plugins.runProcessor(processorCapability,async()=>{started.resolve();await finish.promise;});
  await started.promise;
  try{
    await plugins.setEnabled(processorId,false);
    assert.equal(plugins.describe([],true).plugins[0].status,'disabled');
    assert.equal(plugins.describe([],true).plugins[0].activeJobs,1);
    assert.equal(plugins.webModule(processorId,'asset-refinery.mjs'),undefined);
    await assert.rejects(plugins.runProcessor(processorCapability,()=>assert.fail('new processor execution')),/禁用/);
    await assert.rejects(plugins.change(processorId,false),error=>error.status===409&&/处理中/.test(error.message));
  }finally{finish.resolve();await operation;}
  const assetEditNodes=[{id:'edit',pluginId:processorId,capabilityId:processorCapability,sourceAssetId:'portrait:'+'a'.repeat(64)+'.png'}];
  await store.put('projects',{id:'saved',title:'有效素材修改',archivedAt:'2026-11-23',assetEditNodes});
  const registryPath=join(root,'plugins','installed.json');
  await writeFile(manifestFile,JSON.stringify({...original,version:'1.1.0'}));
  plugins=await createPlugins(store,{directory});
  assert.equal(plugins.readyCapabilities().length,0);
  await plugins.change(processorId,true,'1.1.0');
  assert.equal(plugins.describe([],true).plugins[0].status,'disabled');
  await assert.rejects(plugins.change(processorId,false),error=>error.pluginConflict?.projects[0].archived);
  await plugins.setEnabled(processorId,true,'1.1.0');
  assert.equal(plugins.readyCapabilities()[0].version,'1.1.0');
  assert.deepEqual((await store.get('projects','saved')).assetEditNodes,assetEditNodes);
  await assert.rejects(plugins.change(processorId,false),error=>error.pluginConflict?.projects[0].archived);
  const snapshot=await readFile(registryPath);
  const incompatible={...original.capabilities[0],assetNode:{...original.capabilities[0].assetNode,inputs:['ui']}};
  await writeFile(manifestFile,JSON.stringify({...original,version:'2.0.0',capabilities:[incompatible]}));
  plugins=await createPlugins(store,{directory});
  await assert.rejects(plugins.change(processorId,true,'2.0.0'),error=>error.status===409&&error.pluginConflict?.projects[0].nodeIds.includes('edit'));
  assert.deepEqual(await readFile(registryPath),snapshot);
  assert.equal(plugins.webModule(processorId,'asset-refinery.mjs'),undefined);
});
