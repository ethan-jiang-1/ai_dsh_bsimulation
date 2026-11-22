---
status: 修就绪
opened: 2026-11-22
severity: P2
fix: none
---

# BUG-200: an escaping present receipt is read and trusted

## 症状

`readPresentReceipts` 直接读 `logs/present.jsonl`。当该文件是指向案件外的 symlink 时，
它会跟随 symlink 并返回案件外的 receipt 行；`findPresentReceipt` /
`findReceiptContainmentError` 只校验**行内 path**，不校验 receipt 文件本身。

本轮已用最小复现确认：案件内 `logs/present.jsonl -> /tmp/outside.jsonl`，
`readPresentReceipts(case)` 返回外部行。契约（run-gates “Every case document read is
contained”）要求 G18 且不跟随。

## 根因

`packages/bizsim-pack/src/lib/present-receipt.mjs` 的 `readPresentReceipts` 用
`receiptPath()` + 裸 `fs.existsSync` / `fs.readFileSync`，而不是 `caseFiles`；
`receiptPath` 自己拼案件路径。`checks/gates/document-only.mjs` 的 `raw case read` 规则
不覆盖该文件。boundary：缺失 receipt 仍是 `[]`；畸形行仍跳过；案件内 symlink 可读；
正常 round-trip 不变。

## 复现

1. `mkdir -p runs/case-x/logs`，写一个案件外 JSONL（一行合法 receipt）；
2. `ln -s <outside> runs/case-x/logs/present.jsonl`；
3. `readPresentReceipts("runs/case-x")` 返回外部行；
4. 期望：G18，返回空/抛错，不读外部内容。

## 本该红的检查

现有 `tests/lib/evidence/present-receipt.spec.mjs` 只测“行内 path 越界”，没有测
“receipt 文件本身是 escaping symlink”；静态规则也没覆盖该文件。

## 修复编组

- 编组: cluster
- 共同契约: same as BUG-199 (the one containment reader; escaping symlink fails G18).
- 同组: BUG-199（primary）、BUG-201
- 不并组: BUG-202

## 修好判据

- 永久回归: `tests/lib/evidence/present-receipt.spec.mjs` :: `an escaping receipt file is refused, not followed`
- boundary: 缺失 → `[]`；畸形行 → 跳过；案件内 symlink → 可读；正常 round-trip 不变；
  `raw case read` 规则覆盖 `lib/present-receipt.mjs`。

## 红绿证据

（待修；本卡只登记。）

## 修复关联

- 读 owner: `packages/bizsim-pack/src/lib/present-receipt.mjs`（`readPresentReceipts`）
- 唯一 reader: `packages/bizsim-pack/src/lib/read.mjs`（`caseFiles`）
- 机械 guard: `checks/gates/document-only.mjs` 的 `raw case read` owner 列表
- 回归: `tests/lib/evidence/present-receipt.spec.mjs`
- change: 待编组（carried，primary BUG-199）
