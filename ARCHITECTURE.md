# 架构与上游同步

供维护汉化版和部署工具的开发者使用。应用来自 [Skyfay/DBackup](https://github.com/Skyfay/DBackup)，上游版本以 `package.json` 为准。

## 一次部署经过哪些组件

1. 根目录 `dbackup` 调用 `ops/cli.py`。`ops/wizard.py` 让交互向导和命令参数生成相同的实例配置，`ops/instance.py` 校验并保存。配置和密钥位于源码目录之外。
2. `ops/commands.py` 负责预演、确认、启动与升级快照。`ops/engine.py` 用同一个容器引擎执行 Compose。`deploy/compose.yaml` 是基础模板，选择本地目标时叠加 `deploy/backups.yaml`。
3. 每个实例使用 `dbackup-<实例名>` 作为项目名和容器名。`io.dbackup.instance` 标识管理目录，`io.dbackup.config` 记录非敏感设置的摘要，供 `status` 检查保存后尚未生效的改动。旧容器缺少摘要时，其他检查仍然有效。
4. `ops/status.py` 在容器内验证目录可写、应用和平台数据库健康。`doctor` 另查宿主机条件。浏览器访问、备份任务和恢复由管理员分别验收。
5. 应用在容器内自行管理数据库、队列、调度和凭据。`/data` 保存平台数据，`/tmp` 存放临时文件，`/backups` 可选。业务归档保存在任务指定的目标中。

## 维护上游和汉化

- 在完整源码中保留 `src/`、`server/`、`prisma/` 和 `docs/user-guide/` 的上游结构。上游 Compose 示例与汉化版部署模板独立维护。保留 [GPL v3.0](LICENSE) 和原作者信息。
- 同步前确认工作区干净，核对 `git remote -v` 中的上游地址，在独立分支合入选定的上游标签。先检查数据库迁移、启动脚本、健康返回字段、目录和环境变量变更，再处理界面改动。
- 英文消息位于 `src/i18n/messages/en/`，中文位于 `src/i18n/messages/zh-CN/`。同步新增键和插值字段，保留适配器 ID 与数据库存储值。按上游方式装好依赖后运行 `pnpm exec vitest run tests/unit/components/i18n.test.tsx`。
- 保留 Fork 对上游发布、机器人和 GitLab 镜像同步的仓库限制。检查本仓库的 `.github/workflows/cli.yml` 仍只验证代码和本地镜像，不发布或部署。

## 生成可交付版本

`ops/VERSION` 使用 `上游版本-zh.修订号`，例如 `5.2.0-zh.1`。CLI、默认镜像标签和交付文件使用同一版本。应用或交付内容有变更时，发布前递增修订号并更新[变更记录](CHANGELOG.md)。不要覆盖已交付的标签。升级已有实例使用明确的目标镜像。

1. 按[维护约定](AGENTS.md)进行离线检查与隔离演练。
2. 需要内网仓库时，由维护者将构建好的镜像按固定版本推送至已授权仓库，服务器端通过 `--image` 引用。离线交付用 `make bundle`，按[安装手册](docs/zh-CN/installation.md)校验。
3. 首次交付或升级后，先验证就绪状态，再核对后台登录、任务和恢复。CI 不持有生产凭据，生产升级由运维人员在维护窗口执行。
