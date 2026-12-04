import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Store} from '../server/store.mjs';
import {createAuth} from '../server/auth.mjs';
import {createApp} from '../server/index.mjs';

function login(auth,token){let cookie;const req={headers:{},socket:{remoteAddress:'test'}},res={setHeader:(key,value)=>{cookie=value.split(';')[0];}};return auth.login(req,res,{token}).then(()=>({headers:{cookie},socket:req.socket}));}
test('production auth directory migrates existing tokens and stays independent of project data',async t=>{
  const root=await mkdtemp(join(tmpdir(),'gal-auth-migrate-'));t.after(()=>rm(root,{recursive:true,force:true}));
  const legacy=new Store(join(root,'old-data'));await legacy.init();const original=await createAuth(legacy);
  const secret=(await readFile(original.storage().adminTokenFile,'utf8')).trim();const viewer=await original.issue({role:'viewer',name:'viewer'});
  const durable=new Store(join(root,'config/auth'));const moved=await createAuth(durable,{legacyRoot:legacy.root});
  assert.equal((await readFile(moved.storage().adminTokenFile,'utf8')).trim(),secret);
  assert.equal(moved.list().length,2);await login(moved,secret);await login(moved,viewer.token);
  const restarted=await createAuth(durable,{legacyRoot:join(root,'different-data')});
  assert.equal((await readFile(restarted.storage().adminTokenFile,'utf8')).trim(),secret);await login(restarted,secret);
  assert.equal(restarted.list().find(t=>t.id===restarted.storage().primaryAdminId).expiresAt,null);
  assert.ok(!(await readFile(join(durable.root,'access.json'),'utf8')).includes(secret));
});
test('admin defaults to permanent, is saved locally, and only explicit rotation replaces primary token',async t=>{
  const root=await mkdtemp(join(tmpdir(),'gal-auth-rotate-'));t.after(()=>rm(root,{recursive:true,force:true}));const store=new Store(root);
  const auth=await createAuth(store),secret=(await readFile(auth.storage().adminTokenFile,'utf8')).trim();
  const admin=await auth.issue({role:'admin',name:'Other admin'});assert.equal(admin.credential.expiresAt,null);assert.equal((await readFile(admin.savedFile,'utf8')).trim(),admin.token);
  const viewer=await auth.issue({role:'viewer',name:'viewer'});assert.ok(viewer.credential.expiresAt);assert.ok(!viewer.savedFile);
  const oldSession=await login(auth,secret),otherSession=await login(auth,admin.token);
  await assert.rejects(auth.revoke(auth.storage().primaryAdminId),/手动轮换/);
  const previousId=auth.storage().primaryAdminId;
  const result=await auth.rotateAdmin(previousId);assert.notEqual(result.token,secret);assert.equal(result.credential.expiresAt,null);
  await assert.rejects(auth.rotateAdmin(previousId),/已被其他操作轮换/);
  assert.equal((await readFile(result.adminTokenFile,'utf8')).trim(),result.token);assert.equal(auth.current(oldSession),null);assert.ok(auth.current(otherSession));
  await assert.rejects(login(auth,secret),/Token 无效/);await login(auth,result.token);
  const restarted=await createAuth(store);await login(restarted,result.token);await login(restarted,admin.token);await login(restarted,viewer.token);await assert.rejects(login(restarted,secret),/Token 无效/);
  await assert.rejects(readFile(join(root,'admin-rotation.pending.json')),e=>e.code==='ENOENT');
});
test('interrupted manual rotation is recovered from journal without generating another credential',async t=>{
  for(const afterCommit of [false,true]){
    const root=await mkdtemp(join(tmpdir(),'gal-auth-journal-'));t.after(()=>rm(root,{recursive:true,force:true}));const store=new Store(root),auth=await createAuth(store);
    const secret=(await readFile(auth.storage().adminTokenFile,'utf8')).trim(),oldId=auth.storage().primaryAdminId,atomic=store.atomic.bind(store);
    store.atomic=async(path,data)=>{if(path===join(root,'access.json')&&data.primaryAdminId!==oldId){if(afterCommit)await atomic(path,data);throw Error('simulated interrupted write');}return atomic(path,data);};
    await assert.rejects(auth.rotateAdmin(),/simulated/);
    const pending=JSON.parse(await readFile(join(root,'admin-rotation.pending.json'),'utf8'));store.atomic=atomic;
    const recovered=await createAuth(store);assert.equal((await readFile(recovered.storage().adminTokenFile,'utf8')).trim(),pending.token);
    await login(recovered,pending.token);await assert.rejects(login(recovered,secret),/Token 无效/);assert.equal(recovered.list().filter(t=>t.id===pending.id).length,1);
    const again=await createAuth(store);await login(again,pending.token);
  }
});
test('HTTP rotation enforces admin role and CSRF and never discloses fixed file contents anonymously',async t=>{
  const root=await mkdtemp(join(tmpdir(),'gal-auth-http-')),authDir=join(root,'config/auth');const app=await createApp({dataDir:join(root,'data'),authDir,seedExample:false});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
  t.after(async()=>{app.queue.stop();app.server.closeAllConnections();await new Promise(r=>app.server.close(r));await rm(root,{recursive:true,force:true});});
  const base='http://127.0.0.1:'+app.server.address().port,secret=(await readFile(join(authDir,'initial-admin-token.txt'),'utf8')).trim();
  async function session(token){const r=await fetch(base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token})});assert.equal(r.status,200);const Cookie=r.headers.get('set-cookie').split(';')[0],me=await(await fetch(base+'/api/auth/me',{headers:{Cookie}})).json();return {Cookie,'X-Studio-Token':me.token,'Content-Type':'application/json'};}
  const admin=await session(secret);assert.equal((await fetch(base+'/api/auth/admin/rotate',{method:'POST',headers:{Cookie:admin.Cookie}})).status,403);
  const issued=await(await fetch(base+'/api/auth/tokens',{method:'POST',headers:admin,body:JSON.stringify({name:'editor',role:'editor'})})).json(),editor=await session(issued.token);
  assert.equal((await fetch(base+'/api/auth/admin/rotate',{method:'POST',headers:editor,body:'{}'})).status,403);
  assert.equal((await fetch(base+'/config/auth/initial-admin-token.txt')).status,401);
  const meta=await(await fetch(base+'/api/auth/tokens',{headers:admin})).json();assert.equal(meta.storage.adminTokenFile,join(authDir,'initial-admin-token.txt'));assert.ok(!JSON.stringify(meta).includes(secret));
  const rotated=await fetch(base+'/api/auth/admin/rotate',{method:'POST',headers:admin,body:JSON.stringify({expectedId:meta.storage.primaryAdminId})});assert.equal(rotated.status,200);const result=await rotated.json();await session(result.token);
  assert.equal((await fetch(base+'/api/auth/me',{headers:admin})).status,401);assert.equal((await fetch(base+'/api/auth/me',{headers:editor})).status,200);
});
