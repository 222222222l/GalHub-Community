const frame=document.createElement('iframe');
frame.title='作品播放器';
frame.setAttribute('sandbox','allow-scripts');
const source=document.querySelector('main').dataset.frame;
const saveKey='galhub.save.'+source.split('/')[2];
try { frame.name=localStorage.getItem(saveKey)||'{}'; } catch { frame.name='{}'; }
window.addEventListener('message',event=>{
  if(event.source!==frame.contentWindow || event.origin!=='null' || event.data?.type!=='galhub.save')return;
  const values=event.data.values;
  if(!values || typeof values!=='object' || Array.isArray(values))return;
  const entries=Object.entries(values);
  if(entries.length>128 || entries.some(([key,value])=>key.length>256 || typeof value!=='string'))return;
  const json=JSON.stringify(values);
  if(json.length<=2*1024*1024)try { localStorage.setItem(saveKey,json); } catch {}
});
frame.src=source;
document.querySelector('main').append(frame);
