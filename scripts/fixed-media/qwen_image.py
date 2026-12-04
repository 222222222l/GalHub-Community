"""Pinned Qwen image recipe and its stable-diffusion.cpp execution environment."""
import json
import os
import platform
import re
import shutil
import subprocess
import tempfile
import zipfile
from pathlib import Path

import model_store as store

MANIFEST = json.loads(Path(__file__).with_name("qwen-image-2.1.json").read_text("utf-8-sig"))
RUNTIME = MANIFEST["runtime"]


def weight_args(entry):
    name = entry["name"]
    return (MANIFEST["repo"], name, name, entry["size"], entry["sha256"],
            MANIFEST["hfRevision"], entry["msRevision"])


def cli_location(full_portrait=False):
    dedicated = store.CONFIG.get("fullPortraitSdCli") if full_portrait else None
    override = dedicated or store.CONFIG.get("sdCli") or shutil.which("sd-cli")
    if override:
        return (store.HOME / override).resolve(), False
    return store.HOME / RUNTIME["release"] / "sd-cli.exe", True


def runtime_state():
    cli, managed = cli_location()
    result = {"ready": False, "reason": "runtime_missing", "location": "managed" if managed else "external"}
    if not cli.is_file() or (managed and not (cli.parent / ".ready").is_file()):
        return result
    # Load the real executable and its backend DLLs. Help alone works with a broken/missing GPU driver.
    try:
        opts = dict(stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=20, check=True)
        help_text = subprocess.run([str(cli), "--help"], **opts).stdout
        if any(flag not in help_text for flag in (b"--diffusion-model", b"--llm", b"--sigmas", b"qwen-image-2.1-turbo")):
            raise ValueError("incompatible sd-cli")
        output = subprocess.run([str(cli), "--list-devices"], **opts).stdout.decode("utf8", "replace")
        devices = re.findall(r"(?im)^([a-z][a-z0-9:_-]*)\t[^\r\n]+", output)
        accelerators = [name for name in devices if name.lower() != "cpu"]
        if not accelerators:
            return {**result, "reason": "driver_missing"}
        return {**result, "ready": True, "reason": "", "devices": accelerators}
    except (OSError, ValueError, subprocess.SubprocessError):
        return {**result, "reason": "runtime_failed"}


def executable(repair=False, *, full_portrait=False):
    cli, managed = cli_location(full_portrait)
    if not managed:
        if cli.is_file():
            return cli
        raise store.StoreError("runtime_missing", "Configured sd-cli is missing")
    if cli.is_file() and (cli.parent / ".ready").is_file() and not repair:
        return cli
    if os.environ.get("GAL_STUDIO_MEDIA_OFFLINE") == "1":
        raise store.StoreError("offline_missing", "sd-cli is missing from the offline installation")
    if os.name != "nt" or platform.machine().upper() not in ("AMD64", "X86_64"):
        raise store.StoreError("unsupported_platform", "Configure a compatible sd-cli for this platform")
    target = cli.parent
    with store.locked(store.HOME / (RUNTIME["release"] + ".lock")):
        if cli.is_file() and (target / ".ready").is_file() and not repair:
            return cli
        name = RUNTIME["archive"]
        url = f"https://github.com/leejet/stable-diffusion.cpp/releases/download/{RUNTIME['release']}/{name}"
        archive = store.fetch(store.HOME / "downloads" / name, [url], RUNTIME["sha256"], RUNTIME["size"])
        target.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(dir=target) as staging, zipfile.ZipFile(archive) as bundle:
            files = [entry for entry in bundle.infolist() if Path(entry.filename).suffix.lower() == ".dll"
                     or Path(entry.filename).name.lower() == "sd-cli.exe"]
            store.require_space(target, sum(entry.file_size for entry in files))
            for entry in files:
                with bundle.open(entry) as src, (Path(staging) / Path(entry.filename).name).open("wb") as dst:
                    shutil.copyfileobj(src, dst)
            if not (Path(staging) / cli.name).is_file():
                raise store.StoreError("runtime_failed", "Pinned package contains no sd-cli")
            (target / ".ready").unlink(missing_ok=True)
            for file in Path(staging).iterdir():
                os.replace(file, target / file.name)
            (target / ".ready").touch()
    return cli


def render(spec, output):
    cli = executable(full_portrait=spec.get("fullPortraitVariant") is True)
    model, encoder, vae = [store.weight(*weight_args(entry)) for entry in MANIFEST["files"]]
    args = [str(cli), "--diffusion-model", str(model), "--llm", str(encoder), "--vae", str(vae),
            "--cfg-scale", "1", "--steps", "8", "--sampling-method", "euler", "--sigmas", "qwen-image-2.1-turbo",
            "--offload-to-cpu", "-W", str(spec["width"]), "-H", str(spec["height"]), "-s", str(spec["seed"]),
            "-p", spec["prompt"], "-o", str(output)]
    for reference in spec.get("references", []):
        args.extend(["-r", reference])
    print("GAL_INFERENCE", flush=True)
    result = subprocess.run(args)
    if result.returncode:
        raise RuntimeError(f"sd-cli exited with code {result.returncode}")
