---
status: 修就绪
opened: 2026-12-23
severity: P0
source: contract
fix: round7-gates-cli-and-unit-truth
family: none
---

# BUG-1090: publishRun trusts unverified logs/migration.json migrated_from, bypassing G17 containment

## 症状

A spoofed `logs/migration.json` pointing to an unrelated case lets a `deliverables/presented` event for that other case publish the current case (`accepted_working_view`); setting `migrated_from: "/"` disables the `G17` containment prefix on `/etc/passwd`.

## 根因

`packages/bizsim-pack/src/lib/publish.ts` (`migrationSource`, `presentedFinal`, `eventNamesOutsidePath`) trusts `logs/migration.json` verbatim without verifying it matches `state.migrated_from` or rejecting filesystem roots (`/`), and `packages/bizsim-pack/src/lib/case-export.ts` (`importCase`) copies archive-supplied `logs/migration.json` verbatim. Boundary: legitimate verified migrations keep working.

## 复现

- Import case with `logs/migration.json: { schema: 1, migrated_from: otherCase }`, link session presenting `otherCase/deliverables/FINAL.md` → `publishRun(dstCase)` returns `accepted_working_view`.
- Set `migrated_from: "/"` with event presenting `/etc/passwd` → error omits `G17` prefix (contrast without `migration.json`: includes `G17:`).

## 本该红的检查

`publish` 隔离测试未覆盖篡改/根目录 `logs/migration.json` 与跨 case `deliverables/presented`。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: tests/lib/run/publish-containment.spec.ts（待修时落测） :: `rejects spoofed or root logs/migration.json with G17`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/src/lib/publish.ts` (`migrationSource`, `presentedFinal`, `eventNamesOutsidePath`)
- `packages/bizsim-pack/src/lib/case-export.ts` (`importCase`)
- 来源：Round 7 Hunter #3。
