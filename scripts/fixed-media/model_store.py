"""Resolve read-only libraries and atomically install hash-pinned files in the managed cache."""
import errno
import hashlib
import http.client
import json
import os
import re
import shutil
import tempfile
import time
import urllib.error
import urllib.request
from contextlib import contextmanager
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
HOME = Path(os.environ.get("GAL_STUDIO_MEDIA_HOME", ROOT / ".runtime" / "fixed-media")).resolve()
CONFIG = json.loads((HOME / "local.json").read_text("utf-8-sig")) if (HOME / "local.json").is_file() else {}
CACHE = Path(CONFIG.get("modelCache", HOME / "models")).resolve()


class StoreError(RuntimeError):
    def __init__(self, code, message):
        super().__init__(message)
        self.code = code


def roots():
    items = [Path(p) for p in CONFIG.get("modelDirs", [])]
    if os.environ.get("COMFYUI_MODEL_DIR"):
        items.append(Path(os.environ["COMFYUI_MODEL_DIR"]))
    if os.environ.get("COMFYUI_PATH"):
        items.append(Path(os.environ["COMFYUI_PATH"]) / "models")
    workspace = ROOT / "workspace.local.json"
    if workspace.is_file():
        ffmpeg = json.loads(workspace.read_text("utf-8-sig")).get("ffmpegPath")
        if ffmpeg:
            items.extend(p / "models" for p in Path(ffmpeg).parents if (p / "comfy").is_dir())
    items.extend([ROOT / "ComfyUI/models", ROOT.parent / "ComfyUI/models", CACHE])
    return list(dict.fromkeys(p.resolve() for p in items))


def candidates(repo, remote, relative, hf):
    for folder in roots():
        yield folder / relative
    hf_home = Path(os.environ.get("HF_HOME", Path.home() / ".cache/huggingface"))
    hub = Path(os.environ.get("HF_HUB_CACHE", hf_home / "hub"))
    snapshots = hub / ("models--" + repo.replace("/", "--")) / "snapshots"
    if snapshots.is_dir():
        yield snapshots / hf / remote
        for snapshot in snapshots.iterdir():
            if snapshot.name != hf:
                yield snapshot / remote
    ms = Path(os.environ.get("MODELSCOPE_CACHE", Path.home() / ".cache/modelscope/hub"))
    for base in (ms / "models", ms):
        yield base / repo / remote
        yield base / repo.replace(".", "___") / remote


def digest(path):
    h = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(8 << 20), b""):
            h.update(block)
    return h.hexdigest()


def atomic_text(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(mode="w", encoding="utf8", dir=path.parent, delete=False) as stream:
        tmp = Path(stream.name)
        try:
            stream.write(value)
        except BaseException:
            stream.close()
            tmp.unlink(missing_ok=True)
            raise
    try:
        os.replace(tmp, path)
    finally:
        tmp.unlink(missing_ok=True)


def version(path):
    stat = path.stat()
    return [str(path), stat.st_size, stat.st_mtime_ns, stat.st_ctime_ns, stat.st_ino, stat.st_dev]


def verified(path, size, sha, verify=True, force=False):
    if not path.is_file():
        return False
    before = version(path)
    if size and before[1] != size:
        return False
    marker = HOME / "verified" / sha
    if not force and marker.is_file():
        try:
            if json.loads(marker.read_text("utf8")) == before:
                return True
        except (ValueError, OSError):
            pass
    if not verify:
        return False
    if digest(path) != sha or version(path) != before:
        # A full check must revoke an earlier receipt even on filesystems whose
        # timestamps can be restored after editing the contents in place.
        if force and marker.is_file():
            marker.unlink(missing_ok=True)
        return False
    atomic_text(marker, json.dumps(before))
    return True


def locate(repo, remote, relative, size, sha, hf, verify=True, force=False):
    for path in candidates(repo, remote, relative, hf):
        try:
            if verified(path, size, sha, verify, force):
                return path
        except FileNotFoundError:
            continue
    return None


@contextmanager
def locked(lockfile):
    """An OS lock is released even if the downloader is killed. Keep the inode across users."""
    lockfile.parent.mkdir(parents=True, exist_ok=True)
    with lockfile.open("a+b") as stream:
        if stream.seek(0, os.SEEK_END) == 0:
            stream.write(b"0")
            stream.flush()
        stream.seek(0)
        if os.name == "nt":
            import msvcrt
            while True:
                try:
                    msvcrt.locking(stream.fileno(), msvcrt.LK_NBLCK, 1)
                    break
                except OSError as exc:
                    if exc.errno not in (errno.EACCES, errno.EAGAIN, errno.EDEADLK):
                        raise
                    time.sleep(0.2)
        else:
            import fcntl
            fcntl.flock(stream, fcntl.LOCK_EX)
        yield


def partial_path(dest, sha):
    return dest.with_name(dest.name + "." + sha + ".partial")


def free_bytes(path):
    while not path.exists():
        if path.parent == path:
            raise StoreError("invalid_cache", "Managed storage is unavailable")
        path = path.parent
    return shutil.disk_usage(path).free


def require_space(folder, amount):
    if free_bytes(folder) < amount:
        raise StoreError("disk_space", f"Insufficient disk space: need {amount} bytes")


def progress(stage, file, completed=0, total=0):
    if os.environ.get("GAL_STUDIO_MANAGER_JSON") == "1":
        print(json.dumps({"type": "progress", "stage": stage, "file": file,
                          "completedBytes": completed, "totalBytes": total}), flush=True)
    elif stage == "download" and completed == 0:
        print("GAL_DOWNLOAD " + file, flush=True)


def _transfer(opener, url, partial, size, name):
    offset = partial.stat().st_size if partial.is_file() else 0
    headers = {"User-Agent": "Agentic-Galhub", "Accept-Encoding": "identity"}
    if offset:
        headers["Range"] = f"bytes={offset}-"
    with opener.open(urllib.request.Request(url, headers=headers), timeout=60) as response:
        if response.headers.get("Content-Encoding", "identity").lower() != "identity":
            raise ValueError("unexpected content encoding")
        status = response.getcode() or 200
        length = response.headers.get("Content-Length")
        if length is not None and not re.fullmatch(r"[0-9]+", length):
            raise ValueError("invalid Content-Length")
        if status == 206:
            match = re.fullmatch(r"bytes (\d+)-(\d+)/(\d+)", response.headers.get("Content-Range", ""))
            if not match:
                raise ValueError("invalid Content-Range")
            start, end, total = map(int, match.groups())
            if start != offset or end != total - 1 or start > end or (size and total != size):
                raise ValueError("unexpected Content-Range")
        elif status == 200 and not response.headers.get("Content-Range"):
            offset = 0
            total = size or int(length or 0)
        else:
            raise ValueError("unexpected download response")
        if length is not None and total and int(length) != total - offset:
            raise ValueError("unexpected Content-Length")
        if total:
            # A server ignoring Range replaces the old partial, reclaiming its blocks.
            prior = partial.stat().st_size if partial.exists() else 0
            require_space(partial.parent, max(0, total - prior))
        received = offset
        next_report = time.monotonic() + 0.5
        with partial.open("ab" if offset else "wb") as output:
            while True:
                block = response.read(1 << 20)
                if not block:
                    break
                received += len(block)
                if total and received > total:
                    raise ValueError("response exceeds expected size")
                output.write(block)
                if time.monotonic() >= next_report:
                    progress("download", name, received, total)
                    next_report = time.monotonic() + 0.5
        if total and received != total:
            raise OSError("short download")
        progress("download", name, received, total)


def fetch(dest, urls, sha, size=0):
    dest.parent.mkdir(parents=True, exist_ok=True)
    partial = partial_path(dest, sha)
    with locked(dest.with_name(dest.name + ".lock")):
        if verified(dest, size, sha):
            return dest
        if os.environ.get("GAL_STUDIO_MEDIA_OFFLINE") == "1":
            raise StoreError("offline_missing", f"Missing verified file: {dest.name}")
        if partial.is_symlink():
            raise StoreError("invalid_cache", "Invalid managed partial path")
        if size and partial.exists() and partial.stat().st_size >= size:
            if partial.stat().st_size == size and digest(partial) == sha:
                os.replace(partial, dest)
                atomic_text(HOME / "verified" / sha, json.dumps(version(dest)))
                return dest
            partial.unlink()
        progress("download", dest.name, 0, size)
        require_space(dest.parent, max(0, size - (partial.stat().st_size if partial.exists() else 0)))
        errors = []
        openers = [urllib.request.build_opener(urllib.request.ProxyHandler({})), urllib.request.build_opener()]
        for url in urls:
            for opener in openers:
                try:
                    _transfer(opener, url, partial, size, dest.name)
                    if digest(partial) != sha:
                        partial.unlink()
                        raise ValueError("SHA-256 mismatch")
                    os.replace(partial, dest)
                    atomic_text(HOME / "verified" / sha, json.dumps(version(dest)))
                    return dest
                except urllib.error.HTTPError as exc:
                    if exc.code == 416:
                        partial.unlink(missing_ok=True)
                    errors.append(f"HTTP {exc.code}")
                    exc.close()
                except (OSError, ValueError, http.client.HTTPException) as exc:
                    if getattr(exc, "errno", None) == errno.ENOSPC:
                        raise StoreError("disk_space", "Insufficient disk space") from exc
                    errors.append(str(exc) if isinstance(exc, ValueError) else type(exc).__name__)
        raise StoreError("download_failed", f"Cannot install {dest.name}: " + " / ".join(errors))


def model_source():
    return os.environ.get("GAL_STUDIO_MODEL_SOURCE", CONFIG.get("source", "modelscope"))


def weight(repo, remote, relative, size, sha, hf="main", ms="master"):
    path = locate(repo, remote, relative, size, sha, hf)
    if path:
        return path
    if os.environ.get("GAL_STUDIO_MEDIA_OFFLINE") == "1":
        raise StoreError("offline_missing", f"Missing verified file: {relative}")
    urls = [f"https://huggingface.co/{repo}/resolve/{hf}/{remote}",
            f"https://modelscope.cn/models/{repo}/resolve/{ms}/{remote}"]
    if model_source() == "modelscope":
        urls.reverse()
    dest = CACHE / relative
    if not dest.parent.resolve().is_relative_to(CACHE):
        raise StoreError("invalid_cache", "Model destination outside the managed cache")
    return fetch(dest, urls, sha, size)
