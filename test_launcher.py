import os
import tempfile
import unittest
from unittest.mock import patch

storage = tempfile.TemporaryDirectory()
with patch.dict(os.environ, ABSOLUTE_HOME=storage.name):
    import launcher as app


class LauncherTest(unittest.TestCase):
    def setUp(self):
        profiles = [
            dict(id="survival", name="Survival", version="1.21.1", loader="Fabric", icon=0),
            dict(id="vanilla", name="Vanilla", version="1.21.4", loader="Vanilla", icon=1)]
        patcher = patch.object(app, "profiles", profiles)
        patcher.start()
        self.addCleanup(patcher.stop)

    def test_hide_unused_samples(self):
        import json
        from pathlib import Path
        with tempfile.TemporaryDirectory() as tmp, patch.object(app, "root", Path(tmp)), \
                patch.object(app, "config", Path(tmp) / "profiles.json"):
            self.assertEqual(app.load_profiles(), [])
            app.config.write_text(json.dumps(app.profiles))
            self.assertEqual(app.load_profiles(), [])
            (app.root / "survival").mkdir()
            self.assertEqual(app.load_profiles(), app.profiles[:1])
            app.profiles[1]["name"] = "Custom"
            app.config.write_text(json.dumps(app.profiles))
            self.assertEqual(app.load_profiles(), app.profiles)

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

    def test_java_process(self):
        import json
        import subprocess
        import zipfile
        profile = dict(id="java-test", version="1.21.1", loader="Vanilla", name="Java", ram=1)
        folder = app.root / profile["id"]
        version = folder / "versions" / profile["version"]
        version.mkdir(parents=True)
        source = folder / "Probe.java"
        source.write_text('public class Probe { public static void main(String[] args) {'
                          'System.out.println("Player=" + args[0]); }}')
        subprocess.run(["java", "-m", "jdk.compiler/com.sun.tools.javac.Main", str(source)], check=True)
        with zipfile.ZipFile(version / "1.21.1.jar", "w") as jar:
            jar.write(folder / "Probe.class", "Probe.class")
        manifest = dict(id="1.21.1", mainClass="Probe", type="release", libraries=[],
                        arguments=dict(jvm=["-cp", "${classpath}"], game=["${auth_player_name}"]))
        (version / "1.21.1.json").write_text(json.dumps(manifest))
        with patch.object(app.mc.install, "install_minecraft_version") as installer:
            self.assertTrue(app.lock.acquire(False))
            app.launch(profile, None)
            self.assertEqual(app.installed(profile), "1.21.1")
            self.assertTrue(app.lock.acquire(False))
            app.launch(profile, dict(name="Test", id="abc", access_token="test"))
            installer.assert_called_once()
        self.assertIn("Player=Test", (folder / "game.log").read_text())

    def test_mod_install_remove(self):
        import hashlib
        body = b"example"
        file = dict(url="https://cdn.modrinth.com/test.jar", hashes={"sha512": hashlib.sha512(body).hexdigest()})
        client = app.app.test_client()
        args = dict(headers={"X-Absolute": app.key}, json=dict(id="survival", slug="sample"))
        with patch.object(app, "fetch", return_value=[dict(files=[file], version_number="1")]), \
                patch.object(app.requests, "get") as get:
            get.return_value.content = body
            self.assertEqual(client.post("/api/mod", **args).json["id"], "survival")
        target = app.root / "survival/mods/sample.jar"
        self.assertEqual(target.read_bytes(), body)
        self.assertEqual(client.post("/api/remove", **args).json["id"], "survival")
        self.assertFalse(target.exists())
