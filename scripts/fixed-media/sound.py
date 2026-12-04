"""Standalone Stable Audio 3 SFX and YuE2 instrumental recipes."""
import json
import os
import shutil
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

from audio_assets import ASSETS, SCORE_CONVERTER, installed_source, weight_args
from model_store import HOME, fetch, weight
from bgm_style import instrumental_style

def source(name):
    owner, rev, sha = ASSETS["sources"][name]
    path = installed_source(name)
    if not path.is_dir():
        HOME.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(dir=HOME) as tmp:
            archive = fetch(Path(tmp)/"code.zip", [f"https://codeload.github.com/{owner}/{name}/zip/{rev}"], sha)
            with zipfile.ZipFile(archive) as z:
                z.extractall(tmp)
            (Path(tmp)/path.name).rename(path)
    sys.path.insert(0, str(path))
    return path


def sfx(spec):
    source("stable-audio-3")
    from stable_audio_3.model import StableAudioModel
    from stable_audio_3.loading_utils import load_diffusion_cond
    from safetensors import safe_open
    main, enc, *configs = ASSETS["sfx"]
    checkpoint = weight(*weight_args(main))
    encoder = weight(*weight_args(enc))
    # Materialize just the encoder metadata next to a link to the existing weights.
    with tempfile.TemporaryDirectory(dir=HOME) as tmp:
        folder = Path(tmp)
        for entry in configs:
            name = Path(entry["remote"]).name
            path = weight(*weight_args(entry))
            if name=="model_config.json":
                config=json.loads(path.read_text("utf8"))
            else:
                shutil.copyfile(path,folder/name)
        try:
            (folder/"model.safetensors").symlink_to(encoder)
        except OSError:
            try:
                os.link(encoder,folder/"model.safetensors")
            except OSError:
                shutil.copyfile(encoder,folder/"model.safetensors")
        with safe_open(encoder,framework="pt") as data:
            (folder/"tokenizer.model").write_bytes(data.get_tensor("spiece_model").numpy().tobytes())
        config["model"]["conditioning"]["configs"][0]["config"].update(model_path=str(folder),subfolder=None)
        model=load_diffusion_cond(config,str(checkpoint),device="cuda",model_half=True)
        pipeline=StableAudioModel(model,config,"cuda",True)
        print("GAL_INFERENCE",flush=True)
        audio=pipeline.generate(prompt=spec["prompt"],duration=5,steps=8,cfg_scale=1,seed=spec["seed"])
        return audio[0],model.sample_rate


def music(spec):
    package=source("ai-toolkit")
    sys.path.insert(0,str(package/"extensions_built_in/audio_models/yue2"))
    from src.model import YuE2Model, CONTEXT
    from src.tokenizer import YuE2TextTokenizer
    from src.pipeline import YuE2Pipeline
    from src.vae import YuE2VAE
    import torch
    from safetensors.torch import load_file
    path = weight(*weight_args(ASSETS["bgm"][0]))
    state=load_file(str(path))
    tok=YuE2TextTokenizer(state.pop("text_encoders.yue2_tokenizer_json").numpy().tobytes())
    model=YuE2Model.load_from_state_dict(state,dtype=torch.bfloat16).eval().cuda()
    vae=YuE2VAE.load_from_state_dict({k[4:]:v for k,v in state.items() if k.startswith("vae.")},dtype=torch.float32).eval().cuda()
    del state
    pipeline=YuE2Pipeline(model,vae)
    pipeline.use_cuda_graphs=False
    def embed(ids):
        return model.ar.embed(torch.tensor([ids],device="cuda"))
    style,seed=instrumental_style(spec["prompt"]),spec["seed"]
    print("GAL_INFERENCE",flush=True)
    notes=pipeline.generate_abc_tokens(embed(tok.prefix_head_ids(style,"[Instrumental]\n","full")),max_tokens=8192,seed=seed)
    converter=SCORE_CONVERTER
    prepared=json.loads(subprocess.check_output([sys.executable,str(converter)],input=json.dumps({
        "abc":tok.decode(notes),"style":style,"seed":seed}).encode("utf8")))
    prefix=embed(tok.prefix_ids(prepared["style"],"",prepared["mode"],prepared["abc"]))
    tokens=pipeline.generate_codec_tokens(prefix,max_tokens=min(750,CONTEXT-prefix.shape[1]-5),seed=seed)
    if not tokens:
        raise RuntimeError("YuE2 returned no codec tokens")
    return pipeline.decode(pipeline.synthesize(prefix,tokens,seed=seed,steps=32))[0],48000


def render(kind,spec,output):
    import torch
    import soundfile as sf
    with torch.inference_mode():
        audio,sr=sfx(spec) if kind=="sfx" else music(spec)
        audio=audio.detach().float().cpu()
        if audio.ndim!=2 or not audio.numel() or not torch.isfinite(audio).all() or audio.abs().max()==0:
            raise ValueError("Invalid generated audio")
        sf.write(output,audio.T.numpy(),sr,subtype="PCM_16")
