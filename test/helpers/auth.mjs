// Existing HTTP feature tests exercise production authentication with disposable tokens.
// Native fetch remains untouched; unrelated mock providers use the normal fetch path.
import {createApp as createRealApp} from '../../server/index.mjs';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
const apps=new Set(),cookies=new WeakMap();
export async function createApp(options){const app=await createRealApp(options);apps.add(app);app.server.on('close',()=>{apps.delete(app);cookies.delete(app);});return app;}
export async function fetch(url,options={}){
  const u=new URL(url),app=[...apps].find(a=>a.server.listening&&u.hostname==='127.0.0.1'&&Number(u.port)===a.server.address().port);
  if(!app)return globalThis.fetch(url,options);
  if(!cookies.has(app)){
    const token=(await readFile(join(app.store.root,'initial-admin-token.txt'),'utf8')).trim();
    const response=await globalThis.fetch(u.origin+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token})});
    if(!response.ok)throw Error('Fixture authentication failed');cookies.set(app,response.headers.get('set-cookie').split(';')[0]);
  }
  const headers=new Headers(options.headers);headers.set('Cookie',cookies.get(app));
  return globalThis.fetch(url,{...options,headers});
}
