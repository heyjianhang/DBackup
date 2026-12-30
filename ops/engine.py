"""Engine calls shared by the installer and the read-only commands."""

import hashlib
import json
import os
import re
import subprocess
import sys
import time
from dataclasses import asdict
from pathlib import Path

from .instance import Error, LOCAL_IMAGE, ROOT, read_keys


def run(engine, *args, extra=None, timeout=20, output=None, error="ENGINE_UNAVAILABLE"):
    env = {
        k: v
        for k, v in os.environ.items()
        if not k.startswith(("COMPOSE_", "DBACKUP_", "DB_"))
        and k not in ("ENCRYPTION_KEY", "BETTER_AUTH_SECRET")
    }
    if engine == "podman":
        for key in ("DOCKER_CONTEXT", "DOCKER_HOST", "DOCKER_TLS_VERIFY", "DOCKER_CERT_PATH"):
            env.pop(key, None)
        env["PODMAN_COMPOSE_WARNING_LOGS"] = "false"
    env.update(extra or {})
    try:
        proc = subprocess.run(
            [engine, *args],
            cwd=ROOT / "deploy",
            env=env,
            stdin=subprocess.DEVNULL,
            stdout=output or subprocess.PIPE,
            stderr=subprocess.STDOUT if args[0] == "logs" else subprocess.PIPE,
            timeout=timeout,
        )
    except FileNotFoundError:
        raise Error("ENGINE_MISSING", f"未找到 {engine}，请先安装。") from None
    except subprocess.TimeoutExpired:
        raise Error("TIMEOUT", f"{engine} {args[0]} 等待超时，请检查服务状态。") from None
    if proc.returncode:
        # Engine errors can contain the expanded Compose config and credentials.
        hints = {
            "COMPOSE_UNAVAILABLE": "请检查 Compose 提供程序及其连接的引擎。",
            "INVALID_COMPOSE": "无法解析 Compose 配置，请检查实例目录及镜像名。",
            "START_FAILED": "请检查镜像、目录权限和端口，再查看 dbackup logs。",
            "IMAGE_FAILED": "请检查镜像地址、网络和仓库登录状态。",
            "BUILD_FAILED": "构建失败，请在源码目录用 make image 查看构建日志。",
            "HEALTH_FAILED": "应用健康检查未通过，请检查容器状态和日志。",
            "MOUNT_PERMISSIONS": "应用用户无法写入挂载目录，请检查宿主机路径和权限。",
            "ENGINE_UNAVAILABLE": "请检查容器引擎、虚拟机和访问权限。",
        }
        raise Error(error, f"{engine} {args[0]} 执行失败。{hints.get(error, '请检查容器和存储状态。')}")
    return (proc.stdout or b"").decode(errors="replace").strip()


def probe(engine):
    field = "{{.Version.Version}}" if engine == "podman" else "{{.ServerVersion}}"
    version = run(engine, "info", "--format", field, timeout=8)
    provider = run(engine, "compose", "version", error="COMPOSE_UNAVAILABLE", timeout=10)
    if engine == "podman":
        # Native podman-compose uses the Podman CLI directly and has no "ls".
        # Its version line may follow the version printed by Podman itself.
        native = re.search(r"^podman-compose version v?\d+\.\d+\S*$", provider, re.MULTILINE)
        if native:
            provider = native.group()
        else:
            # Docker Compose still needs a working connection to the Podman API.
            run(engine, "compose", "ls", "-q", error="COMPOSE_UNAVAILABLE")
    return dict(engine=engine, version=version, compose=provider.splitlines()[0] if provider else "Compose")


def config_id(cfg):
    # Only saved non-secret settings. The label lets status detect a pending config, even after moving the CLI.
    return hashlib.sha256(json.dumps(asdict(cfg), sort_keys=True).encode()).hexdigest()


def compose_env(cfg):
    uid, gid = os.getuid() or 1001, os.getgid() or 1001
    if sys.platform != "linux" or cfg.engine == "podman":
        uid = gid = 1001
    return dict(
        DB_IMAGE=cfg.image,
        DB_BIND=cfg.bind,
        DB_PORT=str(cfg.port),
        DB_URL=cfg.address,
        DB_PROXIES=cfg.trusted_proxies,
        DB_HTTP=str(cfg.access != "https").lower(),
        DB_TZ=cfg.timezone,
        DB_UID=str(uid),
        DB_GID=str(gid),
        DB_PROJECT=cfg.project,
        DB_CONFIG=config_id(cfg),
        DB_OWNER=str(cfg.folder),
        DB_DATA=cfg.data_dir or "app-data",
        DB_VOLUME=cfg.data_volume or cfg.project + "-unused",
        DB_TMP=cfg.tmp_dir,
        DB_BACKUPS=cfg.backup_dir,
        DB_LABEL=":Z" if Path("/sys/fs/selinux/enforce").exists() else "",
    )


def compose(cfg, *args, check=False):
    options = ["-p", cfg.project, "-f", "compose.yaml"]
    if cfg.backup_dir:
        options += ["-f", "backups.yaml"]
    keys = (
        dict(ENCRYPTION_KEY="0" * 64, BETTER_AUTH_SECRET="unused-for-config")
        if check
        else read_keys(cfg.folder)
    )
    return run(
        cfg.engine,
        "compose",
        *options,
        *args,
        extra={**compose_env(cfg), **keys},
        timeout=30 if check else 300,
        error="INVALID_COMPOSE" if check else "START_FAILED",
    )


def status(cfg):
    fmt = ('{{.Names}}|{{.Label "io.dbackup.instance"}}|{{.State}}|{{.Image}}|'
           '{{.Label "io.dbackup.config"}}|{{.Ports}}')
    rows = run(
        cfg.engine, "ps", "-a", "--filter", "label=com.docker.compose.project=" + cfg.project, "--format", fmt
    )
    if not rows:
        return dict(state="absent", name=cfg.project)
    parts = rows.split("|", 5)
    if "\n" in rows or len(parts) != 6 or parts[:2] != [cfg.project, str(cfg.folder)]:
        raise Error("FOREIGN_PROJECT", f"{cfg.project} 已由其他部署管理，请核对目录和实例名。")
    result = dict(name=parts[0], state=parts[2].lower(), image=parts[3], ports=parts[5])
    if parts[4] not in ("", "<no value>", "<nil>"):
        result["config_applied"] = parts[4] == config_id(cfg)
    return result


def image_action(cfg):
    try:
        run(cfg.engine, "image", "inspect", cfg.image, "--format", "{{.Id}}", error="NO_IMAGE")
        return "reuse"
    except Error as exc:
        if exc.code != "NO_IMAGE":
            raise
    if cfg.image == LOCAL_IMAGE:
        if not (ROOT / "Dockerfile").exists():
            raise Error("NO_IMAGE", "请先导入汉化镜像，或通过 --image 指定已发布的镜像。")
        return "build"
    return "pull"


def prepare_image(cfg, action):
    if action == "build":
        run(cfg.engine, "build", "-t", cfg.image, str(ROOT), timeout=3600, error="BUILD_FAILED")
    elif action == "pull":
        run(cfg.engine, "pull", cfg.image, timeout=1800, error="IMAGE_FAILED")


def mounts(cfg):
    # Check permissions as the application user, not the container's root user.
    paths = ["/data", "/tmp"] + (["/backups"] if cfg.backup_dir else [])
    run(
        cfg.engine,
        "exec",
        cfg.project,
        "/bin/sh",
        "-ec",
        'for dir do gosu "$PUID:$PGID" test -w "$dir"; done',
        "dbackup-check",
        *paths,
        error="MOUNT_PERMISSIONS",
    )


def health(cfg):
    # Probe loopback inside this instance. HTTPS uses its built-in self-signed certificate.
    secure = cfg.access == "https"
    scheme = "https" if secure else "http"
    body = run(
        cfg.engine,
        "exec",
        cfg.project,
        "/usr/bin/curl",
        "-fsSk" if secure else "-fsS",
        "--max-time",
        "4",
        f"{scheme}://127.0.0.1:3000/api/health",
        timeout=8,
        error="HEALTH_FAILED",
    )
    try:
        data = json.loads(body)
        if isinstance(data, dict) and data.get("status") == "healthy" and data.get("database") == "connected":
            return {
                key: data[key]
                for key in ("status", "database", "uptime", "timestamp", "responseTime", "memory")
                if key in data
            }
    except ValueError:
        pass
    raise Error("HEALTH_FAILED", "应用或数据库未就绪。")


def start(cfg, timeout=180):
    compose(cfg, "up", "-d")
    end = time.monotonic() + timeout
    while True:
        try:
            return health(cfg)
        except Error as exc:
            if exc.code not in ("HEALTH_FAILED", "TIMEOUT"):
                raise
        if time.monotonic() >= end:
            raise Error(
                "NOT_READY", f"启动后未就绪，请运行 dbackup logs {cfg.name} 和 dbackup doctor {cfg.name}。"
            )
        time.sleep(2)


def logs(cfg, since, limit):
    if not re.fullmatch(r"\d{1,6}[smh]", since):
        raise Error("INVALID_RANGE", "--since 格式如 30s、10m、2h。")
    out = run(cfg.engine, "logs", "--tail", str(limit), "--since", since, cfg.project, error="LOGS_FAILED")
    for value in read_keys(cfg.folder).values():
        out = out.replace(value, "[已隐藏]")
    out = re.sub(
        r"(?im)(bearer[ \t]+|(?:secret|token|key|password|cookie|authorization)[\x22']?[ \t]*[:=][ \t]*).*$",
        r"\1[已隐藏]",
        out,
    )
    return ["".join(c for c in line if c.isprintable()) for line in out.splitlines()[-limit:]]
