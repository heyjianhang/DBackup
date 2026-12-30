# 配置访问和存储

## 访问方式

| `--access` | 配置 | 浏览器入口 |
| --- | --- | --- |
| `local` | 默认监听 `127.0.0.1:13001`，远程使用 [SSH 转发](installation.md) | 本机 HTTP |
| `proxy` | 同机反代转到 `127.0.0.1:<端口>`，设置 `--url` | 反代提供的 HTTPS 地址 |
| `https` | 内置 HTTPS，初始使用自签名证书。默认仅本机，按需指定 `--bind` | 指定的 HTTPS 地址 |

CLI 不改宿主机 Nginx、防火墙或证书信任。使用同机反代时，先配置外部域名和证书，将请求转发到本机端口，保留原主机名和协议。按应用看到的代理来源设置 `--trusted-proxies`，默认 `none`。以下 IP 与域名是示例。

```sh
./dbackup config production --access proxy --url https://backup.example.com \
  --port 13001 --trusted-proxies 10.0.0.2 --dry-run --json
```

内置 HTTPS 示例。监听全部网卡时必须提供 `--url`。入口 URL 只允许 HTTPS 源地址，不含子路径、用户名和参数。

```sh
./dbackup config production --access https --bind 192.0.2.10 \
  --port 13443 --url https://192.0.2.10:13443 --dry-run --json
```

## 保存和应用

预演正确后，将选定命令中的 `--dry-run` 换为 `--yes` 保存。运行 `./dbackup up production --dry-run` 核对，确认后用 `./dbackup up production --yes` 应用。应用时可能重建容器。用 `./dbackup status production --require-ready` 验收，再从客户端验证入口。

## 数据位置

每个实例默认位于 `~/.local/share/dbackup/instances/<名称>/`。`DBACKUP_HOME` 可改为独立的实例根目录，后续操作需保持一致。将实例目录、数据、临时区和业务副本放在源码构建目录之外。

| 选项 | 容器路径 | 内容 |
| --- | --- | --- |
| `--data-dir` 或 `--data-volume` | `/data` | 平台数据库和证书。默认实例下的 `data/`，安装时也可选择新命名卷 |
| `--tmp-dir` | `/tmp` | 打包和恢复临时文件。备份目录时，可按并发源目录总大小的两倍预留，再按实测调整 |
| `--backup-dir` | `/backups` | 可选的本地备份目标挂载。只用远端对象存储时可省略 |

用于首次安装的存储示例，目录需由当前用户可写。

```sh
./dbackup setup production --engine podman --access local \
  --data-volume dbackup-production-data --tmp-dir /mnt/data/dbackup/tmp \
  --backup-dir /mnt/backup/dbackup --timezone Asia/Shanghai --dry-run --json
```

使用独立目录或卷。镜像启动时可能调整目录属主或权限。启用 SELinux 时使用专用目录的私有挂载标签。`config` 不搬迁历史文件。`--no-backup-dir` 取消挂载并保留宿主机文件，使用前先检查关联任务。

`instance.json` 记录实例参数，`.env` 保存加密和认证密钥。缺少密钥时要恢复原文件，详见[维护](maintenance.md)。
