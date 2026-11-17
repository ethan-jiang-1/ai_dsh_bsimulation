---
status: 修就绪
opened: 2026-11-18
severity: P2
fix: retired-resolver-tests
---

# BUG-119: two tests still assert the retired resolver branches

## 症状

`run-cli-identity` 退役了 `REPO_FALLBACK` 分支、去掉了 `.ts` 的 `tsx/esm` 启动，并让
`--which` 用 `INSTALLED_PACK` 表示 profile 安装包。独立评审只发现了
`tests/cli/resolver.e2e.mjs`；完整 `pnpm test` 还红了两个文件：

- `tests/cli/env.spec.mjs` :: `dshInvocation distinguishes ts, mjs, and a bare command`
  ——仍断言 `.ts` 返回 `{ file: node, args: ['--import','tsx/esm', …] }`，而
  `dshInvocation` 现在按契约抛错（"a .ts source CLI needs a TypeScript loader…"）。
- `tests/lib/case/portability.e2e.mjs` :: `the run-local resolver finds the repo pack
  three levels up` ——仍在临时树里放 `packages/bizsim-pack` 软链，断言 `bin/bsim` 与
  `bin/bsim.mjs` 都能解析到它；现在两者都应 exit 127 并给出安装指引（这正是
  BUG-112 的修好判据）。

两处都是"测试编码了已退役的行为"，不是产品缺陷；但它们让完整套件红，等于分支不绿，
且下一个人会以为 repo fallback 还在。

## 根因

Trigger：`pnpm test`（spec + e2e lanes）。Mechanism：契约变更时只更新了新的 resolver
e2e，没有扫"断言同一行为"的其它测试；`pnpm verify:fast` 不跑测试，所以本地短门禁看不
出来。Owner：`tests/cli/env.spec.mjs`、`tests/lib/case/portability.e2e.mjs`。

Boundary：不改变产品代码；只把断言改成新契约（`.ts` 抛错；repo-shaped 树不再解析，两个
resolver 都 exit 127 且报安装指引）。Falsifier：把测试改回旧断言，它们又红。

## 复现

```sh
pnpm test                                   # the two failures above
node --test --test-name-pattern="dshInvocation distinguishes" tests/cli/env.spec.mjs
node --test --test-name-pattern="the run-local resolver finds the repo pack" tests/lib/case/portability.e2e.mjs
```

Observed：两者 red；Expected：绿，且断言新契约。

## 本该红的检查

`pnpm test` 的红面已经存在；缺的是"契约退役时全量扫一遍断言"的动作，以及 fast gate
不跑测试这件事的显式记录。

## 修复编组

- 编组: solo
- 不并组: BUG-112/113/114 是产品契约（已归档）；本卡是测试跟随契约。

## 修好判据

- 永久回归: 两个测试本身即回归；`pnpm test` 全绿。
  变异：把断言改回旧契约，两者又红（反向补丁）。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner 如上。修法：`.ts` 用 `assert.throws` 断言可执行信息；repo-shaped 树用例改名，
断言两个 resolver 都 exit 127、不出现 `packages/bizsim-pack`、并报安装指引。
