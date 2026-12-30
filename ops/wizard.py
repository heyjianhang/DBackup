"""The terminal wizard and flags build the same deployment plan."""

import dataclasses
import os
import shutil

from .instance import ACCESS, ENGINES, Error, Instance, home, path_of, load


def ask(label, default="", choices=()):
    if choices:
        print("  " + "    ".join(f"{i}. {item}" for i, item in enumerate(choices.values(), 1)))
    hint = choices.get(default, default) if choices else default
    while True:
        value = input(f"  {label} [{hint or '必填'}] › ").strip() or default
        if not value:
            continue
        if not choices or value in choices:
            return value
        if value.isascii() and value.isdigit() and 1 <= int(value) <= len(choices):
            return list(choices)[int(value) - 1]
        print("  请输入选项编号。")


def plan(args, previous=None):
    interactive = args.interactive
    if previous:
        cfg = dataclasses.replace(previous)
    else:
        default = next((item for item in ENGINES if shutil.which(item)), "docker")
        cfg = Instance(args.name or "main", args.engine or default)
        cfg.data_dir = str(cfg.folder / "data")
        cfg.tmp_dir = str(cfg.folder / "tmp")
    if interactive:
        mode = "修改配置" if previous else "安装"
        print(f"\nDBackup · {mode} · {cfg.name}" + (" · 仅预演" if args.dry_run else ""))
        print("\n1  运行环境")
        if not previous and not args.engine:
            engines = {e: e.title() + ("" if shutil.which(e) else "（未安装）") for e in ENGINES}
            cfg.engine = ask("容器引擎", cfg.engine, engines)
        if not previous and not args.image:
            cfg.image = ask("镜像与版本", cfg.image)
    if not previous and args.image:
        cfg.image = args.image

    def field(key, title, choices=()):
        value = getattr(args, key, None)
        if value is None:
            value = getattr(cfg, key)
            if interactive:
                value = ask(title, str(value), choices)
        return value

    cfg.timezone = field("timezone", "时区")
    if interactive:
        print("\n2  访问方式")
    mode = field("access", "如何访问", dict(zip(ACCESS, ("仅本机 HTTP", "已有反向代理", "内置 HTTPS"))))
    if mode != cfg.access:
        cfg.url, cfg.bind, cfg.trusted_proxies = "", "127.0.0.1", "none"
    cfg.access = mode
    try:
        cfg.port = int(field("port", "宿主机端口"))
    except ValueError:
        raise Error("INVALID_PORT", "请输入数字端口。") from None
    if mode == "https" or args.bind:
        cfg.bind = field("bind", "监听 IPv4 地址")
    if mode == "proxy" or (mode == "https" and cfg.bind == "0.0.0.0") or args.url:
        cfg.url = field("url", "浏览器访问地址（含 https://）").rstrip("/")
    elif mode == "https" and interactive:
        cfg.url = input(f"  浏览器访问地址 [回车使用 {cfg.address}] › ").strip().rstrip("/") or cfg.url
    if mode == "proxy" or args.trusted_proxies:
        cfg.trusted_proxies = field("trusted_proxies", "受信任的代理 IP 或网段")
    if interactive:
        print("\n3  运行目录")
        print("  使用独立目录保存应用数据库和证书。临时目录用于打包及恢复。")
    if not previous:
        volume = args.data_volume
        if not volume and not args.data_dir and interactive:
            if ask("应用数据", "dir", {"dir": "宿主机目录", "volume": "命名卷"}) == "volume":
                volume = ask("卷名", cfg.project + "-data")
        if volume:
            cfg.data_volume, cfg.data_dir = volume, ""
        else:
            cfg.data_dir = path_of(field("data_dir", "应用数据目录 → /data"))
    cfg.tmp_dir = path_of(field("tmp_dir", "临时目录 → /tmp"))
    if args.no_backup_dir:
        cfg.backup_dir = ""
    elif args.backup_dir:
        cfg.backup_dir = path_of(args.backup_dir)
    elif interactive:
        choice = ask("挂载本地备份目录？", "yes" if cfg.backup_dir else "no", {"no": "不挂载", "yes": "挂载"})
        cfg.backup_dir = (
            path_of(ask("本地备份目录 → /backups", cfg.backup_dir or str(cfg.folder / "backups")))
            if choice == "yes"
            else ""
        )
    return cfg.validate()


def check_dirs(cfg, fresh=False, previous=None):
    if (cfg.folder / ".initialized").exists() and cfg.data_dir and not os.path.isdir(cfg.data_dir):
        raise Error("MISSING_DATA", "原应用数据目录不存在，请检查目录和磁盘挂载。")
    for path in cfg.paths():
        if not path.exists() or previous and str(path) == previous.tmp_dir:
            continue
        if (fresh or str(path) == cfg.tmp_dir) and str(path) != cfg.backup_dir and any(path.iterdir()):
            raise Error("DIRECTORY_IN_USE", f"请为新实例选择空目录，已有文件的目录为 {path}。")
    if fresh and cfg.folder.exists():
        raise Error("DIRECTORY_IN_USE", f"{cfg.folder} 已存在，请核对原配置或另选实例名。")
    # The image changes permissions on /data and /tmp at startup.
    for other in home().glob("*/instance.json"):
        if other.parent == cfg.folder:
            continue
        installed = load(other.parent.name)
        for path in installed.paths():
            if any(p == path or p in path.parents or path in p.parents for p in cfg.paths()):
                raise Error("DIRECTORY_IN_USE", f"目录与实例 {installed.name} 的挂载重叠。")


def describe(cfg):
    return [
        f"实例      {cfg['name']} · {cfg['engine'].title()} · {cfg['timezone']}",
        f"镜像      {cfg['image']}",
        f"入口      {cfg['address']}",
        f"监听      {cfg['bind']}:{cfg['port']} → 3000",
        f"应用数据  {cfg['data_dir'] or '命名卷 ' + cfg['data_volume']} → /data",
        f"临时目录  {cfg['tmp_dir']} → /tmp",
        "本地备份  " + (cfg["backup_dir"] + " → /backups" if cfg["backup_dir"] else "不挂载"),
    ]
