# 安装 DBackup

适用于 Linux 服务器和 macOS 本机。下文使用实例名 `production`，目录示例为 `/opt/dbackup`。使用有权操作该目录和容器引擎的普通用户。

## 1. 检查环境

需要 Python 3.9 或更高版本和系统时区数据。CLI 只依赖 Python 标准库。按选用的引擎检查一组命令。

| 引擎 | 应当成功的命令 |
| --- | --- |
| Docker | `docker info` 和 `docker compose version` |
| Podman | `podman info` 和 `podman compose version`。原生 `podman-compose` 可用 1.5.0。若使用 Docker Compose 提供程序，还需 `podman compose ls -q` 可用 |

macOS 上先启动对应的容器虚拟机。若想从任意目录使用 `dbackup`，可在固定目录执行 `make install-local`，并将 `~/.local/bin` 加入 `PATH`。保留原目录供链接使用。

## 2. 选择安装来源

### 从 Git 安装

确保安装目录为空且当前用户可写。运行 `./dbackup --version --json` 可查看版本和默认镜像名。如果引擎里没有这个镜像，安装向导会在确认后构建。源码构建需要联网下载依赖并编译应用。小内存主机建议使用下面的 CLI 包和预构建镜像。

```sh
git clone --branch main https://github.com/heyjianhang/DBackup.git /opt/dbackup
cd /opt/dbackup
./dbackup doctor
./dbackup setup production
```

向导中选择引擎和镜像、时区、访问方式及[存储位置](configuration.md)。确认摘要后等待启动。已完成向导可直接前往第 3 步。

### 从 CLI 包安装

构建机使用完整源码，按服务器架构构建镜像。版本来自 `ops/VERSION`。以下两种交付方式任选一种。

| 场景 | 构建机操作 | 交给服务器的文件 |
| --- | --- | --- |
| 内网仓库已有对应汉化镜像 | `make package` | CLI 压缩包和 `SHA256SUMS` |
| 离线交付 | 先 `make image ENGINE=docker`，再 `make bundle ENGINE=docker` | CLI 压缩包、镜像 tar 和 `SHA256SUMS` |

可以把两处 `ENGINE=docker` 一起换成 `ENGINE=podman`。`make bundle` 导出本机对应版本的默认镜像。若构建机为 ARM64、目标机为 x86-64，可用以下命令替代 Docker 的 `make image`。

```sh
docker buildx build --platform linux/amd64 --load -t "localhost/dbackup:$(cat ops/VERSION)" .
```

从 `build/` 取本次校验清单列出的文件和清单本身，放在服务器独立的交付目录中。每次打包都会更新清单。以下命令在该交付目录执行，校验通过后解压至空的安装目录。替换示例版本号。CLI 压缩包不含应用源码和镜像。

```sh
version=5.2.0-zh.1
sha256sum -c SHA256SUMS && tar -xzf "dbackup-cli-$version.tar.gz" -C /opt/dbackup
```

**离线安装**　使用运行服务的同一引擎导入镜像，例如 `podman load -i "dbackup-image-$version.tar"` 或 `docker load -i "dbackup-image-$version.tar"`。进入 `/opt/dbackup`，运行 `./dbackup setup production`，选择对应引擎和默认镜像。

**内网仓库安装**　进入 `/opt/dbackup`，将下面的镜像地址换成本单位已发布的汉化镜像。预演成功后核对引擎、监听和目录，再执行第二条命令。

```sh
cd /opt/dbackup
image="registry.example.com/team/dbackup:$(cat ops/VERSION)"
./dbackup setup production --engine podman --image "$image" --access local --dry-run --json
./dbackup setup production --engine podman --image "$image" --access local --yes --json
```

## 3. 验收并登录

```sh
./dbackup status production --require-ready
```

退出码为 0 表示实例已就绪。使用本机默认端口时，在客户端运行以下命令，替换 SSH 账号和地址，保持窗口打开。

```sh
ssh -o ExitOnForwardFailure=yes -N -L 127.0.0.1:18082:127.0.0.1:13001 user@192.0.2.10
```

浏览器打开 [本机转发入口](http://127.0.0.1:18082)。新实例选择全新设置并创建首个管理员。迁移实例按[恢复流程](maintenance.md)操作。确认登录后[接入第一个项目](onboarding.md)。
