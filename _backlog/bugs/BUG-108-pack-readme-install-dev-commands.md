---
status: 修就绪
opened: 2026-11-17
severity: P2
fix: install-guidance
---

# BUG-108: the pack README's install section leads with dev-checkout commands

## 症状

[packages/bizsim-pack/README.md](../../packages/bizsim-pack/README.md) 的
`## Install (DSH-native, three commands)` 第一行是
`source tools/dev/env.sh`，之后每条都是 `pnpm dsh ...`。同一份 README 在 tarball
里；一个只装了 `dsh`、没有 checkout 的用户：
`source tools/dev/env.sh` → no such file；`pnpm dsh` 也不是用户的入口（用户是 `dsh`）。
“In this checkout...” 的限定在命令块**之后**，读者可能先照抄。

## 根因

包 README 同时承担用户安装文档和仓库开发文档；安装块写成 checkout 视角。
`_dist/安装手册.md` 才是用户安装入口，但 pack README 是 npm 无条件携带的。
owner：`packages/bizsim-pack/README.md` + `docs/guides/68-distribution.md`。
boundary：用户安装段必须用 `dsh --profile ...`；开发段要么移出 ship，要么明确标注
“from a checkout only”。证伪：用户按 README 的 Install 段能直接装起来，这个观察就不成立。

## 复现

```sh
sed -n '84,103p' packages/bizsim-pack/README.md
# source tools/dev/env.sh
# pnpm dsh --profile bizsim ...
tar -tzf _dist/dsh-bizsim-pack-0.5.6.tgz | grep -E 'tools/dev/env.sh|安装手册'
```

Observed：tarball 的 README 含 dev 命令，tarball 不含 `tools/dev/env.sh`；
`_dist/安装手册.md` 不在 tarball 内（它在 handoff 目录）。

## 本该红的检查

`install-literals` 检查 README 里的 tarball/version 字面量，不检查安装块是否用了
用户可用的 CLI；`docs-links` 只验证仓库里的 `tools/dev/env.sh`（存在），看不到
tarball 内的缺失。

## 修复编组

- 编组: cluster
- 共同契约: user-facing install guidance names the supported user install first; a development install is labelled development-only.
- 同组: BUG-115-setup-dev-link-advice
- 不并组: BUG-106/107 是发布物内容（文件该不该 ship）；BUG-109/110/111 是 runtime 手册；本卡与 115 是"安装指引写给谁"。

## 修好判据

- 永久回归: `tests/checks/release/install-literals.test.mjs` :: `the published install block uses the installed dsh, not the checkout wrapper`
  同时保持 README 的版本/tarball 字面量与 `package.json` 一致；`_dist/安装手册.md`
  仍是用户安装入口。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `packages/bizsim-pack/README.md` + `docs/guides/68-distribution.md`。
同类位置：`README.md` 的 “Prerequisites: pnpm available to DSH”——用户运行
`bsim` 不需要 pnpm；确认它是 host 安装前提后再保留或改掉。
