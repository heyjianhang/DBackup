"""Run an isolated lifecycle test against an already imported image."""

import argparse
import hashlib
import json
import os
from pathlib import Path
import secrets
import socket
import subprocess
import tempfile
from urllib.request import ProxyHandler, build_opener

CLI = Path(__file__).resolve().parents[2] / "dbackup"


def free_port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def exercise(engine, image, folder, restore=False):
    name = "check-" + secrets.token_hex(5)
    volume = "dbackup-" + name + "-data"
    env = dict(os.environ, DBACKUP_HOME=str(folder / "instances"))
    root = folder / "instances" / name
    archives = folder / "archives"

    def command(*args):
        result = subprocess.run([CLI, "--json", *args], env=env, cwd=folder, capture_output=True, text=True)
        data = json.loads(result.stdout)
        if result.returncode or not data["ok"]:
            raise RuntimeError(data.get("error"))
        return data

    def preview(*args):
        data = command(*args, "--dry-run")
        if not data["dry_run"] or data["instance"]["directory"] != str(root):
            raise RuntimeError("预演目标与本次临时实例不一致。")
        return data

    def apply(*args):
        preview(*args)
        return command(*args, "--yes")

    port = free_port()
    flags = [
        "setup",
        name,
        "--engine",
        engine,
        "--image",
        image,
        "--port",
        str(port),
        "--backup-dir",
        str(archives),
    ]
    if engine == "podman":
        flags.extend(["--data-volume", volume])
    if preview(*flags)["image_action"] != "reuse" or root.exists():
        raise RuntimeError("请先导入待测镜像，并核对预演。")
    try:
        command(*flags, "--yes")
        digest = hashlib.sha256((root / ".env").read_bytes()).digest()
        assert command("doctor")["ready"]
        ready = command("status", name, "--require-ready")
        assert ready["ready"] and ready["container"]["config_applied"]
        assert command("request", "/api/health")["health"]["database"] == "connected"
        assert command("resolve", f"http://127.0.0.1:{port}")["instance"]["name"] == name
        local = build_opener(ProxyHandler({}))
        with local.open(f"http://127.0.0.1:{port}/api/health", timeout=15) as response:
            assert json.load(response)["status"] == "healthy"
        if restore:
            from restore import exercise_restore

            exercise_restore(engine, name, port)
        command("logs", "--limit", "5")
        apply("config", name, "--timezone", "UTC")
        assert command("status", name)["container"]["config_applied"] is False
        apply("down", name)
        assert command("ps")["container"]["state"] == "absent"
        assert not command("status", name)["ready"]
        apply("config", name, "--port", str(free_port()))
        apply("up", name)
        assert command("doctor")["ready"]
        assert command("status", name, "--require-ready")["ready"]
        assert hashlib.sha256((root / ".env").read_bytes()).digest() == digest
    finally:
        if (root / "instance.json").is_file():
            apply("down", name)
            if engine == "podman":
                owner = subprocess.run(
                    [
                        engine,
                        "volume",
                        "inspect",
                        "--format",
                        '{{index .Labels "io.dbackup.instance"}}',
                        volume,
                    ],
                    text=True,
                    capture_output=True,
                )
                if owner.returncode == 0 and owner.stdout.strip() == str(root):
                    subprocess.run([engine, "volume", "rm", volume], check=True, stdout=subprocess.DEVNULL)
                # The container can own this 0700 mount under a subordinate UID.
                # Remove the empty directory from its parent without traversing it.
                if archives.is_dir():
                    archives.rmdir()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--engine", choices=("docker", "podman"), required=True)
    parser.add_argument("--image", required=True)
    parser.add_argument("--restore", action="store_true", help="在本次临时实例中备份并异名恢复合成 SQLite 数据")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix=".dbackup-smoke-", dir=Path.home()) as tmp:
        exercise(args.engine, args.image, Path(tmp).resolve(), args.restore)
    print(args.engine, "通过安装、端口、目录、健康、改配、停启、密钥复用和清理检查。")
