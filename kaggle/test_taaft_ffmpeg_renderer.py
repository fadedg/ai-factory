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
        for name in ("../escape.mp4", "/tmp/escape.mp4", "clips/../../escape.mp4", r"clips\\escape.mp4"):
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
            (root / "audio").mkdir()
            (root / "audio/effect.wav").write_bytes(b"fake-audio")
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
                    "bundle_path": "clips/shot.mp4",
                    "sound_effect_bundle_path": "audio/effect.wav"
                }]
            }
            plan_path = root / "edit-package.json"
            plan_path.write_text(json.dumps(package), encoding="utf-8")
            loaded, scenes, music = renderer.load_and_validate_plan(plan_path, root)
            self.assertEqual(loaded["episode"]["format"], "9:16")
            self.assertEqual(scenes[0]["_duration"], 3)
            self.assertEqual(scenes[0]["_sfx"], root / "audio/effect.wav")
            self.assertIsNone(music)

    def test_validates_automated_shorts_package_and_180_second_limit(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / "clips").mkdir()
            (root / "clips/shot.mp4").write_bytes(b"fake")
            package = {
                "schema": "ai-factory-edit-package",
                "schema_version": 1,
                "status": "automated_edit_plan_pending_owner_final_video_review",
                "episode": {"format": "9:16", "target_duration_seconds": 60},
                "scenes": [{
                    "clip_id": "clip-1",
                    "trim_start_seconds": 0,
                    "trim_end_seconds": 45,
                    "bundle_path": "clips/shot.mp4"
                }]
            }
            plan_path = root / "edit-package.json"
            plan_path.write_text(json.dumps(package), encoding="utf-8")
            loaded, scenes, music = renderer.load_and_validate_plan(plan_path, root)
            self.assertEqual(loaded["status"], "automated_edit_plan_pending_owner_final_video_review")
            self.assertEqual(sum(scene["_duration"] for scene in scenes), 45)
            self.assertIsNone(music)

            package["scenes"].append({
                "clip_id": "clip-2",
                "trim_start_seconds": 0,
                "trim_end_seconds": 136,
                "bundle_path": "clips/shot.mp4"
            })
            plan_path.write_text(json.dumps(package), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "exceeds 180 seconds"):
                renderer.load_and_validate_plan(plan_path, root)

    def test_automated_shorts_package_requires_vertical_format(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / "clips").mkdir()
            (root / "clips/shot.mp4").write_bytes(b"fake")
            package = {
                "schema": "ai-factory-edit-package",
                "schema_version": 1,
                "status": "automated_edit_plan_pending_owner_final_video_review",
                "episode": {"format": "16:9", "target_duration_seconds": 60},
                "scenes": [{
                    "clip_id": "clip-1",
                    "trim_start_seconds": 0,
                    "trim_end_seconds": 5,
                    "bundle_path": "clips/shot.mp4"
                }]
            }
            plan_path = root / "edit-package.json"
            plan_path.write_text(json.dumps(package), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "vertical 9:16"):
                renderer.load_and_validate_plan(plan_path, root)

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


class MediaRenderTests(unittest.TestCase):
    def test_caption_file_is_scene_synchronized(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "captions.srt"
            count = renderer.make_captions([{
                "narration": "An ordinary person discovers a strange ability.",
                "on_screen_text": "Five seconds ahead",
                "_duration": 4.0
            }], path)
            self.assertGreater(count, 0)
            text = path.read_text(encoding="utf-8")
            self.assertIn("-->", text)
            self.assertIn("Five seconds ahead", text)

    @unittest.skipUnless(renderer.shutil.which("ffmpeg") and renderer.shutil.which("ffprobe"),
                         "FFmpeg/FFprobe are not installed")
    def test_full_render_preserves_video_and_audio(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            source = root / "source.mp4"
            renderer.run([
                renderer.shutil.which("ffmpeg"), "-hide_banner", "-y",
                "-f", "lavfi", "-i", "color=c=blue:s=160x240:r=30",
                "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=48000",
                "-t", "2", "-c:v", "libx264", "-pix_fmt", "yuv420p",
                "-c:a", "aac", "-shortest", str(source)
            ])
            sfx = root / "sfx.wav"
            music = root / "music.wav"
            renderer.run([renderer.shutil.which("ffmpeg"), "-hide_banner", "-y", "-f", "lavfi", "-i", "sine=frequency=880:sample_rate=48000", "-t", "0.5", str(sfx)])
            renderer.run([renderer.shutil.which("ffmpeg"), "-hide_banner", "-y", "-f", "lavfi", "-i", "sine=frequency=110:sample_rate=48000", "-t", "1.0", str(music)])
            scene = {
                "clip_id": "clip-1", "trim_start_seconds": 0,
                "trim_end_seconds": 2, "transition": "cut",
                "narration": "", "on_screen_text": "Test caption",
                "_source": source, "_duration": 2.0, "_sfx": sfx
            }
            output = root / "rendered.mp4"
            report = renderer.render(
                {"episode": {"format": "9:16", "title": "Test"}},
                [scene], music, output, root,
                renderer.shutil.which("ffmpeg"), renderer.shutil.which("ffprobe"),
                "en-US-AriaNeural", False, True
            )
            self.assertTrue(output.is_file())
            self.assertEqual(report["status"], "rendered_with_audio")
            self.assertEqual(report["scenes_with_owner_supplied_sound_effects"], 1)
            self.assertEqual(report["background_music"], "owner_supplied_track_mixed")
            media = renderer.probe(output, renderer.shutil.which("ffprobe"))
            self.assertTrue(media["has_video"])
            self.assertTrue(media["has_audio"])
            self.assertGreater(media["duration"], 1.5)


if __name__ == "__main__":
    unittest.main()
