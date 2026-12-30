# 排障

先在实例所在主机使用原部署账号定位实例。日志可能包含业务内容，分享前先核对并脱敏。

```sh
./dbackup envs
./dbackup status production
./dbackup doctor production
./dbackup logs production --since 10m --limit 50
```

| 现象或错误码 | 检查与处理 |
| --- | --- |
| `NOT_INSTALLED`、`INSTANCE_REQUIRED` | 检查当前用户、`DBACKUP_HOME` 和实例名。不要为找回旧数据重复安装 |
| `ENGINE_UNAVAILABLE` | 核对该实例使用的引擎。检查 `docker info` 或 `podman info`，macOS 检查容器虚拟机 |
| `COMPOSE_UNAVAILABLE` | 检查 Compose 提供程序。原生 `podman-compose` 无需 `compose ls`。Linux 上使用 Docker Compose 连接普通用户 Podman 时检查 `systemctl --user status podman.socket` |
| `NO_IMAGE`、`IMAGE_FAILED` | 核对镜像架构、标签和登录状态。解压包没有 Dockerfile，先导入对应汉化镜像或指定内网 `--image` |
| `BUILD_FAILED` | 在完整源码目录运行 `make image ENGINE=podman` 或 `make image ENGINE=docker` 查看构建日志。检查依赖下载、磁盘和可用内存，资源不足时用[离线交付](installation.md) |
| `FOREIGN_PROJECT` | 同名容器属于另一目录。查原安装位置和项目名，避免直接删除容器或卷 |
| `CONFIG_PENDING`、`PORT_MISMATCH` | 保存的配置尚未生效或转发端口有变化。预演 `./dbackup up production --dry-run`，确认后再应用 |
| `PORT_UNAVAILABLE` | 核对宿主机监听地址和端口占用。换端口后同步调整反代或 SSH 转发 |
| `MISSING_DATA`、`MISSING_KEYS` | 找回原卷、磁盘挂载、实例目录及匹配的密钥。不要创建空目录或覆盖原文件 |
| `MOUNT_PERMISSIONS` | 核对宿主机目录、挂载、应用用户权限和 SELinux 标签。不要对共享目录递归改属主或放开全部权限 |
| `HEALTH_FAILED`、`NOT_READY` | 用 `ps` 和日志检查应用启动、数据库迁移和端口。`request production /api/health` 只检查容器内服务 |
| 服务已就绪，浏览器无法打开 | 分别检查宿主机本地端口、SSH 转发或反代入口、域名和证书 |
| 服务已就绪，副本不存在 | 在后台核对任务范围、调度时区、每个目标的结果和空间，按[接入手册](onboarding.md)重新验证 |
| 升级中断 | 按[回退流程](maintenance.md)检查快照和数据库迁移状态 |
