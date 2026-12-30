"""Deployment operations. Planning never starts a container or writes instance files."""

import dataclasses
import shutil
import socket
import sys
import tarfile
from datetime import datetime

from . import engine, wizard
from .instance import ENGINES, Error, load, names, read_keys, resolve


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
    result = dict(installed=True, auth="not_required", ready=False, checks=[])
    checks = result["checks"]

    def inspect(name, fn):
        try:
            data = fn()
            checks.append(dict(name=name, ok=True))
            return data
        except (Error, OSError) as exc:
            checks.append(dict(name=name, ok=False, message=str(exc)))
            return None

    inspect("实例密钥", lambda: read_keys(cfg.folder))
    result["disks"] = inspect("磁盘", lambda: disks(cfg))
    result["runtime"] = inspect("容器引擎", lambda: engine.probe(cfg.engine))
    if result["runtime"]:
        inspect("Compose 配置", lambda: engine.compose(cfg, "config", "--quiet", check=True))
        state = result["container"] = inspect("实例归属", lambda: engine.status(cfg))
        if state and state["state"] == "running":
            inspect("端口映射", lambda: port_check(cfg))
            inspect("应用目录权限", lambda: engine.mounts(cfg))
            result["health"] = inspect("应用和数据库", lambda: engine.health(cfg))
            result["ready"] = all(c["ok"] for c in checks)
        elif state:
            checks.append(
                dict(name="容器状态", ok=False, message=f"容器未运行，请执行 dbackup up {cfg.name}。")
            )
    return result


def approve(args, cfg, details):
    if args.dry_run:
        return False
    if args.interactive:
        print("\n" + "\n".join(wizard.describe(cfg.public()) + details))
        if input("\n确认执行？[y/N] ").strip().lower() in ("y", "yes"):
            return True
        raise Error("CANCELLED", "已取消，没有执行变更。")
    if not args.yes:
        raise Error("CONFIRM_REQUIRED", "请使用 --dry-run 预演，或用 --yes 执行。")
    return True


def preflight(cfg, previous, state, fresh):
    wizard.check_dirs(cfg, fresh, previous)
    if fresh and state["state"] != "absent":
        raise Error("ALREADY_INSTALLED", "实例容器已存在，请核对原实例目录。")
    if cfg.data_volume:
        volumes = engine.run(cfg.engine, "volume", "ls", "--format", "{{.Name}}").splitlines()
        if cfg.data_volume not in volumes and (cfg.folder / ".initialized").exists():
            raise Error("MISSING_DATA", "原应用数据卷不存在，请核对引擎、运行账号和卷名。")
        if cfg.data_volume in volumes:
            owner = engine.run(
                cfg.engine,
                "volume",
                "inspect",
                "--format",
                '{{index .Labels "io.dbackup.instance"}}',
                cfg.data_volume,
            )
            if fresh or owner != str(cfg.folder):
                raise Error("VOLUME_IN_USE", "命名卷已由其他部署使用，请选择新的卷名。")
    if state["state"] != "running" or f":{cfg.port}->" not in state.get("ports", ""):
        try:
            with socket.socket() as port:
                port.bind((cfg.bind, cfg.port))
        except OSError:
            raise Error(
                "PORT_UNAVAILABLE", f"{cfg.bind}:{cfg.port} 无法监听，请检查地址和端口占用。"
            ) from None
    engine.compose(cfg, "config", "--quiet", check=True)
    return disks(cfg)


def snapshot(cfg):
    directory = cfg.folder / "snapshots" / datetime.now().strftime("%Y%m%d-%H%M%S")
    directory.mkdir(mode=0o700, parents=True)
    try:
        for name in (".env", "instance.json"):
            shutil.copyfile(cfg.folder / name, directory / name)
        with (directory / "data.tar").open("xb") as output:
            engine.run(
                cfg.engine,
                "cp",
                cfg.project + ":/data/.",
                "-",
                output=output,
                timeout=1800,
                error="SNAPSHOT_FAILED",
            )
        with tarfile.open(directory / "data.tar") as archive:
            if not any(m.isfile() and m.name.endswith("/dbackup.db") and m.size for m in archive):
                raise Error("SNAPSHOT_FAILED", "数据归档缺少应用数据库。")
    except (Error, OSError, tarfile.TarError) as exc:
        raise Error(
            "SNAPSHOT_FAILED", "升级前备份未完成，保留原镜像和配置，请检查磁盘并执行 dbackup up。"
        ) from exc
    return str(directory)


def change(args, old):
    action = args.action
    fresh = old is None
    if action == "setup" and old:
        raise Error(
            "ALREADY_INSTALLED", f"{old.name} 已配置。请用 up 启动，修改设置用 config，升级用 upgrade。"
        )
    cfg = wizard.plan(args, old) if action in ("setup", "config") else old
    if action == "upgrade":
        cfg = dataclasses.replace(old, image=args.image).validate()
        if cfg.image == old.image:
            raise Error("SAME_IMAGE", "请使用不同版本的镜像标签或摘要。")
    if old:
        read_keys(old.folder)
    result = dict(dry_run=args.dry_run, instance=cfg.public(), plan=[])
    details = result["plan"]
    state = engine.status(cfg)
    if action == "down":
        details.append("停止并移除实例容器，保留目录、命名卷和密钥。")
        if approve(args, cfg, details) and state["state"] != "absent":
            engine.compose(cfg, "down")
        return result
    if action == "upgrade" and state["state"] != "running":
        raise Error("NOT_RUNNING", "升级前请先启动原实例并确认没有正在运行的任务。")
    result["runtime"] = engine.probe(cfg.engine)
    result["disks"] = preflight(cfg, old, state, fresh)
    if action == "config":
        details.append(f"只保存配置，不迁移文件。运行 dbackup up {cfg.name} 应用。")
        result["changes"] = {
            k: dict(before=v, after=getattr(cfg, k))
            for k, v in dataclasses.asdict(old).items()
            if v != getattr(cfg, k)
        }
        if approve(args, cfg, details):
            cfg.save()
        return result
    image = result["image_action"] = engine.image_action(cfg)
    details.append(
        {
            "reuse": "复用引擎中的镜像。",
            "pull": "拉取指定镜像。",
            "build": "使用当前 Fork 的 Dockerfile 构建汉化镜像，首次构建需要一些时间。",
        }[image]
    )
    if action == "upgrade":
        details.append("请确认没有运行中的任务。停服后归档 /data 和实例配置，再用新版本启动。")
    details.append(("生成并保存实例密钥。" if fresh else "保留原有密钥。") + "启动并等待健康检查。")
    if not approve(args, cfg, details):
        return result
    if not args.json:
        print(details[0], file=sys.stderr, flush=True)
    engine.prepare_image(cfg, image)
    if action == "upgrade":
        engine.compose(old, "stop")
        result["snapshot"] = snapshot(old)
        if not args.json:
            print("升级前备份保存在 " + result["snapshot"], file=sys.stderr)
        cfg.save()
    if fresh:
        cfg.save(fresh=True)
    for path in cfg.paths():
        path.mkdir(parents=True, exist_ok=True, mode=0o700)
    result["health"] = engine.start(cfg)
    (cfg.folder / ".initialized").touch(exist_ok=True)
    port_check(cfg)
    engine.mounts(cfg)
    if fresh:
        result["next"] = "在浏览器完成管理员初始化或恢复配置，然后设置备份目标和任务。"
    return result


def execute(args):
    action = args.action
    if action == "envs":
        all_names = names()
        page = all_names[args.offset : args.offset + args.limit]
        more = args.offset + len(page)
        return dict(
            items=[load(n).public() for n in page],
            total=len(all_names),
            next_offset=more if more < len(all_names) else None,
        )
    if action == "setup":
        name = args.name or "main"
        return change(args, load(name) if name in names() else None)
    if action == "doctor" and not args.name and not names():
        return doctor(None)
    cfg = load(resolve(args.name))
    if action == "resolve":
        return dict(instance=cfg.public())
    if action == "doctor":
        return dict(instance=cfg.public(), **doctor(cfg))
    if action in ("config", "up", "down", "upgrade"):
        return change(args, cfg)
    state = engine.status(cfg)
    if action == "ps":
        return dict(instance=cfg.public(), container=state)
    if state["state"] == "absent":
        raise Error("NOT_RUNNING", f"未找到实例容器，请先运行 dbackup up {cfg.name}。")
    if action == "logs":
        return dict(instance=cfg.public(), lines=engine.logs(cfg, args.since, args.limit))
    return dict(instance=cfg.public(), path="/api/health", health=engine.health(cfg))
