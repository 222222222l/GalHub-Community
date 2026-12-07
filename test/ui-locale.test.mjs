import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {setUiMessages,uiMarkup,uiText} from '../web/ui-text.mjs';
import {buildExtensionBundle} from '../scripts/package-plugins.mjs';
import {validateBundle} from '../server/plugin-bundle.mjs';
import {fileURLToPath} from 'node:url';

test('UI localization leaves interpolated project content, attributes and option values intact',()=>{
  setUiMessages({'安装':'Install','名称':'A "label"','作品「{0}」':'Project “{0}”'});
  try {
    const title='安装';
    assert.equal(uiText(' 安装 '),' Install ');
    assert.equal(uiText`作品「${title}」`,'Project “安装”');
    assert.equal(uiMarkup`<button data-key="${title}" title="名称">安装</button><b>${title}</b>`,
      '<button data-key="安装" title="A &quot;label&quot;">Install</button><b>安装</b>');
    assert.equal(uiMarkup('<option>安装</option>'),'<option value="安装">Install</option>');
  } finally {setUiMessages();}
});

test('every optional language ships a complete offline Studio catalog under a reserved package ID',async()=>{
  const english=JSON.parse(await readFile(new URL('../web/studio-en.json',import.meta.url)));
  for(const id of ['locale-ja','locale-zh-tw','locale-ko']){
    const pack=await buildExtensionBundle(fileURLToPath(new URL('../extensions/'+id+'/',import.meta.url)));
    const raw=pack.bundle.toString();
    assert.throws(()=>validateBundle(raw));
    const {assets}=validateBundle(raw,true);
    const messages=JSON.parse(Buffer.from(assets['messages.json'],'base64'));
    assert.deepEqual(Object.keys(messages).sort(),Object.keys(english).sort());
    for(const [key,message] of Object.entries(messages)){
      assert.ok(typeof message==='string' && message.trim(),id+': '+key);
      assert.deepEqual([...key.matchAll(/\{\d+\}/g)].map(m=>m[0]).sort(),
        [...message.matchAll(/\{\d+\}/g)].map(m=>m[0]).sort(),id+': '+key);
    }
  }
});

test('split tags translate owned placeholders and labels while preserving input values',()=>{
  const value='开始界面';setUiMessages({'搜索素材 / 角色':'Search assets or characters','开始界面':'Title screen','搜索':'Search'});
  try{
    const got=uiMarkup`<input aria-label="搜索" placeholder="搜索素材 / 角色" value="${value}" title="搜索" data-key="${value}">`;
    assert.equal(got,'<input aria-label="Search" placeholder="Search assets or characters" value="开始界面" title="Search" data-key="开始界面">');
  }finally{setUiMessages();}
});
