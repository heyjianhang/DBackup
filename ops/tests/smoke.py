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
from urllib.request import urlopen

CLI = Path(__file__).resolve().parents[2] / "dbackup"


def free_port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def exercise(engine, image, folder):
    name = "check-" + secrets.token_hex(5)
    volume = "dbackup-" + name + "-data"
    env = dict(os.environ, DBACKUP_HOME=str(folder / "instances"))
    root = folder / "instances" / name

    def command(*args):
        result = subprocess.run([CLI, "--json", *args], env=env, cwd=folder, capture_output=True, text=True)
        data = json.loads(result.stdout)
        if result.returncode or not data["ok"]:
            raise RuntimeError(data.get("error"))
        return data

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
        str(folder / "archives"),
    ]
    if engine == "podman":
        flags.extend(["--data-volume", volume])
    preview = command(*flags, "--dry-run")
    if preview["image_action"] != "reuse" or root.exists():
        raise RuntimeError("请先导入待测镜像，并核对预演。")
    try:
        command(*flags, "--yes")
        digest = hashlib.sha256((root / ".env").read_bytes()).digest()
        assert command("doctor")["ready"]
        assert command("request", "/api/health")["health"]["database"] == "connected"
        assert command("resolve", f"http://127.0.0.1:{port}")["instance"]["name"] == name
        with urlopen(f"http://127.0.0.1:{port}/api/health", timeout=15) as response:
            assert json.load(response)["status"] == "healthy"
        command("logs", "--limit", "5")
        command("down", "--yes")
        assert command("ps")["container"]["state"] == "absent"
        command("config", "--port", str(free_port()), "--yes")
        command("up", "--yes")
        assert command("doctor")["ready"]
        assert hashlib.sha256((root / ".env").read_bytes()).digest() == digest
        print(engine, "通过安装、端口、目录、健康、改配、停启和密钥复用检查。")
    finally:
        if (root / "instance.json").is_file():
            command("down", "--yes")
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


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--engine", choices=("docker", "podman"), required=True)
    parser.add_argument("--image", required=True)
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix=".dbackup-smoke-", dir=Path.home()) as tmp:
        exercise(args.engine, args.image, Path(tmp).resolve())
