import json
import os
import re
import subprocess
import tarfile
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from ops import engine, instance
from tools import package


class PackageTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve()
        self.dist = self.root / "build"

    def test_release_matches_the_application_and_default_image(self):
        self.assertEqual(package.release(instance.ROOT), instance.VERSION)
        self.assertEqual(instance.LOCAL_IMAGE, "localhost/dbackup:" + instance.VERSION)
        (self.root / "ops").mkdir()
        (self.root / "ops/VERSION").write_text(instance.VERSION)
        (self.root / "package.json").write_text('{"version":"0.0.0"}')
        with self.assertRaises(ValueError):
            package.release(self.root)
        (self.root / "ops/VERSION").write_text("../unsafe")
        with self.assertRaises(ValueError):
            package.release(self.root)

    def unpack(self, path):
        with tarfile.open(path) as tar:
            self.assertEqual(set(tar.getnames()), set(package.FILES))
            self.assertEqual(tar.getmember("dbackup").mode, 0o755)
            for member in tar:
                self.assertTrue(member.isfile())
                self.assertNotRegex(
                    member.name, r"(^/|\.\.|\.env|instance\.json|snapshots|\.db$|\.git/|^Dockerfile)"
                )
                source = self.root / member.name
                source.parent.mkdir(parents=True, exist_ok=True)
                source.write_bytes(tar.extractfile(member).read())
                source.chmod(member.mode)

    def test_no_private_files_or_links_and_stable_archive(self):
        version = package.release(instance.ROOT)
        path = self.dist / package.build(instance.ROOT, self.dist)
        self.assertEqual(path.name, f"dbackup-cli-{version}.tar.gz")
        first = path.read_bytes()
        self.unpack(path)
        for file in ("ops/local.py", "deploy/private.yaml", "deploy/.env", "instance.json"):
            (self.root / file).write_text("private")
        package.build(self.root, self.dist)
        self.assertEqual(first, path.read_bytes())
        self.assertEqual((self.dist / "SHA256SUMS").read_text(), f"{package.sha256(path)}  {path.name}\n")
        (self.root / "ops/status.py").unlink()
        (self.root / "ops/status.py").symlink_to(self.root / "ops/local.py")
        with self.assertRaises(ValueError):
            package.build(self.root, self.dist)
        self.assertEqual(first, path.read_bytes())

    def test_bundle_exports_only_paired_image(self):
        def save(cmd, **kw):
            self.assertEqual(cmd[:3], ["podman", "save", "-o"])
            self.assertEqual(cmd[4], instance.LOCAL_IMAGE)
            Path(cmd[3]).write_bytes(b"sample")

        with patch.object(subprocess, "run", side_effect=save):
            archive = package.build(instance.ROOT, self.dist, "podman")
        expected = [archive, f"dbackup-image-{instance.VERSION}.tar"]
        self.assertEqual(
            (self.dist / "SHA256SUMS").read_text(),
            "".join(f"{package.sha256(self.dist / f)}  {f}\n" for f in expected),
        )

    def test_fresh_server_without_sources(self):
        path = self.dist / package.build(instance.ROOT, self.dist)
        self.unpack(path)
        env = dict(os.environ, DBACKUP_HOME=str(self.root / "private"))
        output = subprocess.check_output(
            [self.root / "dbackup", "--json", "envs"], env=env, cwd=self.dist, text=True
        )
        self.assertEqual(json.loads(output)["items"], [])
        self.assertFalse((self.root / "private").exists())
        missing = instance.Error("NO_IMAGE", "未找到镜像")
        with patch.object(engine, "ROOT", self.root), patch.object(engine, "run", side_effect=missing):
            cfg = instance.Instance("demo", "podman")
            with self.assertRaises(instance.Error) as exc:
                engine.image_action(cfg)
            self.assertEqual(exc.exception.code, "NO_IMAGE")
            cfg.image = "registry.example.com/example/dbackup:" + instance.VERSION
            self.assertEqual(engine.image_action(cfg), "pull")

    def test_shipped_guide_links(self):
        for page in (p for p in package.FILES if p.endswith(".md")):
            path = instance.ROOT / page
            links = re.findall(r"\]\(([^)\s]+)\)", path.read_text())
            for link in links:
                if "://" not in link and not link.startswith("#"):
                    target = (path.parent / link.split("#")[0]).resolve()
                    self.assertIn(str(target.relative_to(instance.ROOT)), package.FILES, (page, link))
