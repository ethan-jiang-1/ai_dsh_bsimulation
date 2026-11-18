---
status: 修就绪
opened: 2026-11-18
severity: P2
fix: artifact-settlement-integrity
---

# BUG-152: FINAL Evidence map never resolves B-* or the evidence cell

## 症状

FINAL 的 source map 行写成
`| summary | B-999 | none | DEC-004 | SRC-999 / missing.md |`，其中 B-999、
SRC-999、`missing.md` 都不存在；`bsim check --gate final` 仍然 `PASS final`。
gate 只解析 `D-*` 和 `DEC-*`，不解析 basis 的 B-*，也不检查 evidence 列指向
的文件。

## 根因

[final.mjs](../../packages/bizsim-pack/src/lib/gates/final.mjs) 的
`checkSourceMap`：对 `decision` 列跑 `checkDids`，对 `DEC-*` 跑
`decisionExists`；`basis` 列和 `evidence` 列只做非空判断，没有 basis 查找或
文件存在性检查。owner：`packages/bizsim-pack/src/lib/gates/final.mjs`。
boundary：未知 D/DEC 仍红；空行仍红；真正的 B-*/文件仍绿。证伪：B-999 或
missing.md 让 final 红，这个观察就不成立。

## 复现

`runtime/tmp/explore/contract-first/identity/probe1.mjs` 的 P4；真 CLI：
`node packages/bizsim-pack/scripts/bsim/cli.mjs check <p4> --gate final` →
`PASS final`。基线用 `writeFinal` 的真实 source map，只改 basis/evidence 两格。

## 本该红的检查

decision-brief 的“每个 material claim cites a B-*, D-*, or named file”
（`openspec/specs/decision-brief/spec.md`）。现有
[did-settlement.e2e.mjs](../../tests/lib/gates/did-settlement.e2e.mjs) 覆盖未知
D、未知 DEC、空行，没有未知 B 或缺失 evidence 文件。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-151（an aggregate cites the decision it aggregates）
- 同组: BUG-151-final-human-decision-contradicts-h2（primary）

## 修好判据

- 永久回归: `tests/lib/gates/did-settlement.e2e.mjs` :: `FINAL source map resolves B-* and evidence files`
  同时保持未知 D/DEC、空行、真实 B/文件。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `packages/bizsim-pack/src/lib/gates/final.mjs`。同类位置：
[BUG-151](BUG-151-final-human-decision-contradicts-h2.md) 的 FINAL 引用只查存在。
