import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {BUILTIN_WORKFLOWS} from '../server/builtin-workflows.mjs';
import {referenceCapability,workflowReferences} from '../server/reference-inputs.mjs';
import {materialize} from '../server/comfy.mjs';
import {createApp,fetch} from './helpers/auth.mjs';
import {createProject,projectState,appendEvent} from '../server/engine.mjs';
import {hash} from '../server/util.mjs';
import {encodeRgbaPng} from '../server/png-alpha.mjs';

const qwen=()=>structuredClone(BUILTIN_WORKFLOWS.find(w=>w.id==='builtin-qwen-image21-edit'));
const schema=count=>({LoadImage:{input:{required:{image:['COMBO',{}]}}},TextEncodeQwenImage21:{input:{required:{images:['AUTOGROW',{template:{input:{required:{image:['IMAGE',{}]}},names:Array.from({length:count},(_,i)=>'image_'+(i+1)),min:0}}]}}}});

test('capacity reads only required nodes and coalesces concurrent requests',async()=>{
  const paths=[],info=schema(16),remote=createServer(async(req,res)=>{
    paths.push(req.url);res.setHeader('Content-Type','application/json');await delay(20);
    const type=decodeURIComponent(req.url.split('/').at(-1));
    if(info[type])return res.end(JSON.stringify({[type]:info[type]}));
    res.writeHead(503);res.end('{}');
  });await new Promise(r=>remote.listen(0,'127.0.0.1',r));
  try{
    const config={baseUrl:'http://127.0.0.1:'+remote.address().port};
    const results=await Promise.all([workflowReferences(qwen(),config),workflowReferences(qwen(),config)]);
    assert.deepEqual(results.map(r=>r.maxCount),[16,16]);
    assert.deepEqual(paths.sort(),['/object_info/LoadImage','/object_info/TextEncodeQwenImage21']);
  }finally{await new Promise(r=>remote.close(r));}
});

test('reference capacity uses installed Autogrow schema, including 10 and 16 socket versions',()=>{
  for(const count of [3,10,16]){
    const w=qwen(),cap=referenceCapability(w,schema(count));assert.equal(cap.maxCount,count);
    w.referenceInputs=cap;const references=Array.from({length:count},(_,i)=>'ref-'+(i+1)+'.png');
    const graph=materialize(w,{prompt:'scene',negative:'',seed:42,reference:references[0],references});
    const actual=cap.slots.map(slot=>graph[graph['5'].inputs[slot][0]].inputs.image);
    assert.deepEqual(actual,references);assert.equal(Object.values(graph).filter(n=>n.class_type==='LoadImage').length,count);
    assert.equal(w.graph['4'].inputs.image,'','never modifies the shared workflow');
    assert.throws(()=>materialize(w,{prompt:'scene',negative:'',seed:42,reference:'a',references:[...references,'too-many.png']}),/数量超过/);
  }
  assert.throws(()=>referenceCapability(qwen(),{LoadImage:{},TextEncodeQwenImage21:{input:{}}}),/无法读取/);
  assert.throws(()=>referenceCapability(qwen(),{}),/缺少/);
  const krea=BUILTIN_WORKFLOWS.find(w=>w.id==='builtin-krea2-t2i');assert.equal(referenceCapability(krea,{}).maxCount,0);
});

test('Autogrow prefix and custom explicit reference bindings retain distinct inputs',()=>{
  const w=qwen(),info=schema(10);info.TextEncodeQwenImage21.input.required.images[1].template={input:{required:{image:['IMAGE',{}]}},prefix:'image_',min:0,max:11};
  w.graph['5'].inputs['images.image_0']=w.graph['5'].inputs['images.image_1'];delete w.graph['5'].inputs['images.image_1'];
  const cap=referenceCapability(w,info);assert.equal(cap.maxCount,11);assert.equal(cap.slots[0],'images.image_0');
  const custom={graph:{a:{class_type:'LoadImage',inputs:{image:''}},b:{class_type:'LoadImage',inputs:{image:''}}},bindings:[{node:'a',input:'image',source:'reference'},{node:'b',input:'image',source:'reference'}]};
  custom.referenceInputs=referenceCapability(custom,{LoadImage:{}});
  const result=materialize(custom,{reference:'one.png',references:['one.png','two.png']});assert.equal(result.b.inputs.image,'two.png');
  assert.throws(()=>materialize(custom,{reference:'one.png',references:['one.png']}),/需要 2 张/);
});

test('cover and title APIs upload and connect ten real images; overflow creates no job',async()=>{
  const root=await mkdtemp(join(tmpdir(),'gal-reference-')),uploads=new Map(),graphs=[];
  const png=encodeRgbaPng({width:2,height:1,pixels:Buffer.from([0,0,0,0,160,100,60,255])});
  const remote=createServer(async(req,res)=>{
    res.setHeader('Content-Type','application/json');
    if(req.url==='/object_info')return res.end(JSON.stringify(schema(10)));
    if(req.url==='/upload/image'){
      const chunks=[];for await(const c of req)chunks.push(c);
      const form=await new Request('http://localhost/upload',{method:'POST',headers:{'Content-Type':req.headers['content-type']},body:Buffer.concat(chunks)}).formData();
      const file=form.get('image'),bytes=Buffer.from(await file.arrayBuffer());assert.deepEqual(bytes,png);
      const name='native-'+(uploads.size+1)+'.png';uploads.set(name,bytes);return res.end(JSON.stringify({name}));
    }
    if(req.url==='/prompt'){
      let body='';for await(const c of req)body+=c;const {prompt}=JSON.parse(body);graphs.push(prompt);
      return res.end(JSON.stringify({prompt_id:'job-'+graphs.length}));
    }
    if(req.url.startsWith('/history/')){const id=req.url.split('/').at(-1);return res.end(JSON.stringify({[id]:{status:{completed:true},outputs:{'9':{images:[{filename:'result.png',type:'output'}]}}}}));}
    if(req.url.startsWith('/view?')){res.setHeader('Content-Type','image/png');return res.end(png);}
    res.writeHead(404);res.end('{}');
  });await new Promise(r=>remote.listen(0,'127.0.0.1',r));
  const app=await createApp({dataDir:root,seedExample:false});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
  const base='http://127.0.0.1:'+app.server.address().port+'/api',boot=await(await fetch(base+'/bootstrap')).json(),headers={'Content-Type':'application/json','X-Studio-Token':boot.token};
  const post=(path,input)=>fetch(base+path,{method:'POST',headers,body:JSON.stringify(input)});
  try{
    await fetch(base+'/settings',{method:'PUT',headers,body:JSON.stringify({promptEnhancer:{enabled:false},comfy:{baseUrl:'http://127.0.0.1:'+remote.address().port,autoGenerate:false}})});
    const p=await createProject(app.store,{title:'十张参考测试',premise:'test',characters:[]}),references=[];
    const capability=await(await fetch(base+'/workflows/builtin-qwen-image21-edit/references')).json();assert.equal(capability.maxCount,10);
    for(let i=0;i<10;i++){const upload=await post('/comfy/reference',{filename:'input-'+i+'.png',base64:png.toString('base64')});assert.equal(upload.status,200);references.push((await upload.json()).reference);}
    for(const [route,payload] of [['cover-media',{workflowId:'builtin-qwen-image21-edit',prompt:'第1至10张作为独立参考'}],['title-art-media',{titleText:'夏日来信',prompt:'金色字'}]]){
      const create=await post('/projects/'+p.id+'/'+route,{...payload,references,width:1536,height:864});assert.equal(create.status,202,await create.clone().text());
      const job=app.queue.jobs.get((await create.json()).id);for(let i=0;i<200&&!['ready','failed'].includes(job.status);i++)await delay(10);assert.equal(job.status,'ready',job.error);
      const graph=graphs.at(-1);assert.deepEqual(Array.from({length:10},(_,i)=>graph[graph['5'].inputs['images.image_'+(i+1)][0]].inputs.image),references);
      assert.deepEqual(job.params.references,references);
      assert.equal(graph.studio_canvas.inputs.width,768);assert.equal(graph.studio_canvas.inputs.height,432);
      assert.deepEqual(graph['7'].inputs.latent_image,['studio_canvas',0]);
    }
    const count=app.queue.jobs.size,overflow=await post('/projects/'+p.id+'/cover-media',{workflowId:'builtin-qwen-image21-edit',prompt:'too many',references:[...references,'eleven.png']});assert.equal(overflow.status,400);assert.match((await overflow.json()).error,/10 张/);assert.equal(app.queue.jobs.size,count);
    const incompatible=await post('/projects/'+p.id+'/cover-media',{workflowId:'builtin-krea2-t2i',prompt:'wrong mode',references});assert.equal(incompatible.status,400);assert.equal(app.queue.jobs.size,count);
    const saved=await app.store.get('projects',p.id);assert.equal(projectState(saved.sessions[0]).frames.length,0);assert.equal(saved.uiAssets.length,2);assert.equal(uploads.size,10,'no composite or extra guide when references are supplied');
    const local=hash(png)+'.png';await writeFile(join(root,'assets',local),png);
    const turnId=crypto.randomUUID();await app.store.transaction(p.id,undefined,p=>appendEvent(p.sessions[0],'turn.committed',{id:turnId,action:'开始',scene:{title:'CG',location:'森林',lines:[{speaker:'narrator',text:'开始战斗'}],choices:[],stateDelta:{},media:{}}}));
    const cg=await app.queue.enqueue(p.id,p.sessions[0].id,turnId,'cg','builtin-qwen-image21-edit',{prompt:'<image1> 人物和 <image2> 场景',references:[local,local],enhancePrompt:false});
    for(let i=0;i<200&&!['ready','failed'].includes(cg.status);i++)await delay(10);assert.equal(cg.status,'ready',cg.error);
    assert.equal(uploads.size,11,'repeated local file uploads once');assert.deepEqual(cg.params.references,['native-11.png','native-11.png']);
    const submitted=graphs.at(-1);assert.equal(submitted[submitted['5'].inputs['images.image_1'][0]].inputs.image,'native-11.png');assert.equal(submitted[submitted['5'].inputs['images.image_2'][0]].inputs.image,'native-11.png');
    assert.equal(submitted.studio_canvas.inputs.width,768);assert.equal(submitted.studio_canvas.inputs.height,432);
  }finally{app.queue.stop();await new Promise(r=>app.server.close(r));await new Promise(r=>remote.close(r));await rm(root,{recursive:true,force:true});}
});
