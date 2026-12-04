// Classic script loaded in <head>: applies the cached editor skin before first paint.
(function(){
  var root=document.documentElement;
  try{
    var cached=JSON.parse(localStorage.getItem('gal-studio-skin-vars')||'null');
    if(cached&&cached.vars&&typeof cached.vars==='object'){
      for(var key in cached.vars)if(/^--[a-z0-9-]+$/.test(key)&&typeof cached.vars[key]==='string')root.style.setProperty(key,cached.vars[key]);
      root.dataset.theme=cached.scheme==='light'?'light':'dark';
      if(typeof cached.id==='string')root.dataset.skin=cached.id;
      return;
    }
    root.dataset.theme=localStorage.getItem('gal-studio-theme')==='light'?'light':'dark';
  }catch(e){root.dataset.theme='dark';}
})();
