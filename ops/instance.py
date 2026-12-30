"""Instance configuration and private state. No container operations here."""

import base64
import ipaddress
import json
import os
import re
import secrets
import tempfile
from dataclasses import asdict, dataclass
from pathlib import Path
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

ROOT = Path(__file__).resolve().parents[1]
VERSION = (ROOT / "ops/VERSION").read_text().strip()
LOCAL_IMAGE = "localhost/dbackup:" + VERSION
ENGINES = ("docker", "podman")
ACCESS = ("local", "proxy", "https")


class Error(Exception):
    def __init__(self, code, message):
        self.code = code
        super().__init__(message)


def home():
    return Path(os.environ.get("DBACKUP_HOME", "~/.local/share/dbackup/instances")).expanduser().resolve()


def check_name(name):
    if not re.fullmatch("[a-z][a-z0-9-]{0,47}", name or ""):
        raise Error("INVALID_NAME", "实例名须以小写字母开头，只含小写字母、数字和短横线，最长 48 位。")
    return name


def names():
    return sorted(p.parent.name for p in home().glob("*/instance.json") if p.is_file())


def resolve(target=None):
    available = names()
    if not available:
        raise Error("NOT_INSTALLED", "尚未安装，请先运行 dbackup setup。")
    if target in available:
        return target
    if not target and len(available) == 1:
        return available[0]
    found = []
    if target:
        for name in available:
            if target == "dbackup-" + name or ("://" in target and load(name).address == target.rstrip("/")):
                found.append(name)
    if len(found) == 1:
        return found[0]
    raise Error("INSTANCE_REQUIRED", "请指定唯一的实例名，可选 " + "、".join(available))


def write_private(path, value):
    # Replacing a complete file also keeps a failed write from truncating the previous config.
    with tempfile.NamedTemporaryFile(dir=path.parent, mode="w", encoding="utf-8", delete=False) as tmp:
        try:
            tmp.write(value)
            tmp.close()
            os.replace(tmp.name, path)
        finally:
            Path(tmp.name).unlink(missing_ok=True)


def new_keys():
    return {
        "ENCRYPTION_KEY": secrets.token_hex(32),
        "BETTER_AUTH_SECRET": base64.b64encode(secrets.token_bytes(32)).decode(),
    }


def read_keys(folder):
    try:
        pairs = (line.split("=", 1) for line in (folder / ".env").read_text().splitlines() if line)
        keys = dict(pairs)
        if (
            set(keys) == {"ENCRYPTION_KEY", "BETTER_AUTH_SECRET"}
            and re.fullmatch("[a-fA-F0-9]{64}", keys["ENCRYPTION_KEY"])
            and re.fullmatch("[A-Za-z0-9+/=_-]{16,}", keys["BETTER_AUTH_SECRET"])
        ):
            return keys
    except (ValueError, OSError):
        pass
    raise Error("MISSING_KEYS", "原有 .env 缺失或密钥无效，请恢复匹配的文件。不会重新生成密钥。")


def path_of(value):
    if not value or any(c in value for c in "\n\r:$\x00"):
        raise Error("INVALID_PATH", "目录不能为空或包含换行、冒号、美元符号。")
    return str(Path(value).expanduser().resolve())


def check_url(url):
    try:
        parsed = urlsplit(url)
        host = parsed.hostname
        if (
            parsed.scheme == "https"
            and host
            and re.fullmatch(r"[A-Za-z0-9.:-]+", host)
            and parsed.username is None
            and parsed.port != 0
            and parsed.path in ("", "/")
            and not parsed.query
            and not parsed.fragment
            and not any(c.isspace() for c in url)
        ):
            return
    except ValueError:
        pass
    raise Error("INVALID_URL", "访问地址应为 https://域名 或 https://IP:端口，不含用户名、路径和查询参数。")


@dataclass
class Instance:
    name: str
    engine: str
    image: str = LOCAL_IMAGE
    port: int = 13001
    access: str = "local"
    bind: str = "127.0.0.1"
    url: str = ""
    timezone: str = "Asia/Shanghai"
    trusted_proxies: str = "none"
    data_dir: str = ""
    data_volume: str = ""
    tmp_dir: str = ""
    backup_dir: str = ""

    @property
    def folder(self):
        return home() / check_name(self.name)

    @property
    def project(self):
        return "dbackup-" + self.name

    @property
    def address(self):
        if self.url:
            return self.url.rstrip("/")
        return ("https" if self.access == "https" else "http") + f"://{self.bind}:{self.port}"

    def public(self):
        return dict(asdict(self), project=self.project, address=self.address, directory=str(self.folder))

    def paths(self):
        return [Path(p) for p in (self.data_dir, self.tmp_dir, self.backup_dir) if p]

    def validate(self):
        check_name(self.name)
        if self.engine not in ENGINES or self.access not in ACCESS:
            raise Error("INVALID_CONFIG", "请指定 docker 或 podman 以及有效的访问方式。")
        if not 1 <= self.port <= 65535:
            raise Error("INVALID_PORT", "端口范围为 1 到 65535。")
        if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_./:-]*(?:@sha256:[a-f0-9]{64})?", self.image):
            raise Error("INVALID_IMAGE", "请使用有效的镜像名和版本。")
        try:
            ZoneInfo(self.timezone)
            ipaddress.IPv4Address(self.bind)
        except (ZoneInfoNotFoundError, ValueError):
            raise Error("INVALID_CONFIG", "请检查时区和监听 IPv4 地址。") from None
        if self.access != "https" and self.bind != "127.0.0.1":
            raise Error("INVALID_BIND", "HTTP 上游仅监听 127.0.0.1，直接对外请使用内置 HTTPS。")
        if self.access == "local" and self.url:
            raise Error("INVALID_URL", "本机访问由端口生成地址，无需设置 --url。")
        if self.access == "proxy" or self.url or self.bind == "0.0.0.0":
            check_url(self.url)
        if self.access != "proxy" and self.trusted_proxies != "none":
            raise Error("INVALID_PROXY", "仅反向代理模式可设置信任的代理。")
        for part in self.trusted_proxies.split(","):
            if part not in ("private", "cloudflare", "loopback") and self.trusted_proxies != "none":
                try:
                    ipaddress.ip_network(part, strict=False)
                except ValueError:
                    raise Error("INVALID_PROXY", "请检查代理地址或网段。") from None
        if bool(self.data_dir) == bool(self.data_volume) or not self.tmp_dir:
            raise Error("INVALID_STORAGE", "请选择一个数据目录或命名卷，并设置临时目录。")
        if self.data_volume and not re.fullmatch("[A-Za-z0-9][A-Za-z0-9_.-]*", self.data_volume):
            raise Error("INVALID_VOLUME", "命名卷名称无效。")
        paths = self.paths()
        for p in paths:
            if path_of(str(p)) != str(p) or p == home() or p in home().parents or p == self.folder:
                raise Error("INVALID_PATH", "请选择实例专用的绝对路径。")
            if p.exists() and not p.is_dir():
                raise Error("INVALID_PATH", f"{p} 不是目录。")
            if any(p in other.parents for other in paths) or paths.count(p) > 1:
                raise Error("PATH_OVERLAP", "应用、临时和备份目录必须独立，不能相同或互相包含。")
        return self

    def save(self, fresh=False):
        if fresh:
            self.folder.mkdir(mode=0o700, parents=True, exist_ok=False)
            write_private(self.folder / ".env", "".join(f"{k}={v}\n" for k, v in new_keys().items()))
        write_private(
            self.folder / "instance.json", json.dumps(asdict(self), indent=2, ensure_ascii=False) + "\n"
        )


def load(name):
    try:
        fields = json.loads((home() / check_name(name) / "instance.json").read_text())
        cfg = Instance(**fields)
        if cfg.name == name and all(type(v) is (int if k == "port" else str) for k, v in fields.items()):
            return cfg.validate()
    except (OSError, ValueError, TypeError):
        pass
    raise Error("INVALID_CONFIG", f"无法读取实例 {name} 的 instance.json，请检查配置。")
