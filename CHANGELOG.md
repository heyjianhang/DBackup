# 汉化版变更记录

记录本仓库的汉化和部署工具改动。应用本身的版本变化见[上游发行记录](https://github.com/Skyfay/DBackup/releases)。

## 5.2.0-zh.1 · 待发布

- 增加只读 `status` 和 `--require-ready`。新版容器可识别已保存、尚未应用的配置。旧实例可继续使用原配置和镜像。
- CLI 和默认镜像共用版本号。`make package` 生成按清单打包的 CLI 和校验清单，`make bundle` 同时导出同版本镜像。保留平铺解压方式。
- 新增[中文安装与运维手册](README.md)、源码与解压包测试、Docker 和 Podman 隔离安装及 SQLite 恢复演练。正式发布和服务器部署由维护者触发。

## 5.2.0-zh-1baa4bfb

- 基于 DBackup 5.2.0 增加简体中文界面、交互安装和实例管理。
- 支持 Docker Compose、原生 podman-compose 及通过 Podman API 使用 Docker Compose。
