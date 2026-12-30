BINDIR ?= $(HOME)/.local/bin
ENGINE ?= docker
IMAGE ?= localhost/dbackup:$(shell cat ops/VERSION)

.PHONY: help install-local image test test-cli package bundle
help:
	@printf '%s\n' 'make install-local    安装 dbackup 命令' 'make image            从源码构建汉化镜像，可设 ENGINE=podman' 'make test-cli         运行 CLI 离线测试' 'make package          打包服务器 CLI 并生成 SHA256SUMS' 'make bundle           打包 CLI 并导出本机同版本默认镜像'

install-local:
	@set -e; target="$(BINDIR)/dbackup"; mkdir -p "$(BINDIR)"; \
	if [ -e "$$target" ] || [ -L "$$target" ]; then \
	  [ "$$target" -ef "$(CURDIR)/dbackup" ] || { echo "已有其他同名命令，已保留 $$target" >&2; exit 1; }; \
	else ln -s "$(CURDIR)/dbackup" "$$target"; fi; echo "已安装 $$target"

image:
	@test -f Dockerfile || { echo '构建镜像需要完整源码。服务器可用 load 导入镜像或在 setup 时指定 --image。'; exit 1; }
	$(ENGINE) build -t "$(IMAGE)" .

test: test-cli

test-cli:
	python3 -B -m unittest discover -s ops/tests -v

package:
	python3 -B tools/package.py

bundle:
	python3 -B tools/package.py --bundle "$(ENGINE)"
