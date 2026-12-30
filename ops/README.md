# DBackup 安装与运维

供在 Linux 服务器或 macOS 本机维护汉化版 DBackup 的人员使用。CLI 管理本机容器、目录和镜像。管理员登录网页后创建数据库连接、S3 或 NAS 目标、备份任务和通知。

## 首次安装

准备 Python 3.9 及以上版本、系统时区数据，以及下列一组运行环境。Python 只使用标准库。

- Docker 与 Docker Compose 插件，先确认 `docker info`、`docker compose version` 可用。
- Podman 与 Compose 提供程序，先确认 `podman info` 和 `podman compose version` 可用。使用原生 `podman-compose` 时，CLI 直接调用 Podman，已验证 1.5.0 版。使用 Docker Compose 插件作为提供程序时，另需确认 `podman compose ls -q` 可用，Linux 普通用户可检查 `systemctl --user status podman.socket`。在 macOS 先启动自己的 Podman 虚拟机。

在源码或解压好的 CLI 目录运行以下命令。可以直接用 `./dbackup`，也可以通过符号链接安装。请保留安装目录，并将 `~/.local/bin` 加入 PATH。

```sh
make install-local
dbackup --json doctor
dbackup setup
```

向导先选引擎和镜像，再选时区和访问方式，最后确定目录。输入编号选择，回车接受默认值，确认前可按 Ctrl+C 退出。默认实例名为 `main`，只有一个实例时可省略名称。多个业务项目可以共用一个实例。

在源码目录安装时，默认复用本机引擎内的 `localhost/dbackup:<ops/VERSION 的内容>`。找不到这个镜像时，CLI 会在确认后用当前源码构建。首次构建需要较充裕的磁盘和内存。自备镜像用 `--image` 指定完整名称和版本，优先使用已有镜像，缺失时拉取。上游镜像不含本 Fork 的汉化。变更应用代码后请指定新标签，避免重用旧镜像。

### 预演与自动安装

以下示例不会写入配置、拉取镜像或启动容器。自动化执行时，将 `--dry-run` 换成 `--yes`。使用 `--json` 时不提问。首次启动后，在受控入口打开输出的网址，创建管理员或恢复已有配置。

```sh
dbackup --json setup main --engine docker --access local --port 13001 --dry-run

dbackup --json setup staging --engine podman --access proxy \
  --url https://backup.example.com --trusted-proxies 10.0.0.2 \
  --port 13002 --timezone Asia/Shanghai \
  --data-volume dbackup-staging-data --tmp-dir /mnt/data/dbackup/staging/tmp \
  --backup-dir /mnt/backup/staging --dry-run
```

| 访问方式 | 监听和入口 |
| --- | --- |
| `local` | 默认使用 `http://127.0.0.1:13001`，远程访问可用 SSH 转发 |
| `proxy` | 同机反代转到 `127.0.0.1:<端口>`，用 `--url` 填写浏览器使用的 HTTPS 地址。按容器实际看到的来源配置 `--trusted-proxies`，默认 `none` |
| `https` | 使用内置 HTTPS 和初始自签名证书。默认只监听本机，按需指定 `--bind` 和 `--url`。监听全部网卡时必须给出访问地址 |

CLI 不修改系统代理、证书信任、防火墙和安全组。

### 从 Git 部署到内网测试机

在测试机上用同一个普通用户克隆仓库并运行 CLI。下例使用有写入权限的空目录 `/opt/dbackup` 和独立数据卷，网页仅在测试机本机监听。直接运行 `./dbackup` 无需安装 Make。

```sh
git clone --branch main https://github.com/heyjianhang/DBackup.git /opt/dbackup
cd /opt/dbackup
./dbackup --json doctor
backup_dir="$HOME/.local/share/dbackup/instances/staging/backups"
./dbackup setup staging --engine podman --access local --port 18082 \
  --data-volume dbackup-staging-data --backup-dir "$backup_dir" --dry-run
./dbackup setup staging --engine podman --access local --port 18082 \
  --data-volume dbackup-staging-data --backup-dir "$backup_dir" --yes
./dbackup doctor staging
```

在客户端运行 `ssh -o ExitOnForwardFailure=yes -N -L 127.0.0.1:18082:127.0.0.1:18082 user@192.0.2.10`，将账号和地址替换为测试机的实际值。保持连接，打开 [DBackup](http://127.0.0.1:18082)，点“全新设置”创建首个管理员。若要保存本机副本，在后台创建指向 `/backups` 的本地目标并配置任务。

已有实例使用 `./dbackup up staging --dry-run` 预演启动，确认后换成 `--yes`。拉取源码本身不会更新已运行的容器。

### 数据保存位置

每个实例在 `~/.local/share/dbackup/instances/<名称>/` 下保存 `instance.json` 和权限为 0600 的 `.env`。通过 `DBACKUP_HOME` 可指定其他实例根目录。后续使用同一系统用户、目录和容器引擎。不要把实例目录放进源码构建上下文。

| 选项 | 容器内 | 用途 |
| --- | --- | --- |
| `--data-dir` 或 `--data-volume` | `/data` | 默认使用实例下的 `data/`，也可选择新的命名卷。保存平台 SQLite 和证书 |
| `--tmp-dir` | `/tmp` | 默认使用实例下的 `tmp/`。目录备份可按并发源目录总量的约两倍估算打包空间 |
| `--backup-dir` | `/backups` | 可选的本机备份挂载。在网页中创建本地备份目标时填写容器内路径。只使用 S3 时可以省略 |

选用独立空目录。镜像会调整应用数据的属主和临时目录的权限，备份目录为空且应用无法写入时会调整该目录属主。启用 SELinux 时使用专用目录的私有挂载标签。不同实例不要共用目录或卷。用 `--no-backup-dir` 取消本地挂载时保留磁盘文件。

妥善保管 `.env` 中的 `ENCRYPTION_KEY` 和 `BETTER_AUTH_SECRET`。丢失原密钥时应恢复匹配的文件。CLI 不重置原实例。平台自身的加密配置备份和恢复包在网页的“设置 → 配置备份”中管理。

## 日常运维

```sh
dbackup envs --limit 20 --offset 0
dbackup resolve https://backup.example.com
dbackup doctor staging
dbackup ps staging
dbackup logs staging --since 10m --limit 50
dbackup request staging /api/health
dbackup config staging --port 13003 --dry-run
dbackup up staging --dry-run
dbackup down staging --dry-run
dbackup upgrade staging --image registry.example.com/team/dbackup:5.2.0-zh.2 --dry-run
```

- `config` 保存变更，`up` 启动或应用配置。配置变更不搬迁文件。通过 `down` 移除容器后，应用目录、卷和密钥保留。若首次启动未就绪，用 `logs` 排查后运行 `up`。
- `doctor` 检查选定实例的引擎、配置、容器、目录权限、端口映射和应用数据库。没有实例时检查本机运行环境。健康查询在容器内执行，不使用 API Key。公网入口和业务备份结果需另行核对。
- 升级前在网页确认没有任务执行，安排维护时间，确认实例目录有空间保存应用数据。使用新标签或摘要。`upgrade` 准备新镜像，停止原容器，将完整 `/data` 归档到实例下的 `snapshots/<时间>/data.tar`，并保存匹配的配置和密钥，再启动新版。归档包含敏感信息，只覆盖平台数据，业务副本仍在原目标。升级失败先检查日志。若数据库已迁移，回退时须一并恢复原数据、配置和旧镜像。
- 此工具没有删除数据卷、操作业务备份任务或管理 S3 凭据的命令。

## 部署到另一台主机

服务器只需 CLI 包和兼容服务器架构的镜像。可从内部仓库拉取，也可用 `docker save` 或 `podman save` 导出镜像并在目标机加载。应用镜像与 CLI 包分开发送。以下示例使用 Docker 构建。

```sh
make image ENGINE=docker
make package
docker save -o build/dbackup-image.tar "localhost/dbackup:$(cat ops/VERSION)"
```

目标机可以用 Git 获取源码或解压 CLI 包。用 `docker load -i dbackup-image.tar` 或 `podman load -i dbackup-image.tar` 导入镜像，再运行 `./dbackup setup` 选择对应引擎。若构建机是 ARM64、目标机是 x86-64，在构建机上用以下命令代替 `make image`，再按上面的步骤导出。

```sh
docker buildx build --platform linux/amd64 --load -t "localhost/dbackup:$(cat ops/VERSION)" .
```

## 自动化和测试

在源码目录运行 `make test-cli` 执行离线测试。已导入应用镜像时，可在目标主机运行以下集成测试。脚本使用隔离目录、随机实例名和本地端口，实际启动服务，检查数据目录、端口、健康状态、配置修改和重启，再清理临时实例。Docker 测试宿主机目录，Podman 测试命名卷。

```sh
python3 -B ops/tests/smoke.py --engine docker --image "localhost/dbackup:$(cat ops/VERSION)"
python3 -B ops/tests/smoke.py --engine podman --image "localhost/dbackup:$(cat ops/VERSION)"
```

加 `--json` 时标准输出只包含单个 JSON 对象，成功退出码为 0，参数错误为 2，其余失败为 1。引擎原始错误可能含凭据，因此只返回诊断摘要。日志做常见凭据脱敏，分享前仍需复核。

| 命令族 | JSON 中的主要字段 |
| --- | --- |
| `envs` | `items`、`total`、`next_offset`，默认每页 20 条，最多 500 条 |
| `resolve`、`ps` | `instance`，状态查询附带 `container` |
| `doctor` | 未安装时列出 `engines`，安装后包含 `checks`、`ready` 和健康结果 |
| `request` | 只允许 `/api/health`，在 `health` 返回健康字段 |
| `logs` | `lines`，默认最近十分钟 100 行，最多 500 行 |
| 变更命令 | `instance`、`dry_run`、`plan`，修改配置时还返回 `changes` |

```json
{"ok":true,"action":"envs","version":"5.2.0-zh-1baa4bfb","items":[],"total":0,"next_offset":null}
```

```json
{"ok":false,"action":"resolve","error":{"code":"NOT_INSTALLED","message":"尚未安装，请先运行 dbackup setup。"}}
```
