import {uiMarkup, uiText} from './ui-text.mjs';
const labels={uploading:uiText('上传中'),pending:uiText('等待人工审核'),published:uiText('已上架'),withdrawn:uiText('已撤回')};
export function connectCommunityPanel(panel,{project,api}){
  let form,taskId;
  panel.addEventListener('click',event=>{
    const button=event.target.closest('[data-community-task]');
    if(!button)return;
    taskId=button.dataset.communityTask;
    form?.remove();
    form=document.createElement('section');form.className='export-ready';form.setAttribute('aria-label',uiText('社区发行'));
    form.innerHTML=uiMarkup('<h3>发布到作品广场</h3><label class="field">作品标题<input name="title" maxlength="120"></label><label class="field">公开署名<input name="authorName" maxlength="80"></label><label class="field">作品简介<textarea name="description" maxlength="600"></textarea></label><label class="field">语言<select name="language"><option>zh-CN</option><option>en</option><option>ja-JP</option></select></label><label class="field">类型<select name="genre"><option value="visual-novel">视觉小说</option><option value="interactive-film">互动影游</option><option value="mystery">悬疑推理</option><option value="romance">恋爱与乙女</option><option value="rpg">叙事 RPG</option><option value="other">其他</option></select></label><label class="field">个人发布凭证或作者邀请码<input name="invite" type="password" autocomplete="off"></label><label><input name="rights" type="checkbox">我拥有作品及素材的分发授权，确认内容适合全年龄，并同意审核通过后公开试玩和下载。</label><p class="form-note">撤回将关闭线上访问，玩家已下载的副本仍可使用。</p><div class="form-actions"><button data-action="submit">上传并送审</button><button data-action="status">查询状态</button><button data-action="withdraw">撤回版本</button></div><p role="status" aria-live="polite"></p>');
    form.querySelector('[name=title]').value=project.title;
    panel.append(form);form.scrollIntoView({block:'nearest'});
    form.addEventListener('click',async click=>{
      const action=click.target.closest('[data-action]')?.dataset.action;if(!action)return;
      const section=click.currentTarget,task=taskId;
      const value=name=>section.querySelector('[name='+name+']').value.trim();
      const rightsConfirmed=section.querySelector('[name=rights]').checked;
      const status=section.querySelector('[role=status]');
      if(action==='submit' && (!rightsConfirmed || !value('title') || !value('authorName'))){status.textContent=uiText('请填写标题、署名并确认发布授权。');return;}
      if(action==='withdraw' && !window.confirm(uiText('撤回后，这个版本的试玩与下载链接将关闭。确认撤回？')))return;
      const buttons=section.querySelectorAll('button');
      for(const b of buttons)b.disabled=true;
      status.textContent=action==='submit'?uiText('正在上传并校验发行文件…'):uiText('正在连接作品广场…');
      try{
        const result=await api('/projects/'+project.id+'/community/'+action,{taskId:task,invite:value('invite'),title:value('title'),authorName:value('authorName'),description:value('description'),language:value('language'),genre:value('genre'),rightsConfirmed});
        status.textContent=labels[result.status]||result.status;
        if(result.shareUrl){const link=document.createElement('a');link.href=result.shareUrl;link.target='_blank';link.rel='noopener noreferrer';link.textContent=uiText(' 打开作品链接');status.append(link);}
      }catch(error){status.textContent=error.message;}finally{for(const b of buttons)b.disabled=false;}
    });
  });
}
