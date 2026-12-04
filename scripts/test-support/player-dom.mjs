// Minimal event-bubbling DOM for deterministic player tests, no browser service.
export function playerDOM(){
  const timers=new Map(),storage=new Map(),errors=[];let nextTimer=0;
  class Element{
    constructor(tag){this.tagName=tag.toUpperCase();this.children=[];this.parentElement=null;this.dataset={};this.style={setProperty(){}};this.className='';this.attributes={};this.listeners={};this.hidden=false;this.paused=true;this._text='';this.classList={toggle:(name,on)=>{const set=new Set(this.className.split(/\s+/).filter(Boolean));if(on??!set.has(name))set.add(name);else set.delete(name);this.className=[...set].join(' ');},contains:name=>this.className.split(/\s+/).includes(name)};}
    set textContent(value){this._text=String(value);this.replaceChildren();}get textContent(){return this._text+this.children.map(c=>c.textContent).join('');}
    append(...nodes){for(let node of nodes){if(typeof node==='string'){const text=new Element('text');text.textContent=node;node=text;}node.remove();node.parentElement=this;this.children.push(node);}}
    replaceChildren(...nodes){for(const node of this.children)node.parentElement=null;this.children=[];this.append(...nodes);}
    remove(){if(this.parentElement)this.parentElement.children=this.parentElement.children.filter(c=>c!==this);this.parentElement=null;}
    matches(selector){if(selector.startsWith('#'))return this.id===selector.slice(1);if(selector.startsWith('.'))return this.classList.contains(selector.slice(1));const data=selector.match(/^\[data-([a-z-]+)="(.+)"\]$/);if(data)return this.dataset[data[1].replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]===data[2];return this.tagName===selector.toUpperCase();}
    closest(selector){return selector.split(',').map(s=>s.trim()).some(s=>this.matches(s))?this:this.parentElement?.closest(selector)||null;}
    querySelectorAll(selector){const output=[];for(const child of this.children){if(selector.split(',').some(s=>child.matches(s.trim())))output.push(child);output.push(...child.querySelectorAll(selector));}return output;}
    querySelector(selector){const parts=selector.split(' ');if(parts.length>1)return this.querySelector(parts.shift())?.querySelector(parts.join(' '))||null;return this.querySelectorAll(selector)[0]||null;}
    setAttribute(name,value){this.attributes[name]=String(value);}getAttribute(name){return this.attributes[name]??this[name]??null;}removeAttribute(name){delete this.attributes[name];delete this[name];}
    addEventListener(type,fn){(this.listeners[type]||=[]).push(fn);}focus(){document.activeElement=this;}
    dispatch(type,event){this['on'+type]?.(event);for(const fn of this.listeners[type]||[])fn(event);if(!event.stopped)this.parentElement?.dispatch(type,event);}
    click(){if(this.disabled)return;this.dispatch('click',{target:this,stopped:false,stopPropagation(){this.stopped=true;},preventDefault(){}});}
    pause(){this.paused=true;}play(){this.paused=false;return Promise.resolve();}
    requestFullscreen(){document.fullscreenElement=this;return Promise.resolve();}
    checkValidity(){return Number(this.value)>=Number(this.min)&&Number(this.value)<=Number(this.max);}
  }
  const document={body:new Element('body'),createElement:tag=>new Element(tag),createTextNode:text=>{const e=new Element('text');e.textContent=text;return e;},querySelector:s=>document.body.querySelector(s),getElementById:id=>document.body.querySelector('#'+id),addEventListener(){},exitFullscreen(){this.fullscreenElement=null;return Promise.resolve();}};
  const globals={document,window:{addEventListener(){}},localStorage:{getItem:key=>storage.get(key)||null,setItem:(key,value)=>storage.set(key,value)},setInterval:(fn,ms)=>{const id=++nextTimer;timers.set(id,{fn,ms});return id;},clearInterval:id=>timers.delete(id),alert:message=>errors.push(message)};
  function append(parent,tag,id){const e=document.createElement(tag);e.id=id;parent.append(e);return e;}
  const host=append(document.body,'main','stage');append(host,'img','bg');append(host,'div','actors');const header=append(host,'header','header');append(header,'strong','title');append(header,'span','location');const footer=append(host,'footer','footer'),article=append(footer,'article','article');for(const id of ['speaker','text','route'])append(article,'p',id);const nav=append(footer,'nav','nav');for(const id of ['prev','next','auto','save','load','sound','fullscreen'])append(nav,'button',id);append(footer,'small','progress');append(host,'audio','music');append(host,'audio','effect');append(host,'audio','voice');
  return {globals,document,host,timers,storage,errors,append};
}
