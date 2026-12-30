"""Command parser, human-readable output and JSON contract."""

import argparse
import json
import os
import sys

from .commands import execute
from .instance import ACCESS, ENGINES, LOCAL_IMAGE, VERSION, Error
from .wizard import describe


class Parser(argparse.ArgumentParser):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs, allow_abbrev=False, add_help=False)
        self._positionals.title = "参数"
        self._optionals.title = "选项"
        self.add_argument("-h", "--help", action="help", help="显示帮助")
        self.add_argument(
            "--json", action="store_true", default=argparse.SUPPRESS, help="输出 JSON 并关闭交互"
        )

    def error(self, message):
        raise Error("USAGE", f"参数有误，请运行 {self.prog} --help。")


COMMANDS = {
    "setup": "安装实例，默认名称为 main",
    "envs": "列出本机的部署实例",
    "resolve": "按实例名、项目名或 URL 定位实例",
    "doctor": "检查引擎、配置、磁盘与服务健康",
    "status": "只读检查实例是否就绪，供日常查看和部署验收",
    "ps": "查看运行状态和端口",
    "logs": "查看容器日志",
    "request": "只读查询 /api/health",
    "config": "预览或保存配置，使用 up 应用",
    "up": "启动实例或应用已保存的配置",
    "down": "停止实例，保留目录、卷和密钥",
    "upgrade": "备份应用数据和配置后更新镜像",
}


def parse(argv):
    parser = Parser(
        prog="dbackup",
        description="DBackup · 容器安装与运维",
        usage="%(prog)s [--json] <命令> [参数]",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""快速开始
  dbackup setup                      中文安装向导
  dbackup setup --engine podman --dry-run
  dbackup --json doctor              检查本机或唯一实例
  dbackup status main --require-ready --json
  dbackup logs --since 10m
  dbackup request /api/health
  dbackup <命令> --help               查看可选参数""",
    )
    version = "dbackup " + VERSION
    if "--json" in argv:
        version = json.dumps(dict(ok=True, action="version", version=VERSION, default_image=LOCAL_IMAGE))
    parser.add_argument("--version", action="version", version=version, help="显示版本")
    sub = parser.add_subparsers(dest="action", required=True, title="命令", metavar="<命令>")
    for name, desc in COMMANDS.items():
        cmd = sub.add_parser(name, prog=f"dbackup {name}", description=desc, help=desc)
        if name != "envs":
            cmd.add_argument("name", nargs="?", metavar="实例", help="例如 main、staging 或 production")
        if name == "request":
            cmd.add_argument("path", choices=("/api/health",), help="仅允许应用健康检查")
        if name == "status":
            cmd.add_argument("--require-ready", action="store_true", help="实例未就绪时退出码为 1")
        if name in ("envs", "logs"):
            cmd.add_argument("--limit", type=int, default=20 if name == "envs" else 100, help="最多 500 条")
        if name == "envs":
            cmd.add_argument("--offset", type=int, default=0, help="跳过多少条")
        if name == "logs":
            cmd.add_argument("--since", default="10m", help="如 30s、10m、2h")
        if name in ("setup", "config", "up", "down", "upgrade"):
            flags = cmd.add_mutually_exclusive_group()
            flags.add_argument("--dry-run", action="store_true", help="预览且不写入")
            flags.add_argument("--yes", action="store_true", help="直接执行已指定的变更")
        if name in ("setup", "upgrade"):
            cmd.add_argument("--image", required=name == "upgrade", help="指定汉化镜像与标签或摘要")
        if name == "setup":
            cmd.add_argument("--engine", choices=ENGINES, help="容器引擎")
            data = cmd.add_mutually_exclusive_group()
            data.add_argument("--data-dir", help="应用数据目录，默认使用实例下的 data")
            data.add_argument("--data-volume", help="使用新的命名卷保存应用数据")
        if name in ("setup", "config"):
            cmd.add_argument("--access", choices=ACCESS, help="本机、反向代理或内置 HTTPS")
            cmd.add_argument("--port", type=int, help="宿主机端口，默认 13001")
            cmd.add_argument("--bind", help="内置 HTTPS 的监听 IPv4 地址")
            cmd.add_argument("--url", help="外部 HTTPS 访问地址，反代模式必填")
            cmd.add_argument("--trusted-proxies", help="信任的代理 IP 或网段，逗号分隔")
            cmd.add_argument("--timezone", help="时区，默认 Asia/Shanghai")
            cmd.add_argument("--tmp-dir", help="临时打包与恢复目录")
            local = cmd.add_mutually_exclusive_group()
            local.add_argument("--backup-dir", help="将本地备份目录挂载到 /backups")
            local.add_argument("--no-backup-dir", action="store_true", help="不挂载本地备份目录，保留文件")
    args = parser.parse_args(argv)
    args.json = getattr(args, "json", False)
    args.interactive = not args.json and not getattr(args, "yes", False) and sys.stdin.isatty()
    if not 1 <= getattr(args, "limit", 1) <= 500 or getattr(args, "offset", 0) < 0:
        parser.error("")
    return args


def show(action, data):
    if action == "logs":
        print("\n".join(data["lines"]))
        return
    if action == "request":
        print(json.dumps(data["health"], indent=2))
        return
    if action == "envs":
        for item in data["items"]:
            print(f"{item['name']} · {item['engine']} · {item['address']} · {item['image']}")
        if not data["total"]:
            print("尚未安装实例。请运行 dbackup setup。")
        return
    if data.get("dry_run"):
        print("预演 · 未写入任何变更")
    cfg = data.get("instance")
    if action == "status":
        title = "已就绪" if data["ready"] else "未就绪"
        print(f"{cfg['name']} · {cfg['engine'].title()} · {title} · {data['container']['state']}")
        print("配置入口  " + cfg["address"])
        for item in data["checks"]:
            if not item["ok"]:
                print(f"× {item['name']}  {item['message']}")
        if data.get("next"):
            print(data["next"])
        return
    if cfg:
        print("\n".join(describe(cfg)))
    for item in data.get("engines", []):
        print(item["engine"].title(), "·", item.get("compose") or item.get("message"))
    for item in data.get("checks", []):
        print("✓" if item["ok"] else "×", item["name"], item.get("message", ""))
    for item in data.get("disks") or []:
        print(f"可用 {item['free_bytes'] / 2**30:.1f} GiB · {item['path']}")
    if data.get("container"):
        container = data["container"]
        print("容器", container["state"], container.get("image", ""), container.get("ports", ""))
    for detail in data.get("plan", []):
        print(detail)
    for key, value in data.get("changes", {}).items():
        print(f"{key}  {value['before']} → {value['after']}")
    if data.get("health"):
        print("应用与数据库正常。")
    if data.get("next"):
        print(data["next"])


def main(argv):
    os.umask(0o077)
    action = None
    try:
        args = parse(argv)
        action = args.action
        data = execute(args)
        strict = action == "doctor" or (action == "status" and args.require_ready)
        ok = not strict or data["ready"]
        if not ok:
            data["error"] = {"code": "NOT_READY", "message": "环境或实例尚未就绪，请查看检查结果。"}
        if args.json:
            print(json.dumps(dict(ok=ok, action=action, version=VERSION, **data), ensure_ascii=False))
        else:
            show(action, data)
        return 0 if ok else 1
    except (Error, EOFError, KeyboardInterrupt, OSError) as exc:
        if isinstance(exc, Error):
            code, message = exc.code, str(exc)
        elif isinstance(exc, OSError):
            code, message = "IO_ERROR", f"文件操作失败，请检查目录、权限和空间（{exc.strerror}）。"
        else:
            code, message = "CANCELLED", "操作已中止，请用 doctor 核对实例状态。"
        if "--json" in argv:
            print(
                json.dumps(
                    dict(ok=False, action=action, error=dict(code=code, message=message)), ensure_ascii=False
                )
            )
        else:
            print(message, file=sys.stderr)
        return 2 if code == "USAGE" else 1
