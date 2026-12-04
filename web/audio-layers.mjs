// Self-contained: also embedded in exported games. Every effect owns its channel.
export function createAudioLayers(makeAudio=()=>new Audio()){
 const channels=new Map();
 function stop(){for(const {audio} of channels.values()){audio.pause();audio.removeAttribute('src');}channels.clear();}
 function sync(items,enabled=true,prefix=''){
  if(!enabled){stop();return;}
  const keep=new Set(items.map(item=>prefix+'/'+item.id));
  for(const [key,{audio}] of channels)if(!keep.has(key)){audio.pause();audio.removeAttribute('src');channels.delete(key);}
  for(const item of items){const key=prefix+'/'+item.id,old=channels.get(key);if(old?.src===item.src){old.audio.volume=item.volume;old.audio.loop=!!item.loop;continue;}
   if(old)old.audio.pause();const audio=makeAudio();audio.src=item.src;audio.loop=!!item.loop;audio.volume=item.volume;channels.set(key,{audio,src:item.src});Promise.resolve(audio.play()).catch(()=>{});
  }
 }
 return {sync,stop};
}
