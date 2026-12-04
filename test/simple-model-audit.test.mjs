import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {Store} from '../server/store.mjs';
import {createSimpleModelAudit,inspectAudio} from '../server/simple-model-audit.mjs';

const ids=['text','image','voice','sfx','bgm-score','bgm'];
const found={id:'weight',label:'已检测的权重',status:'unverified',detail:'文件大小符合清单'};
const output={id:'output',label:'音频输出',status:'missing',detail:'缺少输出依赖',score:false};
const image={files:[{name:'qwen',candidateMatchesSize:true,location:'external'}],venvReady:true,venv:{},runtime:{code:'check_required',reason:'请先自检'}};
async function fixture(t){
  const root=await mkdtemp(join(tmpdir(),'gal-audit-'));
  const store=new Store(root);await store.init();
  t.after(()=>rm(root,{recursive:true,force:true}));
  return store;
}

test('simple audit joins background and explicit reads, shares image and score models, and reads current text configuration',async t=>{
  const store=await fixture(t),calls=[];
  const settings={provider:'pi',apiProvider:'openai-chat',baseUrl:'https://private.invalid/v1',apiKey:'private-key',model:'',
    modelRouting:{immersive:{transport:'api',model:'override'}}};
  let resume;const waiting=new Promise(resolve=>{resume=resolve;});
  const audit=await createSimpleModelAudit({store,home:store.root,getSettings:()=>settings,imageModel:{describe:async()=>{calls.push('image');await waiting;return image;}},
    inspect:async (kind,home,signal,verify)=>{assert.equal(verify,false);calls.push(kind);return kind==='bgm'?[{...found,status:'ready'},output]:[found];}});
  audit.warm();
  const pending=Promise.all([audit.describe(),audit.describe(true,true)]);
  resume();
  const [first,admin]=await pending;
  assert.deepEqual(calls,['image','voice','sfx','bgm']);
  assert.deepEqual(first.capabilities.map(c=>c.id),ids);
  assert.deepEqual(first.capabilities.map(c=>c.status),['ready','unverified','unverified','unverified','ready','missing']);
  assert(!JSON.stringify(first).includes('private'));
  assert.equal(first.canManage,false);assert.equal(admin.canManage,true);
  settings.modelRouting.immersive={transport:'pi-local'};
  assert.equal((await audit.describe()).capabilities[0].status,'missing');
  assert.equal(calls.length,4);
  await writeFile(join(store.root,'local.json'),JSON.stringify({interpreters:{cg:'missing-cg-python'}}));
  const refreshed=await audit.describe(true);
  const imageChecks=refreshed.capabilities.find(c=>c.id==='image').checks;
  assert(imageChecks.some(c=>c.id==='cg-python'&&c.status==='missing'));
  assert(!imageChecks.some(c=>c.id==='portrait-python'));
  assert.equal(calls.length,8);
  await audit.stop();
});

test('missing generation Python can inspect external weights using a scanner without reporting its runtime as installed',async t=>{
  const store=await fixture(t),signal=new AbortController().signal;
  await writeFile(join(store.root,'local.json'),JSON.stringify({interpreters:{voice:'absent',sfx:'absent'}}));
  const seen=[];
  const checks=await inspectAudio('voice',store.root,signal,false,async(command,args,kind,assetsOnly,home,signal,verify)=>{
    seen.push({kind,assetsOnly,verify});return [found];
  });
  assert.deepEqual(seen,[{kind:'voice',assetsOnly:true,verify:false}]);
  assert.equal(checks[0].status,'missing');assert.equal(checks[1],found);
  const fail=async()=>{throw Error('secret exception');};
  const missing=await inspectAudio('sfx',store.root,signal,true,fail);
  for(const pattern of ['stable_audio_3_small_sfx','t5gemma_b_b_ul2','tokenizer_config']){
    assert(missing.some(item=>item.label.includes(pattern)&&item.status==='unverified'));
  }
  assert(!JSON.stringify(missing).includes('secret'));
  await writeFile(join(store.root,'local.json'),'malformed');
  const invalid=await inspectAudio('voice',store.root,signal,false,fail);
  assert.equal(invalid[0].status,'invalid');
  assert(invalid.some(c=>c.label.includes('weights.pth')));
  assert(invalid.some(c=>c.label.includes('SilentCipher')));
});

test('full offline checks are explicit, coalesced, serial, and publish new evidence with a durable operation receipt',async t=>{
  const store=await fixture(t),visits=[];
  await store.atomic(join(store.root,'simple-model-audit.json'),{id:'old',status:'running'});
  let release;const waiting=new Promise(resolve=>{release=resolve;});
  const audit=await createSimpleModelAudit({store,home:store.root,getSettings:()=>({}),imageModel:{describe:async()=>image,
    fullCheck:async()=>{visits.push('image');await waiting;return {...image,operation:{code:'offline_missing'}};}},
    inspect:async(kind,home,signal,verify)=>{
      if(verify)visits.push(kind);
      return [{...found,status:verify?'ready':'unverified'}];
    }});
  const old=await audit.describe();
  assert.equal(old.operation.status,'interrupted');
  assert.equal(visits.length,0);
  await assert.rejects(audit.start({path:'unsafe'}),/字段无效/);
  const [a,b]=await Promise.all([audit.start({}),audit.start({})]);
  assert.equal(a.operation.id,b.operation.id);assert.equal(a.operation.stage,'image');
  assert.deepEqual(visits,['image']);
  assert.equal((await audit.describe()).operation.status,'running');
  release();
  let result;
  for(let i=0;i<100;i++){
    result=await audit.describe();
    if(result.operation.status==='completed')break;
    await delay(10);
  }
  assert.deepEqual(visits,['image','voice','sfx','bgm']);
  assert.equal(result.operation.status,'completed');
  assert.equal(result.capabilities.find(c=>c.id==='voice').status,'ready');
  assert.equal(result.capabilities.find(c=>c.id==='image').checks[0].status,'invalid');
  await audit.stop();
  const saved=await store.readJson(join(store.root,'simple-model-audit.json'));
  assert.equal(saved.id,a.operation.id);assert.equal(saved.status,'completed');
});
