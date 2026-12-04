import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {inspectWorkflow,openWorkflowImport} from '../web/workflow-import.mjs';
import {validateWorkflow,materialize} from '../server/comfy.mjs';

const graph={
 '42':{class_type:'YuE2GenerateABC',inputs:{style:['54',0],lyrics:['55',0],seed:['53',0]}},
 '46':{class_type:'YuE2GenerateMusic',inputs:{style:['54',0],lyrics:['55',0],seed:['53',0]}},
 '53':{class_type:'SeedNode',inputs:{seed:0}},
 '54':{class_type:'PrimitiveStringMultiline',inputs:{value:'pop music'}},
 '55':{class_type:'PrimitiveStringMultiline',inputs:{value:'original lyrics'}},
 '47':{class_type:'PrimitiveBoolean',inputs:{value:true}}
};
test('YUE2 follows shared primitive inputs and preserves original lyrics and wiring',()=>{
 const {candidates}=inspectWorkflow({prompt:graph});
 assert.equal(candidates.find(c=>c.node==='54').suggested,'prompt');
 assert.equal(candidates.find(c=>c.node==='55').suggested,'lyrics');
 const bindings=candidates.filter(c=>['prompt','seed'].includes(c.suggested)).map(c=>({node:c.node,input:c.input,source:c.suggested}));
 const wf=validateWorkflow({name:'YUE2',kind:'bgm',graph,bindings});
 const output=materialize(wf,{prompt:'new music',seed:123});
 assert.equal(output['54'].inputs.value,'new music');assert.equal(output['55'].inputs.value,'original lyrics');
 assert.deepEqual(output['42'].inputs.style,['54',0]);assert.equal(output['53'].inputs.seed,123);
 assert.equal(graph['54'].inputs.value,'pop music');
});
test('invalid and canvas exports fail with actionable messages; BOM and wrapped API accepted',()=>{
 assert.throws(()=>inspectWorkflow('{'),/JSON/);
 assert.throws(()=>inspectWorkflow({nodes:[],links:[]}),/开发者模式/);
 assert.throws(()=>inspectWorkflow({x:{class_type:'X',inputs:{x:['missing',0]}}}),/不存在/);
 assert.equal(inspectWorkflow('\uFEFF'+JSON.stringify(graph)).candidates.length,4);
});
test('ambiguous shared positive and negative input is not silently assigned',()=>{
 const g={a:{class_type:'PrimitiveString',inputs:{value:'both'}},b:{class_type:'Sampler',inputs:{positive:['a',0],negative:['a',0]}}};
 assert.equal(inspectWorkflow(g).candidates[0].suggested,'');
});
function harness(){
 const elements=new Map();
 const $=id=>{if(!elements.has(id))elements.set(id,{value:'',textContent:'',disabled:false,classList:{toggle(){}},set innerHTML(html){this.html=html;for(const match of html.matchAll(/id="(binding-\d+)"[^>]*>(.*?)<\/select>/g)){const selected=match[2].match(/value="([^"]*)" selected/);$(match[1]).value=selected?.[1]||'';}}});return elements.get(id);};
 const calls=[];let fail=true;
 openWorkflowImport({$,openModal(){},field:()=>'',area:()=>'',labels:{bgm:'音乐'},esc:String,chooseFile(){},api:async(path,body)=>{calls.push(body);return {id:'saved',...body};},complete:async()=>{if(fail)throw new Error('offline');}});
 return {$,calls,recover:()=>{fail=false;}};
}
test('import save blocks stale JSON and missing mapping, retries assignment without duplicate creation',async()=>{
 const {$,calls,recover}=harness();$('wf-name').value='YUE2';$('wf-kind').value='bgm';$('wf-json').value=JSON.stringify(graph);$('wf-parse').onclick();
 await $('wf-save').onclick();assert.equal(calls.length,1);assert.match($('wf-status').textContent,/已保存.*重试/);
 recover();await $('wf-save').onclick();assert.equal(calls.length,1);
 $('wf-json').value='{}';$('wf-json').oninput();await $('wf-save').onclick();assert.equal(calls.length,1);assert.match($('wf-status').textContent,/先解析/);
 $('wf-json').value=JSON.stringify(graph);$('wf-parse').onclick();for(let i=0;i<4;i++)$('binding-'+i).value='';await $('wf-save').onclick();assert.equal(calls.length,1);assert.match($('wf-status').textContent,/至少一个/);
});
test('global save submits visible importer before project saves, module is served',async()=>{
 const app=await readFile(new URL('../web/app.mjs',import.meta.url),'utf8');
 const save=app.slice(app.indexOf('async function saveEverything('));
 assert.ok(save.indexOf("$('wf-save').click()")<save.indexOf('if(!S.project||savingAll)'));
 const server=await readFile(new URL('../server/index.mjs',import.meta.url),'utf8');assert.ok(server.includes("'/workflow-import.mjs'"));
});
