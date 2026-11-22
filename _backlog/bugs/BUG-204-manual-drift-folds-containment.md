---
status: 修就绪
opened: 2026-11-22
severity: P2
fix: none
---

# BUG-204: manual drift reports an escaping symlink as missing

## 症状

`manualDrift` 检查 run 的 manual 副本与 pack 是否一致。如果 `AGENTS.md`（或
`reference/PHASES.md`）是指向案件外的 symlink，它被报成 `missing`，
`describeManualDrift` 打印 “missing AGENTS.md”；`bsim status`/lifecycle 的输出因此把
“读不了/越界”说成“没写”。契约（run-gates “Every case document read is contained”）
要求 G18 且不跟随；这条读也没有走 `caseFiles` 的错误通道（它用了 reader，但把
GrammarError 吞掉了）。

## 根因

`packages/bizsim-pack/src/lib/manual.mjs` 的 `runText` 用
`try { files.exists/read } catch { return null }`，把 ENOENT 与 G18 折成同一个
`null`，随后 `manualDrift` 把它归入 `missing`。boundary：真正缺失仍是 missing；
stale 判定不变；案件内 symlink 可读。

## 复现

1. 取一个 run，`ln -s /tmp/outside.md AGENTS.md`；
2. `manualDrift(run).missing` 含 `AGENTS.md`；
3. 期望：G18/unreadable，而不是 missing。

## 本该红的检查

`tests/lib/run/run.spec.mjs` 只用普通文件；没有 escaping symlink 的 manual 用例。

## 修复编组

- 编组: cluster
- 共同契约: a case document read goes through the one containment reader; an escaping symlink fails G18 and is never followed; a missing file stays missing.
- 同组: BUG-199（primary）、BUG-200、BUG-201
- 不并组: BUG-202/203

## 修好判据

- 永久回归: `tests/lib/run/run.spec.mjs` :: `an escaping manual symlink is unreadable, not missing`
- boundary: 真缺失仍是 missing；stale 判定不变；案件内 symlink 可读；`raw case read` 规则覆盖
  `lib/manual.mjs`（若该文件仍有裸读则一并迁移）。

## 红绿证据

（待修；本卡只登记。）

## 修复关联

- owner: `packages/bizsim-pack/src/lib/manual.mjs`（`runText` / `manualDrift`）
- reader: `packages/bizsim-pack/src/lib/read.mjs`（`caseFiles`）
- 回归: `tests/lib/run/run.spec.mjs`
- change: 待编组（carried，primary BUG-199）
