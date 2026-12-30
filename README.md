# DBackup 简体中文版

用一个后台管理多个项目的数据库和目录备份，配置本地存储、NAS 或对象存储，按计划执行并验证恢复。这个版本基于 [Skyfay/DBackup](https://github.com/Skyfay/DBackup)，提供简体中文界面和适用于 Docker、Podman 的中文运维命令。

## 从源码安装

准备 Python 3.9+、系统时区数据，以及 Docker Compose 插件或 Podman 和可用的 Compose 提供程序。在 Linux 或 macOS 上用同一个普通用户操作。

```sh
git clone https://github.com/heyjianhang/DBackup.git
cd DBackup
./dbackup doctor
./dbackup setup
./dbackup status main --require-ready
```

向导默认创建 `main`。选择本机访问时，在服务器本机打开 [DBackup](http://127.0.0.1:13001)，选择全新设置或恢复配置。新装先创建管理员，再按[首次备份与恢复](docs/zh-CN/onboarding.md)完成一次验证。

未找到默认镜像时，向导会在确认后从源码构建汉化镜像。前端编译占用较多内存，共享主机建议使用预构建镜像。仓库根目录的 `docker-compose.yml` 使用上游镜像。安装中文版请使用 `./dbackup`。

## 部署到服务器

服务器也可以只接收 CLI 包和对应架构的汉化镜像。将 CLI 解压到空目录，例如 `/opt/dbackup`。导入镜像后在该目录运行 `./dbackup setup production`。有内网镜像仓库时可用 `--image` 指定完整版本。[安装手册](docs/zh-CN/installation.md)包含打包、校验、导入、SSH 转发和无人值守示例。

```sh
./dbackup status production
./dbackup logs production --since 10m --limit 50
./dbackup doctor production
```

`status` 检查这台主机上的服务。任务是否成功要看执行记录，副本是否可用要用独立目标做恢复演练。

| 需要完成的操作 | 手册 |
| --- | --- |
| 安装、离线交付、访问后台 | [安装](docs/zh-CN/installation.md) |
| 选择目录、命名卷、HTTPS 或同机反向代理 | [配置](docs/zh-CN/configuration.md) |
| 查询实例、预演变更、在脚本里验收 | [CLI](docs/zh-CN/cli.md) |
| 接入数据库和文件、配置备份目标并验证恢复 | [业务接入](docs/zh-CN/onboarding.md) |
| 保护平台配置、升级、迁移、回退 | [日常维护](docs/zh-CN/maintenance.md) |
| 处理引擎、端口、存储和任务故障 | [排障](docs/zh-CN/troubleshooting.md) |

## 参与维护

[架构与上游同步](ARCHITECTURE.md) · [维护约定](AGENTS.md) · [变更记录](CHANGELOG.md) · [上游文档](https://docs.dbackup.app/) · [上游安全报告流程](https://github.com/Skyfay/DBackup/security/policy)

保留上游 [GNU GPL v3.0 许可](LICENSE)。
