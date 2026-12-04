import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createApp} from '../server/index.mjs';
import {createProject,addManualTurn} from '../server/engine.mjs';
import {permitted,editorWorkflow} from '../server/auth.mjs';

async function fixture(t){
 const root=await mkdtemp(join(tmpdir(),'gal-access-'));let app,base;
 async function start(){app=await createApp({dataDir:root,seedExample:false});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+app.server.address().port;}
 async function stop(){app.queue.stop();app.server.closeAllConnections();await new Promise(r=>app.server.close(r));}
 await start();t.after(async()=>{await stop();await rm(root,{recursive:true,force:true});});
 const request=(path,method='GET',body,headers={})=>fetch(base+path,{method,redirect:'manual',headers:{'Content-Type':'application/json',...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});
 async function login(secret,extra={}){const r=await request('/api/auth/login','POST',{token:secret},extra);assert.equal(r.status,200);const cookie=r.headers.get('set-cookie');const me=await(await request('/api/auth/me','GET',undefined,{Cookie:cookie.split(';')[0]})).json();return {Cookie:cookie.split(';')[0],'X-Studio-Token':me.token,cookie,me};}
 const initial=(await readFile(join(root,'initial-admin-token.txt'),'utf8')).trim();
 return {root,request,login,initial,get app(){return app;},async restart(){await stop();await start();}};
}

test('anonymous cannot read source, bootstrap, assets, projects, jobs or backups, even over loopback',async t=>{
 const f=await fixture(t);
 for(const path of ['/api/bootstrap','/api/assets','/api/jobs','/api/fonts','/api/viewer/projects','/app.mjs','/theme.css','/vendor/anime25/index.html','/assets/'+'a'.repeat(64)+'.png','/.data/access.json','/.git/config'])assert.equal((await f.request(path)).status,401,path);
 assert.equal((await f.request('/')).headers.get('location'),'/login');
 for(const path of ['/login','/login.mjs','/auth.css']){const r=await f.request(path);assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');}
 assert.equal((await f.request('/api/projects','POST',{})).status,401);
 assert.equal((await f.request('/api/auth/login','POST',{token:f.initial},{Origin:'https://attacker.invalid'})).status,403);
 assert.equal((await f.request('/api/auth/login','POST',{token:f.initial},{'Sec-Fetch-Site':'cross-site'})).status,403);
 assert.equal((await f.request('/api/auth/login','POST',{token:'x'.repeat(3000)})).status,413);
 const admin=await f.login(f.initial,{'X-Forwarded-Proto':'https'});assert.match(admin.cookie,/HttpOnly/);assert.match(admin.cookie,/SameSite=Strict/);assert.match(admin.cookie,/Secure/);
 assert.equal((await f.request('/api/auth/tokens','POST',{name:'x',role:'viewer'},{Cookie:admin.Cookie})).status,403);
 assert.equal((await f.request('/api/auth/tokens','POST',{name:'x',role:'viewer'},{...admin,Origin:'https://attacker.invalid'})).status,403);
 const disk=await readFile(join(f.root,'access.json'),'utf8');assert.ok(!disk.includes(f.initial));
 // POSIX reports the 0600 request verbatim; Windows only models a read-only bit, so chmod(0600) reads back as 0666 there.
 const modes=[await stat(join(f.root,'access.json')),await stat(join(f.root,'initial-admin-token.txt'))].map(s=>s.mode&0o777);
 if(process.platform==='win32')assert.deepEqual(modes,[0o666,0o666],'credential files are writable but never marked read-only on Windows');
 else assert.deepEqual(modes,[0o600,0o600]);
});

test('roles protect APIs and editor workflow data; viewer plays without gaining authoring access',async t=>{
 const f=await fixture(t),admin=await f.login(f.initial);
 const issue=async(role,days=30)=>{const r=await f.request('/api/auth/tokens','POST',{name:role,role,days},admin);assert.equal(r.status,201);return r.json();};
 const editorToken=await issue('editor'),viewerToken=await issue('viewer'),editor=await f.login(editorToken.token),viewer=await f.login(viewerToken.token);
 let p=await createProject(f.app.store,{title:'访问测试',premise:'fixture',characters:[]});p=await addManualTurn(f.app.store,p.id,{revision:p.revision,sessionId:p.sessions[0].id,scene:{title:'开场',location:'站台',lines:[{speaker:'narrator',text:'可以播放。'}],choices:[],ending:'完',stateDelta:{},media:{}}});
 for(const h of [editor,viewer])for(const [path,method,body] of [['/api/settings','PUT',{baseUrl:'https://attacker.invalid'}],['/api/auth/tokens','GET'],['/api/auth/tokens','POST',{role:'admin',name:'escalate'}],['/api/workflows','POST',{}],['/api/workflows/builtin-qwen-image21-ui/config','GET'],['/access','GET']])assert.equal((await f.request(path,method,body,h)).status,403,path);
 const boot=await(await f.request('/api/bootstrap','GET',undefined,editor)).json();assert.equal(boot.access.role,'editor');assert.ok(!boot.settings.baseUrl);assert.ok(!boot.settings.piCli);assert.ok(!boot.storage.path);assert.ok(!boot.pi);assert.ok(boot.workflows.length);assert.ok(boot.workflows.every(w=>!w.graph&&!w.lora&&w.bindings.every(b=>!b.node)));
 for(const path of ['/api/bootstrap','/api/projects/'+p.id,'/api/projects/'+p.id+'/export-package','/api/projects/'+p.id+'/backup','/api/projects/'+p.id+'/export','/api/assets','/api/jobs','/app.mjs','/access.mjs'])assert.equal((await f.request(path,'GET',undefined,viewer)).status,403,path);
 for(const action of ['manual','media','advance','compose','live2d-generate','worldbook/generate','manage'])assert.equal((await f.request('/api/projects/'+p.id+'/'+action,'POST',{},viewer)).status,403,action);
 assert.equal((await f.request('/api/auth/tokens','POST',{name:'csrf',role:'viewer'},{...admin,'X-Studio-Token':viewer['X-Studio-Token']})).status,403);
 const projects=await(await f.request('/api/viewer/projects','GET',undefined,viewer)).json();assert.deepEqual(Object.keys(projects.projects[0]).sort(),['id','sessions','title']);
 const page=await f.request('/api/viewer/play/'+p.id,'GET',undefined,viewer);assert.equal(page.status,200);assert.match(await page.text(),/可以播放/);assert.match(page.headers.get('content-security-policy'),/connect-src 'none'/);
 assert.equal((await f.request('/','GET',undefined,viewer)).headers.get('location'),'/viewer');
 const created=await f.request('/api/projects','POST',{title:'编辑者新作品',premise:'test',characters:[]},editor);assert.equal(created.status,201);
 assert.equal((await f.request('/api/projects/'+p.id+'/backup','GET',undefined,editor)).status,200);
 assert.equal((await f.request('/api/projects/'+p.id+'/advance','GET',undefined,admin)).status,405);
 const list=await(await f.request('/api/auth/tokens','GET',undefined,admin)).json();assert.ok(list.tokens.every(t=>!t.hash&&!t.token));
 assert.equal((await f.request('/api/auth/tokens/'+viewerToken.credential.id,'DELETE',undefined,admin)).status,200);
 assert.equal((await f.request('/api/auth/me','GET',undefined,viewer)).status,401);
 assert.equal((await f.request('/api/auth/login','POST',{token:viewerToken.token})).status,401);
 assert.equal((await f.request('/api/auth/logout','POST',{},editor)).status,200);assert.equal((await f.request('/api/bootstrap','GET',undefined,editor)).status,401);
 await f.restart();assert.equal((await f.request('/api/bootstrap','GET',undefined,admin)).status,401);await f.login(f.initial);assert.equal((await f.request('/api/auth/login','POST',{token:viewerToken.token})).status,401);
});

test('token expiry, login throttling and last administrator survive concurrent operations',async t=>{
 const f=await fixture(t),admin=await f.login(f.initial),id=admin.me.tokenId;
 assert.equal((await f.request('/api/auth/tokens/'+id,'DELETE',undefined,admin)).status,409);
 for(const body of [{name:'x',role:'owner'},{name:'x',role:'viewer',days:-1},{name:'',role:'viewer'}])assert.equal((await f.request('/api/auth/tokens','POST',body,admin)).status,400);
 const second=await(await f.request('/api/auth/tokens','POST',{name:'second',role:'admin',days:0},admin)).json();
 const results=await Promise.all([id,second.credential.id].map(id=>f.request('/api/auth/tokens/'+id,'DELETE',undefined,admin)));assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
 const remaining=(await f.app.store.readJson(join(f.root,'access.json'))).tokens.find(t=>!t.revokedAt&&t.role==='admin');const secret=remaining.id===id?f.initial:second.token;const logged=await f.login(secret);
 const viewer=await(await f.request('/api/auth/tokens','POST',{name:'expires',role:'viewer',days:1},logged)).json();await f.login(viewer.token);
 const data=await f.app.store.readJson(join(f.root,'access.json'));data.tokens.find(t=>t.id===viewer.credential.id).expiresAt=new Date(0).toISOString();await f.app.store.atomic(join(f.root,'access.json'),data);await f.restart();
 assert.equal((await f.request('/api/auth/login','POST',{token:viewer.token})).status,401);
 for(let i=0;i<14;i++)assert.equal((await f.request('/api/auth/login','POST',{token:'invalid'})).status,401);
 assert.equal((await f.request('/api/auth/login','POST',{token:secret})).status,429);
});

test('role allowlist fails closed for new write APIs and workflow projection retains explicit canvas',()=>{
 assert.equal(permitted('editor','/api/new-admin-api','POST'),false);assert.equal(permitted('viewer','/api/projects/p/compose','GET'),false);assert.equal(permitted('editor','/api/settings','PATCH'),false);
 const w=editorWorkflow({id:'x',name:'safe',kind:'background',graph:{secretNode:{class_type:'Internal',inputs:{width:1024}}},bindings:[{node:'secretNode',input:'x',source:'prompt'}],controls:[{node:'secretNode',input:'width',type:'number',min:256,max:2048,step:32}]});assert.equal(w.controls[0].value,1024);assert.ok(!JSON.stringify(w).includes('secretNode'));assert.ok(!JSON.stringify(w).includes('Internal'));
});


test('sessions expire after twelve hours and replacement login invalidates the old cookie',async t=>{
 const f=await fixture(t),first=await f.login(f.initial);
 const second=await f.login(f.initial,{Cookie:first.Cookie});
 assert.equal((await f.request('/api/auth/me','GET',undefined,first)).status,401);
 assert.equal((await f.request('/api/auth/me','GET',undefined,second)).status,200);
 const clock=Date.now;
 try{const later=clock()+12*60*60*1000+1;Date.now=()=>later;assert.equal((await f.request('/api/auth/me','GET',undefined,second)).status,401);}
 finally{Date.now=clock;}
 assert.equal((await f.request('/api/auth/login','POST',null)).status,401);
});
