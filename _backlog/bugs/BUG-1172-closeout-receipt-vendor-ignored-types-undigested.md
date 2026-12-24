---
status: 修就绪
opened: 2026-12-25
severity: P1
source: toolchain
fix: round8-closeout-proof-truth
family: runner-gate-selection-gap
---

# BUG-1172: Gitignored vendor/dsh lib/types d.ts read by test:spec are in no digest and invisible to vendor status

## 症状

`tests/contracts/dsh-client-contracts.spec.ts` 的 `collectDshSlotMap` 会遍历并读取
`vendor/dsh/packages/**/lib/types/*.d.ts`；这些文件被子模块 `.gitignore` 忽略（`lib/`）。
改其中一个后两个 digest 不变，`git status --porcelain -- vendor/dsh` 为空（ignored 不显示），
`hasCommandReceipt(root,'test:spec')` 仍 true。

```text
vendor gitlink present: true
codeDigest unchanged after vendor lib/types edit: true
proseDigest unchanged after vendor lib/types edit: true
superproject vendor status: ""
submodule status: ""
test:spec stale HIT after vendor lib/types edit: true
```

## 根因

`computeCloseoutDigests` 只 hash `vendor/MANIFEST.json` 与 gitlink stage/status；子模块里 ignored 的
构建产物既没 hash 也不在 status probe 里。边界：vendor/dsh 内 tracked 改动会翻 vendorStatus
（` M vendor/dsh`）并失效。

owner: `tools/dev/closeout-receipt.ts`（`computeCloseoutDigests` 的 vendor 输入）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/closeout-proof/exp-vendor-build-digest.ts
```

## 本该红的检查

receipt 测试用没有 submodule 的普通 git fixture；`vendorStatus` 被假定覆盖 vendor 输入。

## 修复编组

- 编组: cluster
- 共同契约: Closeout receipts and prove-red tooling must digest every input the covered suites read and parse patch/card evidence structurally.
- 同组: BUG-1169, BUG-1170, BUG-1171, BUG-1172, BUG-1193, BUG-1194, BUG-1195
- 类别: runner-gate-selection-gap
- 第几轮: 3
- 升格: input-space-matrix
- 升格资产: tests/checks/dev/round8-closeout-proof-truth.test.ts

## 修好判据

- 永久回归: 待修复时补 —— 改 vendor 的 lib/types 后 test:spec receipt 不得命中。
- 保持绿色: tracked vendor 改动的失效行为不变。

## 红绿证据

未落修（调查中）。

## 修复关联

- `tools/dev/closeout-receipt.ts`
- 来源：Round 8 closeout-proof hunter。
