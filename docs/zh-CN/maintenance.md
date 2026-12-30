# 维护、迁移与回退

## 日常检查

```sh
./dbackup status production --require-ready
./dbackup doctor production
```

检查各目标最近一次成功备份的时间、可用空间、失败通知和恢复记录。定期从实际目标取一份副本做[隔离恢复](onboarding.md)。

## 分开保护三类数据

| 内容 | 保存方式 |
| --- | --- |
| 运行配置与密钥 | 单独保护实例下的 `instance.json` 和 `.env`，保留原始 `ENCRYPTION_KEY`、`BETTER_AUTH_SECRET`，权限保持 `0600` |
| 平台数据 | 在“设置 → 配置备份”配置加密备份。单独保管对应恢复包。升级前的 `/data` 快照还包含本机证书 |
| 业务副本 | 存在各业务任务的目标中。单独验证归档、保留规则、访问权限和解密材料 |

把配置备份、恢复包和业务副本留在不同故障范围内。丢失原有密钥后，重新生成密钥无法解密旧数据。

## 升级

1. 保留旧 CLI 和旧镜像。准备新 CLI 和新版本镜像，沿用原部署用户、引擎和实例根目录。更新 Git 工作区不会替换运行中的容器。
2. 选定维护窗口，在后台确认没有正在运行或即将触发的备份与恢复任务。确认实例目录所在磁盘有足够空间保存完整 `/data`。
3. 使用**不同**的镜像标签或摘要。示例地址需要替换。先预演，确认后再执行。

```sh
image=registry.example.com/team/dbackup:5.2.0-zh.2
./dbackup upgrade production --image "$image" --dry-run --json
./dbackup upgrade production --image "$image" --yes --json
./dbackup status production --require-ready
```

CLI 先准备镜像，再停容器，把 `/data` 归档为实例目录下的 `snapshots/<时间>/data.tar`，同时保存 `instance.json` 和 `.env`，然后用新版本启动。记录快照位置。登录后台检查连接、任务及最近的副本。

## 故障回退

- 准备新镜像失败时，先用 `status` 确认旧服务。快照失败时旧容器可能已停止，核对旧配置和磁盘后预演 `up`，确认再启动旧版。
- 新版已启动或执行过数据库迁移时，保留现场并停止写入。将匹配的旧镜像、配置、密钥与快照恢复到独立环境验证。解包前查看归档层级，核对 `/data/db/dbackup.db` 和目录属主。验证成功后再切换入口。CLI 不自动回滚数据库。

## 换机

在新机按[安装手册](installation.md)准备同版本服务。首次访问选择恢复配置，提供平台配置备份及对应恢复材料。恢复会替换平台数据库。先隔离新机的任务执行和通知，确认挂载、连接、凭据与各目标中的历史归档。旧机任务停止后再让新机接管计划，避免两边重复执行。
