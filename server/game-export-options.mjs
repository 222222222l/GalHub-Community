import {assert} from './util.mjs';

export const NATIVE_EXPORT_VERSION='native-html-episodes-5';
export const EXPORT_PRESETS={
  original:{background:{format:'original',quality:90,maxEdge:0},portrait:{format:'original',quality:90,maxEdge:0},voiceAudio:{format:'original',bitrate:96,mono:true},bgmAudio:{format:'original',bitrate:160,mono:false}},
  balanced:{background:{format:'webp',quality:88,maxEdge:1920},portrait:{format:'webp',quality:90,maxEdge:1600},voiceAudio:{format:'mp3',bitrate:96,mono:true},bgmAudio:{format:'mp3',bitrate:160,mono:false}},
  light:{background:{format:'webp',quality:75,maxEdge:1280},portrait:{format:'webp',quality:82,maxEdge:1024},voiceAudio:{format:'mp3',bitrate:64,mono:true},bgmAudio:{format:'mp3',bitrate:96,mono:false}}
};
export function validateExportOptions(input={}){
  assert(input&&typeof input==='object'&&!Array.isArray(input),'导出选项无效');
  assert(Object.keys(input).every(k=>['preset','voices','portraits','backgrounds','bgm','sfx','gallery','background','portrait','voiceAudio','bgmAudio'].includes(k)),'包含未知导出选项');
  const preset=input.preset??'original';assert(EXPORT_PRESETS[preset],'导出预设无效');
  const out={preset};
  for(const key of ['voices','portraits','backgrounds','bgm','sfx','gallery']){assert(input[key]===undefined||typeof input[key]==='boolean','导出开关必须为布尔值：'+key);out[key]=input[key]??true;}
  for(const key of ['background','portrait']){
    const v=input[key]??{};assert(v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>['format','quality','maxEdge'].includes(k)),'图像压缩选项无效');
    const p={...EXPORT_PRESETS[preset][key],...v};
    assert(['original','webp'].includes(p.format),'图像格式无效');
    assert(Number.isInteger(p.quality)&&p.quality>=30&&p.quality<=100,'图像质量应为 30–100');
    assert(p.maxEdge===0||Number.isInteger(p.maxEdge)&&p.maxEdge>=256&&p.maxEdge<=8192,'最长边应为 256–8192，或 0 保持原尺寸');out[key]=p;
  }
  for(const key of ['voiceAudio','bgmAudio']){
    const v=input[key]??{};assert(v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>['format','bitrate','mono'].includes(k)),'音频压缩选项无效');
    const p={...EXPORT_PRESETS[preset][key],...v};assert(['original','mp3'].includes(p.format),'音频导出格式无效');
    assert([32,48,64,80,96,128,160,192,256,320].includes(p.bitrate),'音频码率应为 32/48/64/80/96/128/160/192/256/320 kbps');
    assert(typeof p.mono==='boolean','音频单声道选项必须为布尔值');out[key]=p;
  }
  return out;
}

// Only a playback projection is changed. Source events, files and revisions stay intact.
export function filterExportMedia(story,characters,gallery,options){
  const stage=s=>{if(!s)return;if(!options.portraits)s.actors=[];if(!options.backgrounds)s.background=null;if(!options.bgm)s.bgm=null;if(!options.sfx)s.sfx=null;};
  for(const session of story.sessions)for(const f of session.frames){
    for(const key of Object.keys(f.assets||{}))if(({background:!options.backgrounds,cg:!options.backgrounds,portrait:!options.portraits,bgm:!options.bgm,sfx:!options.sfx,voice:!options.voices})[key])delete f.assets[key];
    if(!options.voices)f.voices={};stage(f.composition);for(const c of Object.values(f.shotCues||{}))stage(c.stage);
    for(const c of Object.values(f.audioCues||{})){if(!options.bgm)c.bgm=null;if(!options.sfx)c.sfx=null;}
    f.audioRegions=(f.audioRegions||[]).filter(r=>options[r.kind]);
  }
  if(!options.portraits)for(const c of characters){delete c.portrait;delete c.designPortrait;c.portraitVariants=[];}
  return options.gallery?gallery.filter(s=>({portraits:options.portraits,backgrounds:options.backgrounds,cg:options.backgrounds,bgm:true})[s.id]).map(s=>({...s,entries:s.entries.filter(e=>s.id!=='bgm'||(e.kind==='voice'?options.voices:e.kind==='sfx'?options.sfx:options.bgm))})):[];
}
