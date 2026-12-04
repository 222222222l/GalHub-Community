// Optional adapter contract check: COMFY_PYTHON must provide Pillow and NumPy.
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
const root=await mkdtemp(join(tmpdir(),'gal-psd-check-'));
try{
 const adapter=resolve('comfyui_nodes/ComfyUI-Galgame-Layers/__init__.py');
 execFileSync(process.env.COMFY_PYTHON||'python3',['-c',String.raw`
import importlib.util,json,sys,types
from PIL import Image
import numpy as np
spec=importlib.util.spec_from_file_location('gal_layers',sys.argv[1]);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
sys.modules['folder_paths']=types.SimpleNamespace(get_output_directory=lambda:sys.argv[2])
parts={'frame_size':(4,6),'tag2pinfo':{
 'face':{'img':np.array(Image.new('RGBA',(6,4),(200,50,20,255))),'xyxy':[0,0,6,4],'depth_median':.8},
 'irides-l':{'img':np.array(Image.new('RGBA',(2,2),(10,40,240,128))),'xyxy':[3,1,5,3],'depth_median':.2},
 '透明图层':{'img':np.array(Image.new('RGBA',(1,1),(7,8,9,0))),'xyxy':[0,0,1,1],'depth_median':.1}}}
a=m.GalgameSaveLayeredPSD().save(parts,'../unsafe/name');b=m.GalgameSaveLayeredPSD().save(parts,'../unsafe/name')
assert a['ui']['galgame_psd'][0]['filename']!=b['ui']['galgame_psd'][0]['filename']
print(json.dumps(a))
`,adapter,root],{stdio:['ignore','pipe','inherit']});
 // Separate invocation above writes the outputs; discover by filenames only in this private temp directory.
 const {readdir}=await import('node:fs/promises'),names=await readdir(root);assert.equal(names.length,2);assert.ok(names.every(n=>/^unsafename_[a-f0-9]+\.psd$/.test(n)));
 const module={exports:{}};new Function('module','exports',await readFile('web/vendor/anime25/lib/ag-psd.min.js','utf8'))(module,module.exports);const ag=module.exports;
 ag.initializeCanvas(()=>{throw Error('Canvas is not needed for this parser contract');},(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)}));
 const psd=ag.readPsd(new Uint8Array(await readFile(join(root,names[0]))),{useImageData:true,skipThumbnail:true});
 assert.equal(psd.width,6);assert.equal(psd.height,4);assert.deepEqual(psd.children.map(l=>l.name),['face','irides-l','透明图层']);
 const eye=psd.children[1];assert.equal(eye.left,3);assert.equal(eye.top,1);assert.deepEqual([...eye.imageData.data.slice(0,4)],[10,40,240,128]);assert.equal(psd.children[2].imageData.data[3],0);
 assert.deepEqual([...psd.imageData.data.slice((1*6+3)*4,(1*6+3)*4+4)],[105,45,130,255]);
 console.log('PSD adapter → actual ag-psd reader: order, coordinates, Unicode, RGBA, composite and unique task filenames pass');
}finally{await rm(root,{recursive:true,force:true});}
