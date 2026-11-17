---
status: 修就绪
opened: 2026-11-17
severity: P2
fix: run-cli-identity
---

# BUG-112: the run-local bsim resolver embeds a repository checkout fallback

## 症状

`initRun` 为每个 case 生成的 `bin/bsim` 里写着
`pack=$(CDPATH= cd "$here/../../.." && pwd)/packages/bizsim-pack`
（[init.mjs](../../packages/bizsim-pack/src/lib/init.mjs)）；
`scaffold/templates/run/bin/bsim.mjs` 也有同样的
`REPO_FALLBACK`（`path.resolve(here, '../../..', 'packages/bizsim-pack/...')`）。
wrapper 的注释说 “a moved case is self-sufficient”，但最后一个分支依赖
`<workspace>/packages/bizsim-pack` 这个开发 checkout 布局；用户项目没有它。

## 根因

runtime 的 resolver 把 dev checkout 当成合法 fallback；主分支是 `BSIM_PACK` /
`DSH_HOME` profile / `PATH`，但最后一个分支只在仓库里成立。owner：
`packages/bizsim-pack/src/lib/init.mjs` +
`scaffold/templates/run/bin/bsim.mjs`。boundary：前三个分支必须保持；
repo fallback 要么删掉，要么只在一个显式的 dev env（如 `BSIM_DEV_ROOT`）下启用。
证伪：在用户项目（无 checkout、无 DSH_HOME、无 PATH bsim）里 `./bin/bsim --which`
仍能解析到一个真实 pack，这个观察就不成立。

## 复现

```sh
grep -n 'packages/bizsim-pack' packages/bizsim-pack/src/lib/init.mjs \
  packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs
```

然后在一次性 workspace 里 `bsim init` 一个 case，`DSH_HOME` 置空、PATH 去掉 bsim，
运行 `./bin/bsim --which`：Observed `REPO_FALLBACK` 指向不存在的
`<workspace>/packages/bizsim-pack`；Expected 只报 `BSIM_PACK`/profile/PATH 三种
可用分支，或明确的“不在 DSH 环境”错误。

## 本该红的检查

`tests/checks/dev/fresh-start.test.mjs` 覆盖的是 checkout 场景，没有断言
“resolver 不得有 repo-layout fallback”；`doc-contract` 也没有。

## 修复编组

- 编组: cluster
- 共同契约: the run-local bsim resolver selects the pack the case records, from installed locations only; no runtime branch depends on the checkout
- 同组: BUG-113-bsim-start-tsx-dependency, BUG-114-runtime-resolver-pack-version
- 不并组: BUG-109/110/111 是手册文本（已归档）；BUG-106/107 是发布物内容；本卡组是 resolver 代码与启动路径

## 修好判据

- 永久回归: `tests/checks/dev/fresh-start.test.mjs` :: `the run-local bsim resolver has no repository checkout fallback`
  同时保持 `./bin/bsim --which` 的 `BSIM_PACK`/`PATH` 分支和
  `packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs` 的 Windows 分支可用。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `packages/bizsim-pack/src/lib/init.mjs` +
`scaffold/templates/run/bin/bsim.mjs` + `tests/checks/dev/fresh-start.test.mjs`。
同类位置：[BUG-111](../_archive/bugs/BUG-111-scaffold-repo-copy-promise.md)（manual 把同一 fallback
写成产品能力）。
