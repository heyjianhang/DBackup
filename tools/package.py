"""按清单构建 CLI 包，可附带同版本的本机镜像。"""

import argparse
import gzip
import hashlib
import json
import re
import subprocess
import tarfile
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FILES = (
    "dbackup",
    "Makefile",
    "LICENSE",
    "README.md",
    "ARCHITECTURE.md",
    "AGENTS.md",
    "CHANGELOG.md",
    "deploy/compose.yaml",
    "deploy/backups.yaml",
    "ops/VERSION",
    "ops/README.md",
    "ops/__init__.py",
    "ops/cli.py",
    "ops/commands.py",
    "ops/instance.py",
    "ops/wizard.py",
    "ops/engine.py",
    "ops/status.py",
    "ops/tests/test_cli.py",
    "ops/tests/test_status.py",
    "ops/tests/test_package.py",
    "ops/tests/smoke.py",
    "ops/tests/restore.py",
    "tools/package.py",
    "docs/zh-CN/installation.md",
    "docs/zh-CN/configuration.md",
    "docs/zh-CN/cli.md",
    "docs/zh-CN/onboarding.md",
    "docs/zh-CN/maintenance.md",
    "docs/zh-CN/troubleshooting.md",
)


def release(root):
    version = (root / "ops/VERSION").read_text().strip()
    match = re.fullmatch(r"(\d+\.\d+\.\d+)-zh\.\d+", version)
    if not match:
        raise ValueError("ops/VERSION 应为 上游版本-zh.修订号")
    app = root / "package.json"
    if app.exists() and json.loads(app.read_text())["version"] != match[1]:
        raise ValueError("ops/VERSION 和 package.json 的上游版本不一致")
    return version


def archive_cli(root, path):
    # Keep a flat archive so an empty server directory is immediately usable.
    with (
        path.open("xb") as f,
        gzip.GzipFile(filename="", mode="wb", fileobj=f, mtime=0) as gz,
        tarfile.open(fileobj=gz, mode="w", dereference=True) as tar,
    ):
        for name in FILES:
            source = root / name
            if source.resolve() != source or not source.is_file():
                raise ValueError(f"发布文件缺失或为符号链接 {name}")
            info = tar.gettarinfo(str(source), arcname=name)
            info.uid = info.gid = info.mtime = 0
            info.uname = info.gname = ""
            info.mode = 0o755 if name == "dbackup" else 0o644
            with source.open("rb") as content:
                tar.addfile(info, content)


def sha256(path):
    checksum = hashlib.sha256()
    with path.open("rb") as f:
        for block in iter(lambda: f.read(1024 * 1024), b""):
            checksum.update(block)
    return checksum.hexdigest()


def build(root, output, engine=None):
    version = release(root)
    output.mkdir(exist_ok=True, parents=True)
    with tempfile.TemporaryDirectory(dir=output) as tmp:
        folder = Path(tmp)
        archive = folder / f"dbackup-cli-{version}.tar.gz"
        archive_cli(root, archive)
        artifacts = [archive]
        if engine:
            image = folder / f"dbackup-image-{version}.tar"
            subprocess.run([engine, "save", "-o", str(image), "localhost/dbackup:" + version], check=True)
            artifacts.append(image)
        checksums = folder / "SHA256SUMS"
        checksums.write_text("".join(f"{sha256(path)}  {path.name}\n" for path in artifacts))
        for path in [*artifacts, checksums]:
            path.replace(output / path.name)
    return archive.name


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--bundle", choices=("docker", "podman"), help="同时导出已构建的默认镜像")
    args = parser.parse_args()
    try:
        name = build(ROOT, ROOT / "build", args.bundle)
    except (ValueError, OSError, subprocess.CalledProcessError) as exc:
        parser.exit(1, f"打包失败，{exc}\n")
    print(f"已生成 build/{name}，校验清单见 build/SHA256SUMS")
