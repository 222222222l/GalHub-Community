import test from 'node:test';
import assert from 'node:assert/strict';
import {deflateSync} from 'node:zlib';
import {inspectPngAlpha} from '../server/png-alpha.mjs';
import {attachCharacterPortrait} from '../server/engine.mjs';
import {BUILTIN_WORKFLOWS} from '../server/builtin-workflows.mjs';
function png(alphas){
 const head=Buffer.alloc(13);head.writeUInt32BE(alphas.length,0);head.writeUInt32BE(1,4);head[8]=8;head[9]=6;
 const raw=Buffer.from([0,...alphas.flatMap(a=>[50,80,120,a])]);
 const chunk=(name,data)=>{const b=Buffer.alloc(data.length+12);b.writeUInt32BE(data.length);b.write(name,4);data.copy(b,8);return b;};
 return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',head),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);
}
test('PNG alpha inspection distinguishes transparency from an opaque RGBA canvas',()=>{
 assert.deepEqual(inspectPngAlpha(png([0,128,255])),{width:3,height:1,transparentPixels:1,foregroundPixels:1,softPixels:1});
 assert.equal(inspectPngAlpha(png([255,255])).transparentPixels,0);
 assert.throws(()=>inspectPngAlpha(Buffer.from('not a png')),/PNG/);
 assert.throws(()=>inspectPngAlpha(png([0,255]).subarray(0,40)),/截断/);
});
test('native transparent preset saves decoded Qwen output without a matting dependency',()=>{
 const w=BUILTIN_WORKFLOWS.find(w=>w.id==='builtin-qwen-image21-transparent');
 assert.equal(w.requiresAlpha,true);assert.deepEqual(w.graph['9'].inputs.images,['8',0]);
 assert.equal(w.graph['8'].class_type,'VAEDecode');
 assert.ok(!Object.values(w.graph).some(n=>/RMBG|RemoveBackground|BiRef/.test(n.class_type)));
});
test('expression variants retain the original portrait and archive replacements',()=>{
 const original={filename:'a.png',mime:'image/png'},one={filename:'b.png',mime:'image/png'},two={filename:'c.png',mime:'image/png'};
 const p={characters:[{id:'lead',portrait:original}]};
 attachCharacterPortrait(p,'lead',one,{id:'smile',label:'微笑'});
 attachCharacterPortrait(p,'lead',two,{id:'smile',label:'微笑'});
 assert.deepEqual(p.characters[0].portrait,original);assert.equal(p.characters[0].portraitVariants.length,1);
 assert.equal(p.characters[0].portraitVariants[0].asset.filename,'c.png');
 assert.equal(p.characterEvents[1].data.previous.asset.filename,'b.png');
 assert.throws(()=>attachCharacterPortrait(p,'lead',one,{id:'../bad',label:'bad'}),/ID/);
});
