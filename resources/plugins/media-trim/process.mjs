import {spawn} from 'node:child_process';
import {readFile,stat,mkdtemp,rm} from 'node:fs/promises';
import {join,dirname,extname} from 'node:path';
import {tmpdir} from 'node:os';

const LIMIT=512*1024*1024;
function run(command,args,{signal,timeout=120000}={}){
  return new Promise((resolve,reject)=>{
    const child=spawn(command,args,{windowsHide:true,stdio:['ignore','pipe','pipe'],signal});
    let output='',error,timedOut=false;
    const timer=setTimeout(()=>{timedOut=true;child.kill();},timeout);timer.unref();
    child.stdout.on('data',chunk=>{output+=chunk;if(output.length>512*1024)child.kill();});
    child.stderr.on('data',()=>{});
    child.on('error',value=>{error=value;});
    child.on('close',code=>{clearTimeout(timer);
      if(signal?.aborted)return reject(Error('媒体裁切已取消'));
      if(timedOut)return reject(Error('媒体裁切超时，请缩短片段后重试'));
      if(error||code!==0)return reject(Error('本地媒体处理失败，请检查源文件和 FFmpeg 配置'));
      resolve(output);
    });
  });
}
const formats={'.wav':'wav','.mp3':'mp3','.ogg':'ogg','.flac':'flac','.m4a':'mov','.mp4':'mov','.webm':'matroska'};

export function activate({assert, ffmpegCandidates}) {
  let capability;
  function tools() {
    capability ??= (async () => {
      for (const command of await ffmpegCandidates()) {
        try {
          const encoders = await run(command, ['-hide_banner', '-encoders'], {timeout: 8000});
          const probe = dirname(command) === '.' ? 'ffprobe' : join(dirname(command), 'ffprobe' + (extname(command) === '.exe' ? '.exe' : ''));
          await run(probe, ['-version'], {timeout: 8000});
          const videoEncoder = ['libx264', 'libopenh264'].find(name => new RegExp('\\s' + name + '\\s').test(encoders));
          return {command, probe, videoEncoder, audio: /\spcm_s16le\s/.test(encoders), video: !!videoEncoder && /\saac\s/.test(encoders)};
        } catch {}
      }
      return {audio: false, video: false};
    })();
    return capability;
  }

  async function capabilities() {
    const cap = await tools();
    return {audio: cap.audio, video: cap.video, audioFormat: 'wav', videoFormat: 'mp4'};
  }

  async function inspectMediaFile(filename, {signal} = {}) {
    const cap = await tools();
    assert(cap.probe, '音视频裁切需要 FFmpeg 和 FFprobe，请配置本地 ffmpegPath', 503);
    const format = formats[extname(filename)];
    assert(format, '此音视频格式暂不支持裁切');
    const info = JSON.parse(await run(cap.probe, ['-v', 'error', '-protocol_whitelist', 'file,pipe', '-f', format,
      '-show_entries', 'format=duration:stream=codec_type,duration,width,height', '-of', 'json', filename], {signal, timeout: 15000}));
    const duration = Number(info.format?.duration) || Math.max(0, ...(info.streams || []).map(stream => Number(stream.duration) || 0));
    assert(Number.isFinite(duration) && duration > 0, '无法读取媒体时长，请检查文件是否完整');
    return {duration, streams: info.streams || []};
  }

  async function trimMediaFile({filename, start, end, video, signal}) {
    assert(Number.isFinite(start) && Number.isFinite(end) && start >= 0 && end > start && end - start >= .02, '请设置有效起止时间，片段至少 0.02 秒');
    const cap = await tools();
    assert(video ? cap.video : cap.audio, video ? '视频裁切需要 FFmpeg 的 H.264 和 AAC 编码器' : '音频裁切需要 FFmpeg 的 WAV 编码器', 503);
    assert((await stat(filename)).size <= LIMIT, '源媒体超过 512 MiB，请先缩小', 413);
    const source = await inspectMediaFile(filename, {signal});
    assert(end <= source.duration + .005, '结束时间超出源媒体时长');
    assert(source.streams.some(stream => stream.codec_type === (video ? 'video' : 'audio')), '源文件没有对应的音频或视频轨道');
    end = Math.min(end, source.duration);
    const duration = end - start;
    assert(duration >= .02, '片段至少需要 0.02 秒');
    const dir = await mkdtemp(join(tmpdir(), 'gal-media-trim-'));
    try {
      const output = join(dir, video ? 'clip.mp4' : 'clip.wav');
      const args = ['-hide_banner', '-loglevel', 'error', '-nostdin', '-y', '-protocol_whitelist', 'file,pipe', '-f', formats[extname(filename)],
        '-i', filename, '-ss', String(start), '-t', String(duration), '-map_metadata', '-1', '-map_chapters', '-1', '-sn', '-dn'];
      if (video) {
        args.push('-map', '0:v:0', '-map', '0:a:0?', '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2,setpts=PTS-STARTPTS', '-c:v', cap.videoEncoder,
          '-pix_fmt', 'yuv420p', ...(cap.videoEncoder === 'libx264' ? ['-preset', 'veryfast', '-crf', '18'] : ['-b:v', '8M']),
          '-c:a', 'aac', '-b:a', '192k', '-af', 'asetpts=PTS-STARTPTS', '-movflags', '+faststart');
      } else {
        args.push('-map', '0:a:0', '-vn', '-c:a', 'pcm_s16le', '-af', 'asetpts=PTS-STARTPTS');
      }
      args.push('-threads', '2', '-fs', String(LIMIT + 4096), output);
      await run(cap.command, args, {signal});
      signal?.throwIfAborted();
      const size = (await stat(output)).size;
      assert(size > 44 && size <= LIMIT, '裁切结果为空或超过 512 MiB');
      const actual = await inspectMediaFile(output, {signal});
      assert(Math.abs(actual.duration - duration) < (video ? .15 : .02), '裁切时长与选区不符，请检查源文件');
      return {bytes: await readFile(output), mime: video ? 'video/mp4' : 'audio/wav', extension: video ? '.mp4' : '.wav',
        trim: {start, end, duration: actual.duration, sourceDuration: source.duration}};
    } finally {
      await rm(dir, {recursive: true, force: true});
    }
  }

  return {run: trimMediaFile, capabilities, inspectMediaFile};
}
