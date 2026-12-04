"""Offline transfer and runtime regressions. Run with python test/fixed-media-download.py."""
import hashlib
import http.server
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import threading
import time
import unittest
from unittest.mock import patch

MEDIA = Path(__file__).resolve().parents[1] / "scripts/fixed-media"
sys.path.insert(0, str(MEDIA))
import model_store as store
import model_manager as manager
import qwen_image as qwen


class TransferTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.home = Path(temp.name)
        self.dest = self.home / "models/test.bin"
        self.dest.parent.mkdir()
        self.data = (bytes(range(256)) * 12288) + b"tail"
        self.sha = hashlib.sha256(self.data).hexdigest()
        self.part = store.partial_path(self.dest, self.sha)
        self.requests = []
        self.mode = "range"
        self.release = threading.Event()
        self.started = threading.Event()
        test = self

        class Server(http.server.BaseHTTPRequestHandler):
            def do_GET(self):
                header = self.headers.get("Range")
                test.requests.append(header)
                offset = int(header[6:-1]) if header and test.mode != "ignore" else 0
                body = test.data[offset:]
                self.send_response(206 if offset else 200)
                if offset:
                    start = offset + (test.mode == "bad-range")
                    self.send_header("Content-Range", f"bytes {start}-{len(test.data)-1}/{len(test.data)}")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                try:
                    if test.mode == "pause" and not header:
                        self.wfile.write(body[:2 << 20])
                        self.wfile.flush()
                        test.started.set()
                        test.release.wait(12)
                        body = body[2 << 20:]
                    self.wfile.write(body)
                except (ConnectionError, OSError):
                    pass

            def log_message(self, *_):
                pass

        server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Server)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        self.addCleanup(self.release.set)
        self.url = f"http://127.0.0.1:{server.server_port}/model"
        for ctx in (patch.object(store, "HOME", self.home), patch.object(store, "CACHE", self.dest.parent),
                    patch.object(store, "roots", return_value=[self.dest.parent]),
                    patch.dict(os.environ, {"GAL_STUDIO_MEDIA_OFFLINE": "0"})):
            ctx.start()
            self.addCleanup(ctx.stop)

    def fetch(self):
        return store.fetch(self.dest, [self.url], self.sha, len(self.data))

    def client(self):
        env = {**os.environ, "PYTHONPATH": str(MEDIA), "GAL_STUDIO_MEDIA_HOME": str(self.home)}
        code = ("import sys,model_store as s; from pathlib import Path; "
                "s.fetch(Path(sys.argv[1]), [sys.argv[2]], sys.argv[3], int(sys.argv[4]))")
        proc = subprocess.Popen([sys.executable, "-c", code, str(self.dest), self.url, self.sha,
                                 str(len(self.data))], env=env, stdout=subprocess.PIPE, stderr=subprocess.PIPE)

        def close():
            if proc.poll() is None:
                proc.kill()
            proc.communicate(timeout=10)

        self.addCleanup(close)
        return proc

    def test_killed_writer_and_two_competing_installers(self):
        self.mode = "pause"
        first = self.client()
        self.assertTrue(self.started.wait(10))
        deadline = time.monotonic() + 5
        while (not self.part.exists() or self.part.stat().st_size == 0) and time.monotonic() < deadline:
            time.sleep(0.02)
        first.kill()
        first.wait(timeout=10)
        self.release.set()
        offset = self.part.stat().st_size
        self.assertGreater(offset, 0)
        self.assertFalse(self.dest.exists())
        second, third = self.client(), self.client()
        for child in (second, third):
            _, err = child.communicate(timeout=12)
            self.assertEqual(child.returncode, 0, err)
        self.assertEqual(self.requests, [None, f"bytes={offset}-"])
        self.assertEqual(self.dest.read_bytes(), self.data)
        self.assertFalse(self.part.exists())

    def test_server_ignoring_range_and_corrupt_partial(self):
        self.part.write_bytes(b"x" * 120)
        self.mode = "ignore"
        self.assertEqual(self.fetch().read_bytes(), self.data)
        self.assertEqual(self.requests, ["bytes=120-"])
        self.dest.write_bytes(b"wrong")
        self.part.write_bytes(b"x" * 120)
        self.mode = "range"
        self.assertEqual(self.fetch().read_bytes(), self.data)
        self.assertEqual(self.requests[-2:], ["bytes=120-", None])

    def test_unsafe_range_never_published_or_appended(self):
        self.mode = "bad-range"
        self.part.write_bytes(self.data[:90])
        with self.assertRaisesRegex(store.StoreError, "Content-Range"):
            self.fetch()
        self.assertFalse(self.dest.exists())
        self.assertEqual(self.part.read_bytes(), self.data[:90])

    def test_space_check_subtracts_preserved_bytes(self):
        self.part.write_bytes(self.data[:100])
        with patch.object(store, "free_bytes", return_value=len(self.data)-101):
            with self.assertRaisesRegex(store.StoreError, "space"):
                self.fetch()
            self.assertEqual(self.requests, [])
        with patch.object(store, "free_bytes", return_value=len(self.data)-100):
            self.assertEqual(self.fetch().read_bytes(), self.data)

    def test_complete_partial_recovery_needs_no_network(self):
        self.part.write_bytes(self.data)
        self.assertEqual(self.fetch().read_bytes(), self.data)
        self.assertEqual(self.requests, [])

    def test_failed_upgrade_preserves_previous_file_and_skips_unchanged_files(self):
        self.fetch()
        old = self.data
        self.assertEqual(self.fetch().read_bytes(), old)
        self.assertEqual(len(self.requests), 1)
        new = b"v2" * (len(old) // 2)
        sha = hashlib.sha256(new).hexdigest()
        with self.assertRaisesRegex(store.StoreError, "SHA-256"):
            store.fetch(self.dest, [self.url], sha, len(new))
        self.assertEqual(self.dest.read_bytes(), old)
        self.data = new
        self.assertEqual(store.fetch(self.dest, [self.url], sha, len(new)).read_bytes(), new)

    def test_fresh_source_order_fallback_and_external_repair(self):
        library = self.home / "external"
        library.mkdir()
        name = self.dest.name
        external = library / name
        external.write_bytes(self.data)
        with patch.object(store, "roots", return_value=[library, self.dest.parent]):
            for provider in ("huggingface", "modelscope"):
                with self.subTest(provider=provider), patch.dict(os.environ, {"GAL_STUDIO_MODEL_SOURCE": provider}):
                    self.dest.unlink(missing_ok=True)
                    external.write_bytes(self.data)
                    self.assertEqual(store.weight("t/r", name, name, len(self.data), self.sha), external)
                    external.write_bytes(b"x"*len(self.data))
                    original = store.fetch

                    def route(dest, urls, sha, size):
                        self.assertIn(provider + ".", urls[0])
                        return original(dest, [(self.home / "absent").as_uri(), self.url], sha, size)

                    with patch.object(store, "fetch", side_effect=route):
                        self.assertEqual(store.weight("t/r", name, name, len(self.data), self.sha), self.dest)
                    self.assertEqual(external.read_bytes(), b"x"*len(self.data))
                    self.assertEqual(self.dest.read_bytes(), self.data)


class OfflineManagerTest(unittest.TestCase):
    def test_parent_disconnect_stops_manager_waiting_for_install_lock(self):
        with tempfile.TemporaryDirectory() as temp:
            env = {**os.environ, "GAL_STUDIO_MEDIA_HOME": temp, "GAL_STUDIO_MANAGER_PARENT_PIPE": "1"}
            with store.locked(Path(temp) / ".qwen-manager.lock"), subprocess.Popen(
                    [sys.executable, str(MEDIA / "model_manager.py"), "check"],
                    env=env, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE) as proc:
                proc.stdin.close()
                try:
                    self.assertNotEqual(proc.wait(timeout=10), 0)
                finally:
                    if proc.poll() is None:
                        proc.kill()

    def test_parent_disconnect_terminates_active_probe_tree(self):
        # The grandchild inherits stdout. EOF proves it exited too.
        sleeper = "import os,pathlib,time; pathlib.Path(os.environ['GAL_TEST_READY']).touch(); time.sleep(15)"
        launch = ("import subprocess,sys; subprocess.run([sys.executable,'-c',sys.argv[1]], "
                  "stdin=subprocess.DEVNULL, stdout=sys.stdout, stderr=sys.stderr)")
        runner = ("import sys,subprocess; sys.path.insert(0,sys.argv[1]); import model_manager; "
                  "model_manager.watch_server_pipe(); subprocess.run([sys.executable,'-c',sys.argv[2],sys.argv[3]], "
                  "stdin=subprocess.DEVNULL, stdout=sys.stdout, stderr=sys.stderr)")
        with tempfile.TemporaryDirectory() as temp:
            ready = Path(temp) / "child-running"
            env = {**os.environ, "GAL_TEST_READY": str(ready)}
            with subprocess.Popen([sys.executable, "-c", runner, str(MEDIA), launch, sleeper], env=env,
                                  stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE) as proc:
                try:
                    deadline = time.monotonic() + 5
                    while not ready.exists() and proc.poll() is None and time.monotonic() < deadline:
                        time.sleep(0.02)
                    self.assertTrue(ready.is_file(), "probe did not start")
                    proc.communicate(timeout=5)
                    self.assertNotEqual(proc.returncode, 0)
                finally:
                    if proc.poll() is None:
                        proc.kill()

    def test_offline_inspection_and_hash_invalidation(self):
        with tempfile.TemporaryDirectory() as temp:
            home = Path(temp)
            library = home / "shared"
            library.mkdir()
            contents = b"verified"
            entry = {"name": "weight", "size": len(contents), "sha256": hashlib.sha256(contents).hexdigest(),
                     "msRevision": "rev"}
            manifest = {"repo": "test/repo", "hfRevision": "rev", "modelId": "test", "files": [entry]}
            weights = library / "weight"
            weights.write_bytes(contents)
            no_device = {"ready": False, "reason": "driver_missing"}
            with patch.object(store, "HOME", home), patch.object(store, "CACHE", home/"managed"), \
                    patch.object(store, "roots", return_value=[library]), patch.object(qwen, "MANIFEST", manifest), \
                    patch.object(manager, "environment_state", return_value={"ready": True}), \
                    patch.object(manager, "runtime_probe", return_value=no_device), \
                    patch.object(manager, "ensure_environment", side_effect=AssertionError("offline environment creation")), \
                    patch.object(qwen, "executable", side_effect=AssertionError("offline executor installation")), \
                    patch.object(store, "fetch", side_effect=AssertionError("offline network access")):
                self.assertFalse(manager.manage("status")["weightsReady"])
                checked = manager.manage("check")
                self.assertTrue(checked["weightsReady"])
                self.assertEqual(checked["files"][0]["location"], "external")
                self.assertFalse(checked["ready"])
                self.assertTrue(manager.manage("status")["weightsReady"])
                weights.write_bytes(b"corrupt!")
                self.assertFalse(manager.manage("check")["weightsReady"])
                self.assertFalse(manager.manage("status")["weightsReady"])

    def test_status_uses_receipt_and_detects_replaced_backend_without_launch(self):
        with tempfile.TemporaryDirectory() as temp:
            home = Path(temp)
            cli, backend = home / "sd-cli", home / "backend.dll"
            cli.touch()
            backend.touch()
            with patch.object(store, "HOME", home), patch.object(qwen, "cli_location", return_value=(cli, False)), \
                    patch.object(qwen, "runtime_state", return_value={"ready": True}) as probe:
                self.assertEqual(manager.runtime_probe()["reason"], "check_required")
                self.assertTrue(manager.runtime_probe(refresh=True)["ready"])
                self.assertTrue(manager.runtime_probe()["ready"])
                backend.write_bytes(b"changed")
                self.assertEqual(manager.runtime_probe()["reason"], "check_required")
                self.assertEqual(probe.call_count, 1)

    def test_probe_requires_supported_flags_and_accelerator(self):
        with tempfile.TemporaryDirectory() as temp:
            cli = Path(temp) / "sd-cli"
            cli.touch()
            def response(data):
                return subprocess.CompletedProcess([], 0, data)
            help_text = b"--diffusion-model --llm --sigmas qwen-image-2.1-turbo"
            for output, reason in (([b"old version"], "runtime_failed"), ([help_text, b"CPU\tCPU"], "driver_missing"),
                                   ([help_text, b"CPU\tCPU\nVulkan0\tdevice"], "")):
                with patch.object(qwen, "cli_location", return_value=(cli, False)), \
                        patch.object(subprocess, "run", side_effect=list(map(response, output))):
                    self.assertEqual(qwen.runtime_state()["reason"], reason)

    def test_fresh_standalone_venv_without_pip_and_idempotent_reuse(self):
        tempdir = tempfile.TemporaryDirectory()
        temp = tempdir.name
        try:
            home = Path(temp)
            with patch.object(store, "HOME", home), patch.object(store, "ROOT", home), \
                    patch.object(store, "CONFIG", {}), patch.dict(os.environ, {"VIRTUAL_ENV": "", "GAL_STUDIO_MEDIA_PYTHON": ""}):
                manager.ensure_environment()
                executable, location = manager.environment()
                self.assertEqual(location, "managed")
                self.assertTrue(manager.environment_state()["ready"])
                self.assertFalse((executable.parent / ("pip.exe" if os.name == "nt" else "pip")).exists())
                with patch("venv.EnvBuilder.create", side_effect=AssertionError("unexpected venv recreation")):
                    manager.ensure_environment()
        finally:
            # Windows may keep the venv launcher's executable image mapped for
            # a few milliseconds after the waited process has signalled exit.
            deadline = time.monotonic() + 2
            launcher = Path(temp) / "qwen-image-venv/Scripts/python.exe"
            while True:
                try:
                    tempdir.cleanup()
                    break
                except PermissionError as exc:
                    if (getattr(exc, "winerror", None) not in (5, 32) or Path(exc.filename) != launcher
                            or time.monotonic() >= deadline):
                        raise
                    time.sleep(0.02)


if __name__ == "__main__":
    unittest.main()
