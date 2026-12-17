import os
import tempfile
import unittest
from unittest.mock import patch

storage = tempfile.TemporaryDirectory()
with patch.dict(os.environ, ABSOLUTE_HOME=storage.name):
    import launcher as app


class LauncherTest(unittest.TestCase):
    def test_launch(self):
        for profile in app.profiles[:2]:
            with self.subTest(loader=profile["loader"]), \
                    patch.object(app.mc.fabric, "get_latest_loader_version", return_value="0.16.0"), \
                    patch.object(app.mc.fabric, "install_fabric") as fabric, \
                    patch.object(app.mc.install, "install_minecraft_version") as vanilla, \
                    patch.object(app.mc.command, "get_minecraft_command", return_value=["java"]) as command, \
                    patch.object(app.subprocess, "call", return_value=0) as run:
                self.assertTrue(app.lock.acquire(False))
                app.launch(profile, dict(name="Test", id="abc", access_token="test"))
                expected = profile["version"]
                if profile["loader"] == "Fabric":
                    fabric.assert_called_once()
                    expected = "fabric-loader-0.16.0-" + expected
                else:
                    vanilla.assert_called_once()
                self.assertEqual(command.call_args.args[0], expected)
                self.assertEqual(run.call_args.kwargs["cwd"], app.root / profile["id"])
                self.assertFalse(app.lock.locked())

    def test_access(self):
        self.assertEqual(app.app.test_client().post("/api/state").status_code, 403)

    def test_bad_hash(self):
        file = dict(url="https://cdn.modrinth.com/test.jar", hashes={"sha512": "invalid"})
        with patch.object(app, "fetch", return_value=[dict(files=[file])]), \
                patch.object(app.requests, "get") as get:
            get.return_value.content = b"bad"
            result = app.app.test_client().post("/api/mod", headers={"X-Absolute": app.key},
                                                json=dict(id="survival", slug="test"))
            self.assertIn("сумма", result.json["error"])
            self.assertFalse((app.root / "survival/mods/test.jar").exists())
