BINDIR ?= $(HOME)/.local/bin
ENGINE ?= docker
IMAGE ?= localhost/dbackup:$(shell cat ops/VERSION)

.PHONY: help install-local image test-cli package
help:
	@printf '%s\n' 'make install-local    安装 dbackup 命令' 'make image            构建当前汉化镜像，可设 ENGINE=podman' 'make test-cli         运行 CLI 测试' 'make package          打包服务器 CLI'

install-local:
	@set -e; target="$(BINDIR)/dbackup"; mkdir -p "$(BINDIR)"; \
	if [ -e "$$target" ] || [ -L "$$target" ]; then \
	  [ "$$target" -ef "$(CURDIR)/dbackup" ] || { echo "已有其他同名命令，已保留 $$target" >&2; exit 1; }; \
	else ln -s "$(CURDIR)/dbackup" "$$target"; fi; echo "已安装 $$target"

image:
	$(ENGINE) build -t "$(IMAGE)" .

test-cli:
	python3 -B -m unittest discover -s ops/tests -v

package:
	mkdir -p build
	COPYFILE_DISABLE=1 tar -czf "build/dbackup-cli-$$(cat ops/VERSION).tar.gz" dbackup Makefile deploy/*.yaml ops/*.py ops/VERSION ops/README.md LICENSE
