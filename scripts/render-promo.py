"""Render a bounded, asset-only trailer plan produced by the studio assistant.

Requires Pillow and FFmpeg/ffprobe. No model calls, network access or story writes.
"""
import argparse
import json
import re
import subprocess
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageEnhance

W, H = 1280, 720
GOLD = '#d7b679'
IVORY = '#fff6e5'


def run(command, log):
    with log.open('ab') as stream:
        result = subprocess.run(command, stdout=stream, stderr=stream)
    if result.returncode:
        raise RuntimeError(f'Render failed ({result.returncode}); see {log}')


def font(size, bold=False):
    return ImageFont.truetype('C:/Windows/Fonts/msyh' + ('bd' if bold else '') + '.ttc', size)


def cover(image, size=(W, H)):
    scale = max(size[0] / image.width, size[1] / image.height)
    image = image.resize((round(image.width * scale), round(image.height * scale)), Image.Resampling.LANCZOS)
    x, y = (image.width-size[0])//2, (image.height-size[1])//2
    return image.crop((x, y, x+size[0], y+size[1]))


def wrap(text, face, width):
    output = []
    for paragraph in text.splitlines():
        line = ''
        for char in paragraph:
            if line and face.getlength(line+char) > width:
                output.append(line)
                line = char
            else:
                line += char
        output.append(line)
    return output


def asset(root, filename):
    if not re.fullmatch(r'[a-f0-9]{64}\.(png|jpg|jpeg|webp|flac|wav|mp3|ogg|mp4)', filename):
        raise ValueError('Plan contains an invalid asset filename')
    path = root / filename
    if not path.is_file():
        raise FileNotFoundError(path)
    return path


def camera_transform(motion, frame, frames, size):
    """Inverse sampling transform, with continuous pixel positions throughout.

    zoompan rounds its crop origin (and chroma alignment) before scaling. That
    turns slow motion into alternating stationary frames and one-pixel jumps.
    A single bicubic affine sample retains fractional position and scale.
    """
    width, height = size
    t = frame / max(frames-1, 1)
    t = t*t*(3-2*t)  # Ease the beginning/end without discontinuous velocity.
    zoom = 1+.055*t if motion == 'push-in' else 1.045 if motion.startswith('pan') else 1
    gap_x, gap_y = width-width/zoom, height-height/zoom
    x = gap_x*t if motion == 'pan-right' else gap_x*(1-t) if motion == 'pan-left' else gap_x/2
    return (1/zoom, 0, x, 0, 1/zoom, gap_y/2)


def static_frame(canvas, overlay, motion, frame, frames):
    moved = canvas.transform(canvas.size, Image.Transform.AFFINE,
                             camera_transform(motion, frame, frames, canvas.size),
                             resample=Image.Resampling.BICUBIC)
    return Image.alpha_composite(moved.convert('RGBA'), overlay).convert('RGB')


def render_static(ffmpeg, canvas, overlay, shot, frames, fps, encoder, clip, log):
    duration = shot['durationSeconds']
    command = [ffmpeg, '-hide_banner', '-loglevel', 'warning', '-y',
               '-f', 'rawvideo', '-pixel_format', 'rgb24', '-video_size', f'{W}x{H}',
               '-framerate', str(fps), '-i', 'pipe:0', '-vf',
               f'fade=t=in:st=0:d=0.25,fade=t=out:st={duration-.3}:d=0.3',
               '-an', '-frames:v', str(frames), '-fps_mode', 'cfr', *encoder, str(clip)]
    with log.open('ab') as stream:
        process = subprocess.Popen(command, stdin=subprocess.PIPE, stdout=stream, stderr=stream)
        try:
            for frame in range(frames):
                process.stdin.write(static_frame(canvas, overlay, shot['motion'], frame, frames).tobytes())
        except Exception:
            process.kill()
            process.wait()
            raise
        finally:
            process.stdin.close()
        if process.wait():
            raise RuntimeError(f'Render failed; see {log}')


def artwork(shot, image, background, index, count):
    character = shot['role'] == 'character'
    if character:
        canvas = ImageEnhance.Brightness(cover(background).filter(ImageFilter.GaussianBlur(12))).enhance(.43).convert('RGBA')
        portrait = image.convert('RGBA')
        portrait.thumbnail((660, 690), Image.Resampling.LANCZOS)
        canvas.alpha_composite(portrait, (690+(590-portrait.width)//2, H-portrait.height))
    else:
        canvas = cover(image).convert('RGBA')
    overlay = Image.new('RGBA', (W, H))
    draw = ImageDraw.Draw(overlay)
    # Gradients leave the artwork visible while keeping Chinese text readable.
    if character:
        for x in range(W):
            alpha = round(200*max(0, 1-x/950))
            draw.line((x, 0, x, H), fill=(10, 23, 42, alpha))
        top, text_width = 198, 550
    else:
        for y in range(260, H):
            draw.line((0, y, W, y), fill=(10, 23, 42, round(220*(y-260)/(H-260))))
        top, text_width = 470, 1115
    draw.text((76, top-55), 'HEART DRAFT  /  VISUAL NOVEL', font=font(17), fill=GOLD)
    draw.line((76, top-15, 148, top-15), fill=GOLD, width=2)
    head_font = font(42, True)
    for line in wrap(shot['headline'], head_font, text_width):
        draw.text((76, top), line, font=head_font, fill=IVORY, stroke_width=1)
        top += 60
    top += 12
    body_font = font(26)
    for line in wrap(shot['subtitle'], body_font, text_width):
        draw.text((78, top), line, font=body_font, fill=IVORY)
        top += 40
    if top > H-20:
        raise ValueError(f'Shot {index+1} text exceeds the frame; shorten the plan')
    draw.text((W-110, 42), f'{index+1:02d} / {count:02d}', font=font(17), fill=GOLD)
    return canvas, overlay


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--plan', required=True)
    parser.add_argument('--assets', required=True)
    parser.add_argument('--output', required=True)
    parser.add_argument('--ffmpeg', required=True)
    parser.add_argument('--video', help='Optional real generated video used for the first shot')
    args = parser.parse_args()
    plan = json.loads(Path(args.plan).read_text(encoding='utf-8-sig'))
    seconds, fps = plan['durationSeconds'], plan['fps']
    if not 0 < seconds < 60 or fps not in (24, 25, 30):
        raise ValueError('Trailer must be shorter than one minute, at 24/25/30 fps')
    shots = plan['shots']
    if not shots or len(shots) > 12 or sum(s['durationSeconds'] for s in shots) != seconds:
        raise ValueError('Invalid shot count or total duration')
    if any(not 1 <= s['durationSeconds'] <= 10 or s['motion'] not in ('push-in', 'pan-left', 'pan-right', 'hold') for s in shots):
        raise ValueError('Invalid shot duration or motion')
    root = Path(args.assets).resolve()
    output = Path(args.output).resolve()
    output.parent.mkdir(parents=True, exist_ok=True)
    work = output.parent / (output.stem+'-render')
    work.mkdir(exist_ok=True)
    ffmpeg, log = str(Path(args.ffmpeg).resolve()), work/'ffmpeg.log'
    log.write_text('', encoding='utf-8')
    background = Image.open(asset(root, shots[1]['assetFilename'])).convert('RGB')
    clips, cards = [], []
    encoder = ['-c:v', 'libopenh264', '-b:v', '4500k', '-pix_fmt', 'yuv420p', '-threads', '2']
    for i, shot in enumerate(shots):
        canvas, overlay = artwork(shot, Image.open(asset(root, shot['assetFilename'])), background, i, len(shots))
        bg, typography = work/f'{i:02d}-art.png', work/f'{i:02d}-type.png'
        canvas.save(bg);overlay.save(typography)
        still = Image.alpha_composite(canvas, overlay).convert('RGB')
        still.save(work/f'{i:02d}-preview.jpg', quality=92);cards.append(still)
        duration = shot['durationSeconds'];frames = round(duration*fps)
        clip = work/f'{i:02d}.mp4'
        command = [ffmpeg, '-hide_banner', '-loglevel', 'warning', '-y']
        if i == 0 and args.video:
            command += ['-i', str(Path(args.video).resolve()), '-loop', '1', '-framerate', str(fps), '-i', str(typography)]
            base = f'[0:v]scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},fps={fps},setsar=1,setpts=PTS-STARTPTS[b];'
            filters = base+f'[b][1:v]overlay=0:0,fade=t=in:st=0:d=0.25,fade=t=out:st={duration-.3}:d=0.3,format=yuv420p[v]'
            command += ['-filter_complex_threads', '1', '-filter_complex', filters, '-map', '[v]', '-an', '-frames:v', str(frames), '-fps_mode', 'cfr', *encoder, str(clip)]
            run(command, log)
        else:
            render_static(ffmpeg, canvas, overlay, shot, frames, fps, encoder, clip, log)
        clips.append(clip)
        print(json.dumps({'shot': i+1, 'of': len(shots), 'file': str(clip)}), flush=True)
    concat = work/'concat.txt'
    concat.write_text(''.join("file '"+p.as_posix().replace("'", "'\\''")+"'\n" for p in clips), encoding='utf-8')
    music = asset(root, plan['musicFilename'])
    run([ffmpeg, '-hide_banner', '-loglevel', 'warning', '-y', '-f', 'concat', '-safe', '0', '-i', str(concat), '-stream_loop', '-1', '-i', str(music), '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-af', f'volume=0.48,afade=t=in:st=0:d=1.2,afade=t=out:st={seconds-2}:d=2', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-t', str(seconds), '-movflags', '+faststart', str(output)], log)
    probe = Path(ffmpeg).with_name('ffprobe.exe')
    details = json.loads(subprocess.check_output([str(probe), '-v', 'error', '-count_frames', '-show_streams', '-show_format', '-of', 'json', str(output)]))
    video = next(s for s in details['streams'] if s['codec_type'] == 'video')
    audio = next(s for s in details['streams'] if s['codec_type'] == 'audio')
    if abs(float(details['format']['duration'])-seconds) > .1 or (video['width'], video['height']) != (W, H):
        raise ValueError('Encoded duration or resolution mismatch')
    if int(video['nb_read_frames']) != round(seconds*fps) or video['avg_frame_rate'] != f'{fps}/1':
        raise ValueError('Encoded frame count or frame rate mismatch')
    sheet = Image.new('RGB', (W, 360*2), '#15263d')
    for i, frame in enumerate(cards):
        sheet.paste(frame.resize((320, 180)), ((i%4)*320, (i//4)*360+90))
    sheet.save(output.parent/'trailer-contact.jpg', quality=94)
    receipt = {'file': str(output), 'durationSeconds': float(details['format']['duration']), 'width': W, 'height': H, 'fps': video['avg_frame_rate'], 'frames': int(video['nb_read_frames']), 'videoCodec': video['codec_name'], 'audioCodec': audio['codec_name'], 'bytes': output.stat().st_size, 'generatedVideoUsed': bool(args.video), 'generatedVideoSource': str(Path(args.video).resolve()) if args.video else None, 'plan': str(Path(args.plan).resolve()), 'renderer': 'Pillow subpixel affine camera + FFmpeg OpenH264/AAC', 'storyModified': False}
    output.with_suffix('.receipt.json').write_text(json.dumps(receipt, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps(receipt, ensure_ascii=False), flush=True)


if __name__ == '__main__':
    main()
