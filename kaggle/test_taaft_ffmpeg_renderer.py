import json
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import taaft_ffmpeg_renderer as renderer


class BundleSafetyTests(unittest.TestCase):
    def test_safe_clip_path(self):
        self.assertEqual(renderer.safe_member_name("clips/01-shot.mp4"), "clips/01-shot.mp4")

    def test_rejects_traversal_and_absolute_paths(self):
        for name in ("../escape.mp4", "/tmp/escape.mp4", "clips/../../escape.mp4", r"clips\escape.mp4"):
            with self.subTest(name=name):
                with self.assertRaises(ValueError):
                    renderer.safe_member_name(name)

    def test_extracts_valid_bundle(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            archive = root / "bundle.zip"
            with zipfile.ZipFile(archive, "w") as zf:
                zf.writestr("edit-package.json", "{}")
                zf.writestr("clips/shot.mp4", b"test-video")
            plan = renderer.extract_bundle(archive, root / "out")
            self.assertTrue(plan.is_file())
            self.assertEqual((root / "out/clips/shot.mp4").read_bytes(), b"test-video")

    def test_rejects_zip_path_traversal(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            archive = root / "bad.zip"
            with zipfile.ZipFile(archive, "w") as zf:
                zf.writestr("edit-package.json", "{}")
                zf.writestr("../escape.txt", "bad")
            with self.assertRaises(ValueError):
                renderer.extract_bundle(archive, root / "out")
            self.assertFalse((root / "escape.txt").exists())

    def test_validates_approved_edit_package(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / "clips").mkdir()
            (root / "clips/shot.mp4").write_bytes(b"fake")
            package = {
                "schema": "ai-factory-edit-package",
                "schema_version": 1,
                "status": "owner_approved_edit_proposal_not_rendered",
                "episode": {"format": "9:16"},
                "scenes": [{
                    "clip_id": "clip-1",
                    "trim_start_seconds": 1,
                    "trim_end_seconds": 4,
                    "transition": "cut",
                    "bundle_path": "clips/shot.mp4"
                }]
            }
            plan_path = root / "edit-package.json"
            plan_path.write_text(json.dumps(package), encoding="utf-8")
            loaded, scenes, music = renderer.load_and_validate_plan(plan_path, root)
            self.assertEqual(loaded["episode"]["format"], "9:16")
            self.assertEqual(scenes[0]["_duration"], 3)\n            self.assertIsNone(music)

    def test_rejects_unapproved_package(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            plan_path = root / "edit-package.json"
            plan_path.write_text(json.dumps({
                "schema": "ai-factory-edit-package",
                "schema_version": 1,
                "status": "draft",
                "episode": {"format": "16:9"},
                "scenes": []
            }), encoding="utf-8")
            with self.assertRaises(ValueError):
                renderer.load_and_validate_plan(plan_path, root)


if __name__ == "__main__":
    unittest.main()
