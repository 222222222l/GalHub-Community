import test from 'node:test';
import assert from 'node:assert/strict';
import {passwordError} from '../web/community-password.mjs';
import {cloudService} from '../cloud/gcp/server.mjs';
import {totp} from '../cloud/gcp/accounts.mjs';
import {createCatalog} from '../cloud/gcp/catalog.mjs';

test('community password policy requires 8–128 characters and any pair of character types',()=>{
  for(const value of ['Abcdefgh','abcd1234','abcd!!!!','ABCD1234','ABCD!!!!','1234567!','a'+'😀'.repeat(127)])assert.equal(passwordError(value),'');
  for(const value of ['Abc1234','abcdefgh','ABCDEFGH','12345678','!!!!????','word    ','a'+'😀'.repeat(128)])assert.ok(passwordError(value));
});

function store(){
  const docs=new Map();
  return {async read(key){return {games:structuredClone(docs.get(key)||{})};},async update(change,key){
    const row=structuredClone(docs.get(key)||{}),result=change(row);docs.set(key,row);return result;
  },metadata:async()=>null,session:async()=>'https://storage.googleapis.com/upload/storage/v1/test'};
}

test('studio sign-in uses a partitioned cookie and keeps website and embedded sessions distinct',async t=>{
  const mail=[];
  const app=cloudService({mode:'catalog',accountStore:store(),storage:store(),deliverMail:async item=>mail.push(item),playOrigin:'https://play.example'});
  await new Promise(ok=>app.listen(0,'127.0.0.1',ok));t.after(()=>app.close());
  const base='http://127.0.0.1:'+app.address().port+'/v1/account/';
  const headers={'Content-Type':'application/json','X-GalHub-Request':'account','X-GalHub-Client':'studio'};
  const post=(path,input)=>fetch(base+path,{method:'POST',headers,body:JSON.stringify(input)});
  const input={username:'studio-qa',email:'studio@example.org',password:'Community8'};
  await post('requestActivation',input);
  const registered=await post('register',{...input,emailCode:mail[0].code});
  assert.equal(registered.status,200);
  const header=registered.headers.get('set-cookie');
  assert.match(header,/^__Host-galhub-studio=.*; Secure; HttpOnly; SameSite=None; Partitioned;/);
  const cookie=header.split(';')[0];
  const me=async headers=>(await (await fetch(base+'me',{headers})).json()).user;
  assert.equal((await me({...headers,cookie})).username,input.username);
  assert.equal(await me({cookie}),null);
});
test('existing account favorites are counted once and stay removed after undo',async()=>{
  const registry=store(),gameId='f'.repeat(32),user={id:'legacy',favorites:[gameId]};
  const catalog=createCatalog(registry,'https://play.example');
  await registry.update(rows=>{rows[gameId]={current:'v',versions:{v:{status:'published',title:'旧作',authorName:'作者',updatedAt:'2026-12-01'}}};});
  for(let i=0;i<2;i++)assert.deepEqual((await catalog.reactions(user)).favorites,[gameId]);
  assert.equal((await catalog.browse(new URLSearchParams())).games[0].favoriteCount,1);
  await catalog.reactions(user,{gameId,kind:'favorite',active:false});
  assert.deepEqual((await catalog.reactions(user)).favorites,[]);
  assert.equal((await catalog.browse(new URLSearchParams())).games[0].favoriteCount,0);
});

test('community accounts isolate favorites, settings and submissions and revoke sessions and credentials',async t=>{
  const mail=[];
  const registry=store(),gameId='a'.repeat(32),second='b'.repeat(32);
  await registry.update(games=>{for(const id of [gameId,second])games[id]={owner:'studio',current:'v',versions:{v:{version:'v',title:'示例',authorName:'作者',status:'published',updatedAt:'2026-12-04'}}};});
  const app=cloudService({mode:'catalog',accountStore:store(),storage:registry,deliverMail:async item=>{mail.push(item);},playOrigin:'https://play.example'});
  await new Promise(ok=>app.listen(0,'127.0.0.1',ok));t.after(()=>app.close());
  const base='http://127.0.0.1:'+app.address().port, password='abcd1234',next='NextPass';
  function client(){
    let cookie='',id='';
    return async(action,data)=>{
      const res=await fetch(base+'/v1/account/'+action,{method:data?'POST':'GET',headers:{cookie,'X-GalHub-Account':id,'X-GalHub-Request':'account','Content-Type':'application/json'},body:data&&JSON.stringify(data)});
      const body=await res.json();
      if(res.headers.get('set-cookie'))cookie=res.headers.get('set-cookie').split(';')[0];
      if(body.user)id=body.user.id;
      return {...body,status:res.status};
    };
  }
  const a=client(),b=client(),other=client();
  async function register(c,username){
    const data={username,email:username+'@example.org',password};
    assert.equal((await c('register',data)).status,400);
    assert.equal((await c('requestActivation',data)).status,200);
    assert.equal((await c('login',data)).status,401);
    return c('register',{...data,emailCode:mail.at(-1).code});
  }
  const alice=await register(a,'alice');assert.ok(alice.recovery);
  assert.equal((await other('register',{username:'ALICE',email:'alice@example.org',password})).status,409);
  assert.equal((await other('login',{username:'alice',password:'wrong'})).status,401);
  assert.equal((await other('login',{username:'alice',password})).status,200);
  await register(b,'bravo');
  assert.deepEqual((await a('favorite',{gameId,saved:true})).user.favorites,[gameId]);
  for(let i=0;i<2;i++)assert.equal((await a('like',{gameId:second,saved:true})).counts.likeCount,1);
  assert.equal((await b('like',{gameId:second,saved:true})).counts.likeCount,2);
  assert.equal((await b('like',{gameId:second,saved:false})).counts.likeCount,1);
  for(const [sort,id] of [['likes',second],['favorites',gameId]]){
    const page=await (await fetch(base+'/v1/games?limit=1&sort='+sort)).json();assert.equal(page.games[0].id,id);
    assert.equal(page.games[0].reactions,undefined);
  }
  assert.equal((await b('like',{gameId:'c'.repeat(32),saved:true})).status,404);
  assert.deepEqual((await b('me')).user.favorites,[]);
  assert.equal((await b('profile',{nickname:'读者',id:alice.user.id})).user.nickname,'读者');
  assert.equal((await a('me')).user.nickname,'alice');
  const ca=(await a('credential',{currentPassword:password})).credential,cb=(await b('credential',{currentPassword:password})).credential;
  const input={rightsConfirmed:true,releaseId:'1'.repeat(64),projectId:'chapter',sha256:'2'.repeat(64),revision:1,size:20,title:'篇章',authorName:'Author'};
  const publish=(token,path,data)=>fetch(base+'/v1/submissions'+path,{method:data?'POST':'GET',headers:{'X-GalHub-Invite':token,'Content-Type':'application/json'},body:data&&JSON.stringify(data)});
  const row=await (await publish(ca,'',input)).json(),peer=await (await publish(cb,'',input)).json();
  assert.notEqual(row.id,peer.id);assert.deepEqual((await a('submissions')).items.map(x=>x.id),[row.id]);
  assert.equal((await publish(cb,'/'+row.id+'/'+row.version)).status,404);
  assert.equal((await publish(cb,'/'+row.id+'/'+row.version+'/withdraw',{})).status,404);
  assert.equal((await a('password',{currentPassword:'wrong',password:next})).status,401);
  assert.equal((await a('password',{currentPassword:password,password:next})).status,200);
  assert.equal((await other('me')).user,null);assert.equal((await publish(ca,'',input)).status,403);
  const setup=await a('setup',{currentPassword:next}),step=Math.floor(Date.now()/30000);
  assert.equal((await a('enable',{code:totp(setup.secret,step-1)})).user.twoFactor,true);
  await a('logout',{});assert.equal((await a('login',{username:'alice',password:next})).status,401);
  assert.equal((await a('login',{username:'alice',password:next,code:totp(setup.secret,step)})).status,200);
  const recovered=await other('recover',{username:'alice',recovery:alice.recovery,password});
  assert.equal(recovered.user.twoFactor,false);assert.notEqual(recovered.recovery,alice.recovery);assert.equal((await a('me')).user,null);
  assert.equal((await a('recover',{username:'alice',recovery:alice.recovery,password})).status,401);
  assert.equal((await other('logout',{})).status,200);assert.equal((await other('submissions')).status,401);
});
