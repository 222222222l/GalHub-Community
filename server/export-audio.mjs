import {spawn} from 'node:child_process';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {assert} from './util.mjs';
import {ffmpegCandidates} from './workspace.mjs';

function run(command,args,{signal,timeout=120000}={}){return new Promise((resolve,reject)=>{
  const child=spawn(command,args,{windowsHide:true,stdio:['ignore','pipe','pipe'],signal}),chunks=[];let size=0,processError;
  const timer=setTimeout(()=>child.kill(),timeout);timer.unref();
  child.stdout.on('data',b=>{size+=b.length;if(size<1024*1024)chunks.push(b);else child.kill();});
  // FFmpeg diagnostics may include private input metadata. Return a bounded product error.
  child.stderr.on('data',()=>{});
  child.on('error',error=>{processError=error;});
  child.on('close',code=>{clearTimeout(timer);if(processError)return reject(processError);code===0?resolve(Buffer.concat(chunks).toString()):reject(Error('本地音频压缩失败，请检查源音频或改选保留原音频'));});
});}
let capability;
export async function exportAudioCapabilities(){
  capability??=(async()=>{
    for(const command of await ffmpegCandidates())try{
      const help=await run(command,['-hide_banner','-h','encoder=libmp3lame'],{timeout:8000});
      if(help.includes('Encoder libmp3lame'))return {mp3:true,command};
    }catch{}
    return {mp3:false};
  })();return capability;
}
export async function compressExportAudio(bytes,mime,options,{signal}={}){
  const cap=await exportAudioCapabilities();assert(cap.mp3,'音频压缩需要 FFmpeg/libmp3lame；可配置 GAL_STUDIO_FFMPEG 或 workspace.local.json 的 ffmpegPath，或保留原音频');
  const format={'audio/wav':'wav','audio/x-wav':'wav','audio/mpeg':'mp3','audio/mp3':'mp3','audio/flac':'flac','audio/ogg':'ogg','audio/mp4':'mov','audio/aac':'aac'}[mime];
  assert(format,'此音频格式暂不支持压缩，请选择保留原音频');
  signal?.throwIfAborted();const dir=await mkdtemp(join(tmpdir(),'gal-export-audio-'));
  try{
    const source=join(dir,'input'),output=join(dir,'output.mp3');await writeFile(source,bytes,{mode:0o600});
    await run(cap.command,['-hide_banner','-loglevel','error','-nostdin','-y','-protocol_whitelist','file,pipe','-f',format,'-i',source,'-map','0:a:0','-vn','-sn','-dn','-map_metadata','-1','-c:a','libmp3lame','-b:a',String(options.bitrate)+'k','-ar','44100',...(options.mono?['-ac','1']:[]),'-threads','2','-write_xing','1','-id3v2_version','3',output],{signal});
    signal?.throwIfAborted();const encoded=await readFile(output);
    assert(encoded.length>4&&(encoded.toString('ascii',0,3)==='ID3'||encoded[0]===255&&(encoded[1]&224)===224),'MP3 编码结果无效');
    // Do not enlarge already compressed clips. The receipt reports retained originals.
    return encoded.length<bytes.length?{bytes:encoded,mime:'audio/mpeg',compressed:true}:{bytes,mime,compressed:false};
  }finally{await rm(dir,{recursive:true,force:true});}
}
