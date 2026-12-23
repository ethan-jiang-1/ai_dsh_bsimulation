---
status: 修就绪
opened: 2026-12-23
severity: P0
source: toolchain
fix: round7-harness-gates-and-runners
family: none
---

# BUG-1115: Corrupt _backlog/_archive/ledger.json is folded to empty, resets nextBugId to 1, and gets overwritten by gc --apply

## 症状

When `_backlog/_archive/ledger.json` or `escape-stats.json` is corrupt JSON, `readBacklogLedger()`/`readBacklogEscapeStats()` return `null` (indistinguishable from absent). `nextBugId()` resets to `1` (reusing pruned BUG IDs) and `runBacklogGc(root, { apply: true })` overwrites the entire cold ledger, wiping prior `epochs`, `watermark.nextBugIdFloor`, and `coveredRedirects`.

## 根因

`tools/backlog/archive-ledger.ts` lacks a strict reader (unlike `tools/openspec/archive-ledger.ts` `readOpenspecLedgerStrict`), and `tools/backlog/gc.ts` / `tools/backlog/new.ts` fall back to empty defaults. Boundary: genuinely absent ledger file on a fresh repo still initializes cleanly.

## 复现

Write `{corrupt json` into `_backlog/_archive/ledger.json` and `escape-stats.json`:
- `readBacklogLedger(corrupt)` → `null`; `nextBugId` → `1`
- `runBacklogGc(d, { apply: true, pool: "bugs", keepBugs: 0, now: "2026-12-23" })` overwrites `ledger.json` with `{"schema":1,"watermark":{"nextBugIdFloor":1},...}`.

## 本该红的检查

缺少 `tools/backlog` 损坏冷台账故障注入测试（对比 `tools/openspec/archive-ledger.ts`）。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/checks/backlog/backlog-gc.test.ts` :: `fails closed when archive ledger.json or escape-stats.json is corrupt`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `tools/backlog/archive-ledger.ts` (`readBacklogLedger`, `readBacklogEscapeStats`)
- `tools/backlog/gc.ts` (`runBacklogGc`)
- `tools/backlog/new.ts` (`nextBugId`)
- 来源：Round 7 Hunter #5。
