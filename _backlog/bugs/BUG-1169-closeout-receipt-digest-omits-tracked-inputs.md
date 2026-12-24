---
status: 修就绪
opened: 2026-12-25
severity: P1
source: toolchain
fix: round8-closeout-proof-truth
family: runner-gate-selection-gap
---

# BUG-1169: Closeout receipt digests omit tracked files the covered suites read (.gitignore, .nvmrc, vendor/README.md) → stale HIT

## 症状

修改被 digest 根目录漏掉的 tracked 文件后，`codeDigest` / `docsDigest` / `proseDigest` 全都不变，
`hasCommandReceipt` 仍返回 true——但真实 suite 会读它并失败：
- `tests/checks/dev/gui-permission-mode.test.ts` 读 `ROOT/.gitignore` 并断言 `^runtime/$` 存在；
- `tests/contracts/doc-contract.spec.ts` 读 `vendor/README.md`（五个禁止改 vendor/dsh 的 carrier 之一）；
- `tests/lib/cockpit/retired-entry-carrier.e2e.ts` 用 `git ls-files` 扫所有 tracked 文件（含
  `.nvmrc` / `.editorconfig` / `.mailmap` / `.rgignore` / `.gitignore` / `vendor/README.md`）；
- `checks/gates/hygiene.ts`（verify）读所有 tracked `.md`，所以 `vendor/README.md` 也是 verify 输入。

```text
gui-permission-mode predicate would pass: false
test:checks stale HIT after .gitignore edit: true
digests unchanged after comment edit: true
doc-contract carrier predicate passes now: false
test:docs stale HIT after vendor/README.md edit: true
test:spec stale HIT after vendor/README.md edit: true
```

## 根因

`tools/dev/closeout-receipt.ts` 的 digest 文件集来自 `CODE_FIXED_ROOTS` / `DOCS_FIXED_ROOTS` /
`PROSE_FIXED_ROOTS` 与 root `*.md`；tracked root 非 `.md` 文件与 `vendor/README.md` 不在任何集合里，
`hashFileList` 从未 hash 这些字节。边界：列出的根目录内所有 tracked 文件与 root `*.md` 有覆盖，
codeDigest 是 receipt 槽，代码改动仍会换文件。

owner: `tools/dev/closeout-receipt.ts`（digest 文件集构建）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/closeout-proof/exp-gitignore-receipt.ts
pnpm exec tsx runtime/bughunt/closeout-proof/exp-vendor-readme-receipt.ts
```

## 本该红的检查

receipt 测试只在已列根目录内做 fixture，从不走 root dotfile 或 `vendor/README.md` 的 receipt。

## 修复编组

- 编组: cluster
- 共同契约: Closeout receipts and prove-red tooling must digest every input the covered suites read and parse patch/card evidence structurally.
- 同组: BUG-1169, BUG-1170, BUG-1171, BUG-1172, BUG-1193, BUG-1194, BUG-1195
- 类别: runner-gate-selection-gap
- 第几轮: 3
- 升格: input-space-matrix
- 升格资产: tests/checks/dev/round8-closeout-proof-truth.test.ts

## 修好判据

- 永久回归: 待修复时补 —— 改 `.gitignore` / `vendor/README.md` 后相关命令的 receipt 不得命中。
- 保持绿色: 已列根目录内文件的 digest 行为不变。

## 红绿证据

未落修（调查中）。

## 修复关联

- `tools/dev/closeout-receipt.ts`
- 来源：Round 8 closeout-proof hunter。
