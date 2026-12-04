export default function createHoldout(params) {
  const side=(prefix)=>Array.from({length:params[prefix+'Count']},(_,i)=>({
    id:prefix+i,name:params[prefix+'Name'+i],max:params[prefix+'Hp'+i]
  }));
  const allies=side('ally'), foes=side('foe'), units=[...allies,...foes];
  const initial=()=>({round:1,stock:params.stock,hp:Object.fromEntries(units.map(u=>[u.id,u.max])),
    ap:Object.fromEntries(allies.map(u=>[u.id,params.ap])),guard:[],log:'选择守卫、行动和目标。'});
  const bounded=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
  function restore(s){
    if(!bounded(s?.round,1,params.rounds)||!bounded(s.stock,0,params.stock)||
      !units.every(u=>bounded(s.hp?.[u.id],0,u.max))||!allies.every(u=>bounded(s.ap?.[u.id],0,params.ap))||
      !Array.isArray(s.guard)||!s.guard.every(id=>allies.some(u=>u.id===id)))return null;
    return {round:s.round,stock:s.stock,hp:{...s.hp},ap:{...s.ap},guard:[...s.guard],log:String(s.log||'').slice(0,1000)};
  }
  const living=(team,s)=>team.filter(u=>s.hp[u.id]>0);
  const moves=[{id:'attack',name:'攻击',cost:params.attackCost},{id:'guard',name:'防御',cost:params.guardCost},{id:'item',name:'使用补给',cost:params.itemCost}];
  function targets(s,actor,move){
    if(!actor||s.hp[actor.id]<=0||s.ap[actor.id]<move.cost)return [];
    if(move.id==='attack')return living(foes,s);
    if(move.id==='guard')return living(allies,s).filter(u=>!s.guard.includes(u.id)&&(params.guardTarget==='ally'||u.id===actor.id));
    return s.stock ? living(allies,s).filter(u=>s.hp[u.id]<u.max) : [];
  }
  function advance(s){
    const messages=[];
    for(const [i,enemy] of living(foes,s).entries()){
      const team=living(allies,s);
      if(!team.length)break;
      let target=team[0];
      if(params.policy==='weak')target=team.reduce((a,b)=>s.hp[a.id]<=s.hp[b.id]?a:b);
      if(params.policy==='rotate')target=team[(s.round-1+i)%team.length];
      const damage=Math.max(0,params.enemyDamage-(s.guard.includes(target.id)?params.block:0));
      s.hp[target.id]=Math.max(0,s.hp[target.id]-damage);
      if(!s.hp[target.id])s.ap[target.id]=0;
      messages.push(enemy.name+' → '+target.name+' −'+damage);
    }
    s.log=messages.join('，')+'。';
    if(!living(allies,s).length)return 'defeat';
    if(s.round===params.rounds)return 'held';
    s.round++;s.guard=[];
    for(const u of allies)s.ap[u.id]=s.hp[u.id]?params.ap:0;
  }
  function act(current,command){
    const s=restore(current);
    if(!s||!living(allies,s).length||!living(foes,s).length)return null;
    if(command==='end')return {state:s,outcome:advance(s)};
    if(!command || typeof command!=='object')return null;
    const actor=allies.find(u=>u.id===command.actor),move=moves.find(a=>a.id===command.move);
    const target=move && targets(s,actor,move).find(u=>u.id===command.target);
    if(!target)return null;
    s.ap[actor.id]-=move.cost;
    if(move.id==='attack')s.hp[target.id]=Math.max(0,s.hp[target.id]-params.damage);
    if(move.id==='guard')s.guard.push(target.id);
    if(move.id==='item'){s.stock--;s.hp[target.id]=Math.min(target.max,s.hp[target.id]+params.heal);}
    const effect=move.id==='guard'?'本回合减伤 '+params.block:'生命 '+current.hp[target.id]+' → '+s.hp[target.id];
    s.log=actor.name+' · '+move.name+' → '+target.name+'（'+effect+'）。';
    return {state:s,outcome:living(foes,s).length?undefined:'victory'};
  }
  function draw(root,state,submit) {
    const el=(tag,txt)=>{const e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;return e;};
    const panel=el('section');panel.dataset.encounter='holdout';panel.setAttribute('aria-label','守点战场');
    const css=el('style');
    css.textContent=`
      #published-choices:has([data-encounter]){top:9%;left:6%;right:6%;max-width:740px;margin:auto;max-height:58%}
      [data-encounter]{box-sizing:border-box;background:#182b30;color:#f5f4eb;border:1px solid #64817a;border-radius:12px;
        padding:clamp(10px,2vw,18px);display:grid;gap:10px;font:14px/1.45 system-ui;text-align:left;color-scheme:dark}
      [data-encounter] header{position:static;display:flex;align-items:center;justify-content:space-between;color:inherit}
      [data-encounter] header strong{font-size:18px}
      [data-encounter] .teams{display:grid;grid-template-columns:1fr 1fr;gap:12px}
      [data-encounter] [data-roster]{background:#233b40;border-radius:8px;padding:8px 10px;min-width:0}
      [data-encounter] [data-roster] b{font-size:12px;color:#a7d9cb}
      [data-encounter] [data-roster="foe"] b{color:#efbea3}
      [data-encounter] .unit{overflow-wrap:anywhere;margin-top:3px}
      [data-encounter] .track{background:#13272b;height:4px;margin:2px 0 5px}
      [data-encounter] .track i{display:block;height:100%;background:#7ec6ad}
      [data-encounter] [data-roster="foe"] .track i{background:#dba281}
      [data-encounter] [role="status"]{font-size:13px;color:#d2dfdc}
      [data-encounter] .commands{display:flex;gap:6px;flex-wrap:wrap;align-items:end}
      [data-encounter] label{display:grid;gap:2px;font-size:12px;color:#c5d5d1;flex:1;min-width:72px}
      [data-encounter] select{min-height:32px;max-width:100%;background:#223b40;color:#fff;border:1px solid #718b86;border-radius:5px}
      [data-encounter] .commands button,#published-choices [data-encounter] button{min-height:32px;background:#a5d5bf;border:0;border-radius:5px;color:#172723;padding:5px 10px;cursor:pointer}
      [data-encounter] .commands button:last-child,#published-choices [data-encounter] button:last-child{color:#f5f4eb;background:#354c50}
      [data-encounter] .commands button:disabled{opacity:.55}
    `;
    const heading=el('header');heading.append(el('strong','守点 · 第 '+state.round+' / '+params.rounds+' 回合'),el('span','补给 × '+state.stock));
    const teams=el('div');teams.className='teams';panel.append(css,heading,teams);
    for(const [team,title] of [[allies,'守卫'],[foes,'对手']]){
      const roster=el('div');roster.dataset.roster=team===allies?'ally':'foe';roster.append(el('b',title));
      for(const u of team){
        const row=el('div',u.name+' '+state.hp[u.id]+'/'+u.max+(team===allies?' · '+state.ap[u.id]+' AP':'')+
          (state.hp[u.id]===0?' · 倒下':state.guard.includes(u.id)?' · 防御':''));
        row.className='unit';
        const track=el('div'),fill=el('i');track.className='track';track.setAttribute('aria-hidden','true');
        fill.style.width=(state.hp[u.id]*100/u.max)+'%';track.append(fill);roster.append(row,track);
      }
      teams.append(roster);
    }
    const feedback=el('div',state.log);feedback.setAttribute('role','status');panel.append(feedback);
    const controls=el('div');controls.className='commands';panel.append(controls);
    function select(label){
      const field=el('label',label+' '),input=el('select');input.setAttribute('aria-label',label);field.append(input);controls.append(field);return input;
    }
    const actor=select('守卫'),move=select('行动'),target=select('目标');
    const confirm=el('button','执行行动'),end=el('button','结束回合');confirm.type=end.type='button';
    const options=(input,rows)=>input.replaceChildren(...rows.map(([id,name,disabled])=>{
      const o=el('option',name);o.value=id;o.disabled=!!disabled;return o;
    }));
    options(actor,living(allies,state).map(u=>[u.id,u.name+' · '+state.ap[u.id]+' AP']));
    const available=living(allies,state).find(u=>moves.some(m=>targets(state,u,m).length));
    if(available)actor.value=available.id;
    function selectTarget(){
      const unit=allies.find(u=>u.id===actor.value),action=moves.find(m=>m.id===move.value);
      const candidates=action?targets(state,unit,action):[];
      options(target,candidates.map(u=>[u.id,u.name]));confirm.disabled=!candidates.length;
    }
    function selectMove(){
      const unit=allies.find(u=>u.id===actor.value);
      options(move,moves.map(m=>[m.id,m.name+' · '+m.cost+' AP',!targets(state,unit,m).length]));
      move.value=moves.find(m=>targets(state,unit,m).length)?.id||'';
      selectTarget();
    }
    actor.onchange=selectMove;move.onchange=selectTarget;selectMove();
    confirm.onclick=()=>submit({actor:actor.value,move:move.value,target:target.value});
    end.title='结束我方行动，结算存活对手的行动';end.onclick=()=>submit('end');controls.append(confirm,end);root.append(panel);
  }
  return {initial,restore,act,draw};
}
