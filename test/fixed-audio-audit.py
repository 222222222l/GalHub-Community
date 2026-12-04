"""Offline audio inventory regressions. No model packages or hardware required."""
import hashlib
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts/fixed-media"))
import audio_audit as audit
import model_store as store
from audio_assets import ASSETS, voice_entries, weight_args


class AudioAuditTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.home = self.root / "managed"
        home = patch.object(store, "HOME", self.home)
        home.start()
        self.addCleanup(home.stop)
        self.file = self.root / "model.bin"
        self.entry = dict(relative="model.bin", size=4, sha256=hashlib.sha256(b"good").hexdigest())

    def state(self, paths, verify=False):
        result, _ = audit.inspect_file(self.entry, paths, verify)
        return result["status"]

    def test_missing_wrong_size_digest_and_valid_alternate(self):
        self.assertEqual(self.state([self.file]), "missing")
        self.file.write_bytes(b"bad")
        self.assertEqual(self.state([self.file]), "invalid")
        self.file.write_bytes(b"evil")
        self.assertEqual(self.state([self.file]), "invalid")
        alternate = self.root / "other"
        alternate.write_bytes(b"good")
        self.assertEqual(self.state([self.file, alternate]), "ready")
        self.assertFalse(self.home.exists())

    def test_quick_never_hashes_large_weight_and_full_receipt_is_reusable(self):
        self.file.write_bytes(b"good")
        with patch.object(audit, "SMALL_FILE", 0):
            with patch.object(store, "digest", side_effect=AssertionError):
                self.assertEqual(self.state([self.file]), "unverified")
                self.assertFalse(self.home.exists())
            self.assertEqual(self.state([self.file], verify=True), "ready")
            marker = self.home / "verified" / self.entry["sha256"]
            self.assertEqual(json.loads(marker.read_text()), store.version(self.file))
            with patch.object(store, "digest", side_effect=AssertionError):
                self.assertEqual(self.state([self.file]), "ready")
            self.file.write_bytes(b"evil")
            self.assertEqual(self.state([self.file], verify=True), "invalid")
            self.assertFalse(marker.exists())
            self.assertEqual(self.file.read_bytes(), b"evil")

    def test_inventory_uses_generation_manifests_and_runs_without_runtime(self):
        self.assertEqual(len(ASSETS["bgm"]), 1)
        self.assertEqual(len(ASSETS["sfx"]), 7)
        voice = list(voice_entries())
        self.assertEqual(len(voice), 4)
        self.assertTrue(any(e["remote"] == "weights.pth" for e in voice))
        for kind, expected in (("sfx", ASSETS["sfx"]), ("bgm", ASSETS["bgm"]), ("voice", voice)):
            with self.subTest(kind=kind), patch.object(store, "candidates", return_value=[]), \
                    patch.object(audit, "runtime", side_effect=AssertionError), \
                    patch.object(audit, "watermark", return_value=[]):
                report = audit.inspect(kind, assets_only=True)
                checks = {item["id"]: item["status"] for item in report["checks"]}
                self.assertFalse(report["ready"])
                self.assertEqual(checks["runtime"], "unverified")
                for entry in expected:
                    self.assertEqual(checks[weight_args(entry)[2]], "missing")
                if kind == "bgm":
                    self.assertEqual(checks["converter.files"], "ready")
                    self.assertEqual(checks["source"], "missing")

    def test_partial_watermark_snapshot_reports_each_missing_file_and_wrong_ref(self):
        config = ASSETS["silentcipher"]
        folder = self.root / "models--sony--silentcipher"
        (folder / "refs").mkdir(parents=True)
        (folder / "refs/main").write_text("wrong")
        constants = type("Hub", (), {"HF_HUB_CACHE": str(self.root)})
        with patch.dict(sys.modules, {"huggingface_hub.constants": constants}):
            checks = list(audit.watermark(False))
        self.assertEqual(checks[0]["status"], "invalid")
        self.assertEqual(len(checks) - 1, len(config["files"]))
        self.assertTrue(all(item["status"] == "missing" for item in checks[1:]))
        self.assertEqual((folder / "refs/main").read_text(), "wrong")

    def test_converter_reports_specific_missing_dependency_without_running_models(self):
        with patch.object(audit, "SCORE_CONVERTER", self.root / "convert.py"):
            checks = list(audit.source_files("bgm"))
        self.assertEqual(checks[-1]["status"], "missing")
        self.assertIn("vendor/compile_score.py", checks[-1]["detail"])

    def test_pinned_score_converter_operates_entirely_in_memory(self):
        self.assertIn("ABC", audit.converter_probe())


if __name__ == "__main__":
    unittest.main()
