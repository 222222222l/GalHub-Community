import test from 'node:test';
import assert from 'node:assert/strict';
import {scryptSync} from 'node:crypto';
import {accountService} from '../cloud/gcp/accounts.mjs';
import {digest} from '../cloud/gcp/catalog.mjs';

test('legacy member binds mail after reauthentication and resets password without bypassing two-factor login',async()=>{
  const docs=new Map(),mail=[];
  const store={async read(key){return {games:structuredClone(docs.get(key)||{})};},async update(fn,key){
    const row=structuredClone(docs.get(key)||{}),result=fn(row);docs.set(key,row);return result;
  }};
  const service=accountService(store,async msg=>{mail.push(msg);});
  const username='legacy',id=digest(username),key='accounts/'+id+'.json',password='oldlegacypassphrase',email='reader@example.org';
  const oldCredential=id+'_'+'a'.repeat(43),oldSession='a'.repeat(43);
  docs.set(key,{id,username,nickname:'旧用户',favorites:['collection'],salt:'demo',passwordHash:scryptSync(password,'demo',32,{N:32768,maxmem:67108864}).toString('hex'),
    sessions:[{hash:digest(oldSession),until:Date.now()+100000}],credentialHash:digest(oldCredential)});
  const req={headers:{cookie:'__Host-galhub='+id+'.'+oldSession,'x-galhub-account':id},socket:{remoteAddress:'127.0.0.1'}};
  const call=(action,data)=>service.account(req,{setHeader(){}},action,data);
  assert.equal((await call('me')).user.email,null);
  assert.equal((await call('login',{username,password})).user.id,id);
  await assert.rejects(call('requestBinding',{email,currentPassword:'wrong'}),{status:401});
  await call('requestBinding',{email,currentPassword:password});const first=mail.at(-1).code;
  await assert.rejects(call('emailPassword',{username,email,password:'Newpass1',emailCode:first}),/验证码/);
  await assert.rejects(call('bind',{email:'other@example.org',emailCode:first}),{status:400});
  assert.equal((await call('bind',{email,emailCode:first})).user.email,email);
  assert.deepEqual((await call('me')).user.favorites,['collection']);
  await assert.rejects(call('bind',{email,emailCode:first}),{status:400});
  await call('requestReset',{username,email:'other@example.org'});assert.equal(mail.length,1);
  await call('requestReset',{username,email});assert.equal(mail.length,1);
  const cooldown='mail-limits/'+digest(email)+'.json';docs.set(cooldown,{sent:[]});
  await call('requestReset',{username,email});const reset=mail.at(-1).code;
  docs.get(key).mailChallenge.expires=0;
  await assert.rejects(call('emailPassword',{username,email,emailCode:reset,password:'Newpass1'}),/验证码/);
  docs.get(key).mailChallenge.expires=Date.now()+1000;docs.get(key).secret='EXAMPLE';
  const newPassword='Abc12345';const result=await call('emailPassword',{username,email,emailCode:reset,password:newPassword});
  assert.ok(result.message);assert.equal(result.user,undefined);
  assert.equal((await call('me')).user,null);await assert.rejects(service.publishingOwner(oldCredential),{status:403});
  await assert.rejects(call('emailPassword',{username,email,emailCode:reset,password:'Newpass1'}),/验证码/);
  await assert.rejects(call('login',{username,password}),{status:401});
  await assert.rejects(call('login',{username,password:newPassword}),/六位验证码/);
});
