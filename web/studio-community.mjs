import {uiMarkup, uiText} from './ui-text.mjs';
const maxBytes=50*1024*1024;

export function openStudioCommunity({task,title,tab,onPluginImport}={}){
  const dialog=document.createElement('dialog');
  dialog.className='studio-community';
  dialog.setAttribute('aria-label',uiText('作品社区'));
  dialog.innerHTML=uiMarkup('<header><h2>作品社区</h2><button type="button" data-back>返回工作台</button></header><div role="status">正在连接作品社区…</div><iframe title="GalHub 作品社区" hidden></iframe>');
  document.body.append(dialog);
  if(tab==='plugins')dialog.querySelector('h2').textContent=uiText('社区 · 插件市场');
  const frame=dialog.querySelector('iframe'),status=dialog.querySelector('[role=status]');
  const controller=new AbortController(),{signal}=controller;
  let timer,origin,exportFile;
  dialog.querySelector('[data-back]').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{
    clearTimeout(timer);controller.abort();dialog.remove();
  },{once:true});
  function failed(message){
    if(signal.aborted)return;
    status.hidden=false;status.textContent=message+' ';
    const retry=document.createElement('button');retry.type='button';retry.textContent=uiText('重试');
    retry.onclick=()=>{dialog.close();openStudioCommunity({task,title,tab,onPluginImport});};status.append(retry);
  }
  window.addEventListener('message',event=>{
    if(event.source===frame.contentWindow&&event.origin===origin&&event.data?.type==='galhub-plugin-import'&&onPluginImport){
      const {bundle}=event.data;if(typeof bundle!=='string'||!bundle.length||bundle.length>32*1024*1024)return;
      dialog.close();onPluginImport(event.data);return;
    }
    if(event.source!==frame.contentWindow||event.origin!==origin||event.data?.type!=='galhub-community-ready')return;
    clearTimeout(timer);status.hidden=true;frame.hidden=false;
    if(exportFile)frame.contentWindow.postMessage({type:'galhub-export',file:exportFile,title},origin);
  },{signal});
  dialog.showModal();
  async function load(){
    const config=await fetch('/api/community/studio',{signal});
    if(!config.ok)throw Error(uiText('无法读取工作台的社区设置。'));
    const {url}=await config.json();if(!url)throw Error(uiText('这台工作台尚未配置作品社区。'));
    const studio=new URL(url);origin=studio.origin;studio.searchParams.set('parent',location.origin);
    const language = document.documentElement.lang;
    if (['zh-CN','en','ja'].includes(language)) studio.searchParams.set('lang',language);
    if(tab==='plugins')studio.searchParams.set('tab','plugins');
    if(task){
      if(task.bytes>maxBytes)throw Error(uiText('单个 HTML 最大 50 MB，请调整导出预设后重新导出。'));
      const response=await fetch(task.downloadUrl,{signal,redirect:'error'});
      if(!response.ok)throw Error(uiText('无法读取本次导出的 HTML，请重新导出。'));
      const blob=await response.blob();
      if(!blob.size||blob.size!==task.bytes)throw Error(uiText('导出文件大小已改变，请重新导出。'));
      exportFile=new File([blob],task.filename,{type:'text/html'});
    }
    signal.throwIfAborted();
    timer=setTimeout(()=>failed(uiText('社区连接超时，请检查网络。')),30000);
    frame.src=studio.href;
  }
  void load().catch(error=>failed(error.message));
}
