---
status: 修就绪
opened: 2026-11-17
severity: P2
fix: run-cli-identity
---

# BUG-114: the run-local bsim resolver picks any profile pack, not the pack recorded in the case

## 症状

每个 case 的 `bin/bsim` 是 run-local resolver。`scaffold/templates/run/bin/bsim.mjs`
的 `installedPack()` 扫 `$DSH_HOME/profiles/*`，排序时只把 `bizsim` 提前，然后返回
**第一个**含 `scripts/bsim/cli.mjs` 的 `dsh-bizsim-pack`；`init.mjs` 生成的 POSIX
wrapper 也是先 `profiles/bizsim`、再 `profiles/*`，取第一个。两者都**不读** case 的
`state.json.created_with`。所以一个用 0.5.6 创建、记录在 profile A 的 case，只要
`$DSH_HOME` 里还有 profile B 的 0.5.5，`./bin/bsim` 可能用 0.5.5 执行 `status/check/
advance`；`accept-pack` 只能事后处理，检查本身已经用了另一个 pack 的 gates。

## 根因

resolver 的 pack 选择键是 **profile 名/顺序**，不是 case 记录的身份；`created_with`
只在 `bsim accept-pack`/`assertAgentPack` 里被读。owner：
`packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs` +
`packages/bizsim-pack/src/lib/init.mjs`。boundary：单 profile 的正常 case 不变；
`BSIM_PACK` 仍最高优先；`accept-pack` 的显式接受语义不变。证伪：resolver 先读
case 的 `state.json.created_with` 并选择匹配的 pack，或明确拒绝版本不匹配，这个观察
就不成立。

## 复现

静态：

```sh
grep -n "profiles\|created_with\|installedPack" \
  packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs \
  packages/bizsim-pack/src/lib/init.mjs
```

`installedPack()` 只排序/返回第一个；`init.mjs` 的 wrapper 只按 `profiles/bizsim`
然后 glob；`created_with` 出现在 `state.json`，但 resolver 不读它。
行为复现：在一个临时 `DSH_HOME` 里放两个 profile，各装一个不同版本的
`dsh-bizsim-pack`（或一个 `link:` 到不同 checkout）；用一个 profile 创建 case，
运行 `./bin/bsim --which`，观察 `cli` 指向另一个 profile 的 pack，而
`state.json.created_with` 是另一个版本。

## 本该红的检查

`fresh-start` 只测单 profile；没有 gate 断言 “run-local resolver 必须匹配 case 的
记录 pack”。`bsim accept-pack` 是事后确认，不是选择器。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-112（the recorded pack wins）
- 同组: BUG-112（primary）, BUG-113

## 修好判据

- 永久回归: `tests/checks/dev/fresh-start.test.mjs` :: `the run-local bsim resolver selects the pack recorded in the case`
  同时保持 `BSIM_PACK` 显式覆盖、单 profile、Windows `bsim.cmd` 的路径。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs` +
`packages/bizsim-pack/src/lib/init.mjs` + `tests/checks/dev/fresh-start.test.mjs`。
同类位置：[BUG-112](BUG-112-runtime-resolver-repo-fallback.md) 的 repo fallback
（同一条 resolver 链）。
