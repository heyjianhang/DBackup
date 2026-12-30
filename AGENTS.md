# DBackup 维护约定

面向修改仓库的开发者和代码助手。先读 [README](README.md)，跨层修改先看[架构与上游同步](ARCHITECTURE.md)。中文手册按运维人员要完成的任务组织，同一操作只在一个地方维护完整步骤。

| 任务 | 实现 | 手册 |
| --- | --- | --- |
| 安装与参数 | `ops/cli.py`、`ops/wizard.py` | [安装](docs/zh-CN/installation.md) |
| 实例和网络 | `ops/instance.py`、`deploy/` | [配置](docs/zh-CN/configuration.md) |
| 启停、预演、升级 | `ops/commands.py`、`ops/engine.py` | [维护](docs/zh-CN/maintenance.md) |
| 只读检查与退出码 | `ops/status.py`、`ops/cli.py` | [命令参考](docs/zh-CN/cli.md) |
| 备份和恢复 | `ops/tests/restore.py`、上游 `e2e/` | [业务接入](docs/zh-CN/onboarding.md) |
| 交付与 CI | `tools/package.py`、`ops/VERSION`、`.github/workflows/cli.yml` | [排障](docs/zh-CN/troubleshooting.md) |

## 操作边界

- 维护代码时使用隔离的 `DBACKUP_HOME` 和测试数据。实际运维先用 `envs` 和 `resolve` 确认目标，变更前用相同参数加 `--dry-run`。保留部署账号、引擎和原密钥。
- 只读命令不创建任务、不连接业务库。业务连接、凭据、策略和通知在后台管理。不要提交实例文件、密钥、日志、归档或构建产物。文档使用 `example.com` 和示例 IP。
- CLI 继续使用 Python 3.9+ 标准库。修改命令时同步检查帮助、交互、JSON、退出码和预演路径。交付文件变化时更新打包清单和测试。

## 交付前检查

在源码中执行 `make test-cli`、`make package`，用 `SHA256SUMS` 校验，在空目录解压后再执行 `make test-cli`。核对 `git status --short --untracked-files=all` 和 `git diff --check`。

完整前端编译放在专用构建环境或 CI。容器使用随机实例名只能隔离数据与端口，共用引擎的内存仍可能受到影响。

以下命令仅用于有独立空间的测试环境，先为所选引擎构建或导入对应镜像。脚本分配随机实例名、独立目录和回环端口，真实启动容器，结束后清理本次实例和测试卷，保留镜像。Docker 验证目录挂载，Podman 验证命名卷。

```sh
image="localhost/dbackup:$(cat ops/VERSION)"
python3 -B ops/tests/smoke.py --engine docker --image "$image" --restore
python3 -B ops/tests/smoke.py --engine podman --image "$image" --restore
```

`--restore` 会在临时应用中初始化测试管理员，用合成 SQLite 数据执行备份和异名恢复，再比对数据库内容。省略时只验证部署生命周期。测试不使用现有业务实例。
