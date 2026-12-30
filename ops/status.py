"""Read-only instance readiness and deployment diagnostics."""

import shutil

from . import engine
from .instance import ENGINES, Error, read_keys


def probe_all():
    result = []
    for kind in ENGINES:
        try:
            result.append(dict(ok=True, **engine.probe(kind)))
        except Error as exc:
            result.append(dict(engine=kind, ok=False, code=exc.code, message=str(exc)))
    return result


def disks(cfg):
    rows = []
    for path in cfg.paths():
        parent = next(p for p in [path, *path.parents] if p.exists())
        rows.append(dict(path=str(path), exists=path.is_dir(), free_bytes=shutil.disk_usage(parent).free))
    return rows


def port_check(cfg):
    expected = f"{cfg.bind}:{cfg.port}"
    published = engine.run(cfg.engine, "port", cfg.project, "3000/tcp").splitlines()
    if expected not in published:
        raise Error("PORT_MISMATCH", f"当前端口和配置不同，请运行 dbackup up {cfg.name}。")


def inspect(checks, name, fn):
    try:
        data = fn()
    except Error as exc:
        checks.append(dict(name=name, ok=False, code=exc.code, message=str(exc)))
    except OSError:
        checks.append(dict(name=name, ok=False, code="IO_ERROR", message="请检查目录、权限和磁盘。"))
    else:
        checks.append(dict(name=name, ok=True))
        return data


def status(cfg):
    # A failed query or an unverified owner is not a stopped service. Never exec into it.
    container = engine.status(cfg)
    checks = []
    result = dict(auth="not_required", container=container, checks=checks, ready=False)
    if container["state"] != "running":
        command = f"dbackup up {cfg.name} --dry-run"
        checks.append(dict(name="容器状态", ok=False, code="NOT_RUNNING", message="实例容器未运行。"))
        result["next"] = command
        return result
    checks.append(dict(name="容器状态", ok=True))
    if "config_applied" in container:
        if container["config_applied"]:
            checks.append(dict(name="已应用保存的配置", ok=True))
        else:
            checks.append(
                dict(
                    name="已应用保存的配置",
                    ok=False,
                    code="CONFIG_PENDING",
                    message=f"配置已变更，请先预演 dbackup up {cfg.name} --dry-run。",
                )
            )
    inspect(checks, "端口映射", lambda: port_check(cfg))
    inspect(checks, "应用目录权限", lambda: engine.mounts(cfg))
    result["health"] = inspect(checks, "应用和数据库", lambda: engine.health(cfg))
    result["ready"] = all(item["ok"] for item in checks)
    return result


def doctor(cfg):
    if cfg is None:
        engines = probe_all()
        return dict(
            installed=False,
            engines=engines,
            ready=any(r["ok"] for r in engines),
            auth="not_required",
            next="dbackup setup",
        )
    checks = []
    result = dict(installed=True, auth="not_required", ready=False, checks=checks)
    inspect(checks, "实例密钥", lambda: read_keys(cfg.folder))
    result["disks"] = inspect(checks, "磁盘", lambda: disks(cfg))
    result["runtime"] = inspect(checks, "容器引擎", lambda: engine.probe(cfg.engine))
    if result["runtime"]:
        inspect(checks, "Compose 配置", lambda: engine.compose(cfg, "config", "--quiet", check=True))
        current = inspect(checks, "实例归属", lambda: status(cfg))
        if current:
            checks.extend(current.pop("checks"))
            result.update(current)
            result["ready"] = all(item["ok"] for item in checks)
    return result
