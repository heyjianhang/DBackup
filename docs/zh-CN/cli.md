# CLI 命令参考

在安装目录运行 `./dbackup <命令> --help`。`setup` 默认创建 `main`。其他命令只有在本机恰好有一个实例时才可省略实例名。脚本中请明确指定实例。

## 只读命令

| 命令 | 用途 |
| --- | --- |
| `./dbackup --version --json` | 查看 CLI 版本和配套的默认镜像名，当前实例实际使用的镜像以 `ps` 为准 |
| `./dbackup envs --limit 20 --offset 0` | 列出实例，JSON 中用 `next_offset` 翻页 |
| `./dbackup resolve production` | 按实例名、Compose 项目名或访问地址定位实例 |
| `./dbackup status production` | 查看容器、配置是否生效、端口映射、挂载权限和应用数据库健康 |
| `./dbackup doctor production` | 进一步检查实例密钥、磁盘、引擎和 Compose 解析。无实例时 `doctor` 检查安装环境 |
| `./dbackup ps production` | 仅查看容器状态、镜像和端口 |
| `./dbackup logs production --since 10m --limit 50` | 读取日志，时间单位为 `s`、`m`、`h`，最多 500 行 |
| `./dbackup request production /api/health` | 在容器内查询唯一允许的接口，返回健康字段 |

`status` 不读密钥，不访问外部域名，也不执行备份。旧版容器没有配置标记时会跳过配置比对，下一次用新版 CLI 创建容器时自动写入标记。用 `doctor` 查密钥问题。外部入口和任务结果需要另行验证。

## 自动化验收

```sh
./dbackup status production --require-ready --json
```

`--json` 可放在命令前或后，关闭交互。按退出码判断结果，再解析标准输出的单个 JSON 对象。

| 结果 | 退出码 | 含义 |
| --- | --- | --- |
| 查询成功 | 0 | 常规 `status` 的 `ok=true` 表示成功取得状态。停机时 `ready=false` |
| 严格验收通过 | 0 | `status --require-ready` 返回 `ready=true` |
| 执行失败 | 1 | 查看 `error.code`、`error.message`。未就绪时严格验收返回 `NOT_READY`，参看 `checks` |
| 参数用法错误 | 2 | 查看该命令的 `--help` |

没有实例时 `status` 返回 `NOT_INSTALLED`。此时 `doctor` 返回的 `ready` 只表示有可用引擎。多实例未指定目标时返回 `INSTANCE_REQUIRED`。日志做了常见凭据脱敏，分享前仍需检查。

## 变更命令

| 命令 | 效果 |
| --- | --- |
| `setup` | 初始化实例，准备镜像，生成密钥并等待服务就绪 |
| `config` | 保存设置，输出 `changes`。不重启容器或迁移数据 |
| `up` | 启动实例或应用保存的配置 |
| `down` | 停止并移除容器，保留目录、卷和密钥 |
| `upgrade --image <新镜像>` | 停服、保存平台快照，再启动新版。见[升级说明](maintenance.md) |

单独执行可进入向导或交互确认。脚本先用 `--dry-run --json` 检查 `plan`、`instance` 和可选的 `image_action`。核对后将 `--dry-run` 换成 `--yes`，其他参数保持不变。预演会检查引擎和目录，不写实例配置、不拉取镜像、不启动服务。

```sh
./dbackup config production --port 13002 --dry-run --json
./dbackup config production --port 13002 --yes --json
./dbackup up production --dry-run --json
./dbackup up production --yes --json
./dbackup status production --require-ready --json
```
