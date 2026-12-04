"""Offline Qwen inspection and online installation. Emit one JSON object per line."""
import argparse
import json
import os
from pathlib import Path
import signal
import subprocess
import sys
import threading

import model_store as store
import qwen_image as qwen


def environment():
    configured = (store.CONFIG.get("interpreters", {}).get("background") or
                  os.environ.get("GAL_STUDIO_MEDIA_PYTHON") or store.CONFIG.get("python"))
    binary = Path("Scripts/python.exe" if os.name == "nt" else "bin/python")
    managed = store.HOME / "qwen-image-venv" / binary
    if configured:
        return store.HOME / configured, "configured"
    candidates = [(managed, "managed"), (store.HOME / "venv" / binary, "shared"),
                  (store.ROOT / ".venv" / binary, "shared")]
    if os.environ.get("VIRTUAL_ENV"):
        candidates.append((Path(os.environ["VIRTUAL_ENV"]) / binary, "shared"))
    return next(((path, kind) for path, kind in candidates if path.is_file()), candidates[0])


def environment_state():
    python, kind = environment()
    result = {"ready": False, "location": kind, "reason": "venv_missing"}
    if not python.is_file():
        return result
    try:
        probe = "import ssl, hashlib, urllib.request, subprocess, sys; sys.exit(sys.version_info < (3, 9))"
        subprocess.run([str(python), "-I", "-B", "-c", probe], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                       stderr=subprocess.DEVNULL, check=True, timeout=20)
        return {**result, "ready": True, "reason": ""}
    except (OSError, subprocess.SubprocessError):
        return {**result, "reason": "venv_failed"}


def ensure_environment():
    state = environment_state()
    if state["ready"]:
        return
    if state["location"] != "managed":
        raise store.StoreError("venv_failed", "Configured Python cannot run the image worker")
    import venv
    try:
        # The recipe only uses stdlib. Retrying completes partially created directories.
        venv.EnvBuilder(with_pip=False).create(store.HOME / "qwen-image-venv")
    except (ValueError, OSError, subprocess.SubprocessError) as exc:
        raise store.StoreError("venv_failed", "Cannot create the image venv with this Python") from exc
    if not environment_state()["ready"]:
        raise store.StoreError("venv_failed", "The new image venv cannot run the worker")


def file_state(entry, verify=False, force=False):
    repo, remote, relative, size, sha, hf, _ = qwen.weight_args(entry)
    if verify:
        store.progress("verify", relative, 0, size)
    path = store.locate(repo, remote, relative, size, sha, hf, verify, force)
    dest = store.CACHE / relative
    part = store.partial_path(dest, sha)
    try:
        partial_bytes = part.stat().st_size
        if partial_bytes > size:
            partial_bytes = 0
    except FileNotFoundError:
        partial_bytes = 0
    location = "missing"
    candidate = path
    if not candidate:
        for local in store.candidates(repo, remote, relative, hf):
            if local.is_file():
                candidate = candidate or local
                if local.stat().st_size == size:
                    candidate = local
                    break
    if candidate:
        location = "managed" if candidate == dest else "external"
    return {"name": relative, "size": size, "verified": bool(path), "location": location,
            "candidateMatchesSize": bool(candidate and candidate.stat().st_size == size),
            "partialBytes": 0 if path else partial_bytes}


def runtime_probe(refresh=False):
    cli, managed = qwen.cli_location()
    location = "managed" if managed else "external"
    missing = {"ready": False, "location": location, "reason": "runtime_missing"}
    if not cli.is_file() or (managed and not (cli.parent / ".ready").is_file()):
        return missing
    # Include backend libraries so changing/removing a DLL invalidates the probe.
    files = [cli, *sorted(cli.parent.glob("*.dll")), *sorted(cli.parent.glob("*.so*")),
             *sorted(cli.parent.glob("*.dylib"))]
    signature = [store.version(path) for path in files if path.is_file()]
    receipt = store.HOME / "verified" / "qwen-executor.json"
    if refresh:
        result = qwen.runtime_state()
        store.atomic_text(receipt, json.dumps({"signature": signature, "result": result}))
        return result
    if receipt.is_file():
        try:
            record = json.loads(receipt.read_text("utf8"))
            if record["signature"] == signature:
                return record["result"]
        except (OSError, ValueError, TypeError, KeyError):
            pass
    return {"ready": False, "location": location, "reason": "check_required"}


def snapshot(files=None, runtime=None):
    files = files if files is not None else [file_state(entry) for entry in qwen.MANIFEST["files"]]
    weights_ready = all(file["verified"] for file in files)
    runtime = runtime if runtime is not None else runtime_probe()
    venv = environment_state()
    ready = weights_ready and runtime["ready"] and venv["ready"]
    total = sum(file["size"] for file in files)
    verified = sum(file["size"] for file in files if file["verified"])
    partial = sum(file["partialBytes"] for file in files)
    return {"modelId": qwen.MANIFEST["modelId"], "source": store.model_source(),
            "state": "available" if ready else "incomplete", "ready": ready, "weightsReady": weights_ready,
            "runtimeReady": runtime["ready"], "venvReady": venv["ready"], "totalBytes": total,
            "verifiedBytes": verified, "remainingBytes": total - verified - partial,
            "freeBytes": store.free_bytes(store.CACHE), "files": files, "runtime": runtime, "venv": venv}


def manage(action):
    if action == "status":
        return snapshot()
    with store.locked(store.HOME / ".qwen-manager.lock"):
        if action == "check":
            files = [file_state(entry, verify=True, force=True) for entry in qwen.MANIFEST["files"]]
            return snapshot(files, runtime_probe(refresh=True))
        ensure_environment()
        files = [file_state(entry, verify=True) for entry in qwen.MANIFEST["files"]]
        store.require_space(store.CACHE, sum(f["size"] - f["partialBytes"] for f in files if not f["verified"]))
        # Detect an unavailable device before committing to a multi-gigabyte transfer.
        probe = runtime_probe(refresh=True)
        if not probe["ready"] and probe["reason"] != "driver_missing":
            qwen.executable(repair=probe["reason"] == "runtime_failed")
            probe = runtime_probe(refresh=True)
        if not probe["ready"]:
            raise store.StoreError(probe["reason"], "Image executor or accelerator failed its offline probe")
        for entry, file in zip(qwen.MANIFEST["files"], files):
            if not file["verified"]:
                store.weight(*qwen.weight_args(entry))
        return snapshot(runtime=probe)


def watch_server_pipe():
    # The HTTP service owns the write end. If it is killed, also terminate any
    # active interpreter or device probe before letting another install take over.
    if os.name != "nt" and os.getpgrp() != os.getpid():
        os.setpgid(0, 0)

    def watch():
        while os.read(sys.stdin.fileno(), 1):
            pass
        try:
            if os.name == "nt":
                killer = Path(os.environ["SystemRoot"]) / "System32/taskkill.exe"
                subprocess.run([str(killer), "/pid", str(os.getpid()), "/t", "/f"],
                               stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                               creationflags=subprocess.CREATE_NO_WINDOW, timeout=10)
            else:
                os.killpg(os.getpid(), signal.SIGKILL)
        finally:
            os._exit(2)

    threading.Thread(target=watch, daemon=True).start()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=("status", "install", "check"))
    parser.add_argument("--source", choices=("modelscope", "huggingface"))
    args = parser.parse_args()
    if args.source:
        os.environ["GAL_STUDIO_MODEL_SOURCE"] = args.source
    os.environ["GAL_STUDIO_MANAGER_JSON"] = "1"
    if args.action != "status" and os.environ.get("GAL_STUDIO_MANAGER_PARENT_PIPE") == "1":
        watch_server_pipe()
    try:
        print(json.dumps({"type": "result", **manage(args.action)}), flush=True)
    except store.StoreError as exc:
        print(json.dumps({"type": "error", "code": exc.code, "message": str(exc)}), flush=True)
        return 1
    except (OSError, ValueError, subprocess.SubprocessError) as exc:
        # Paths, provider URLs and local settings stay on the server.
        print(json.dumps({"type": "error", "code": "internal_error", "message": type(exc).__name__}), flush=True)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
