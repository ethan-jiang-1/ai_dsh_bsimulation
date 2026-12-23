---
status: 修就绪
opened: 2026-12-23
severity: P1
source: toolchain
fix: round7-harness-gates-and-runners
family: none
---

# BUG-1119: combineLcovRuntimes lets a 0-DA runtime record wipe executable line coverage to LF:0

## 症状

When two runtimes emit LCOV records for the same file and one emits 0 `DA:` lines (e.g., `FN:`/`FNDA:`-only block), `combineLcovRuntimes` picks `lines.size === 0` and silently erases every executable line (`LF:0, LH:0`).

## 根因

`checks/test/run.ts` (`combineLcovRuntimes`, `mergeLcovTexts`) selects `entry.lines.size < best.lines.size` without skipping `entry.lines.size === 0`. Boundary: smaller non-empty line sets from a more precise runtime keep winning.

## 复现

Merge `r1` (`DA:1,1`, `DA:2,0`, `DA:3,0`) with `r2` (`FN:1,foo`, `FNDA:0,foo`, zero `DA:`):
- Output: `SF:packages/bizsim-pack/src/a.ts ... LF:0 LH:0 end_of_record`.

## 本该红的检查

LCOV 合并测试未覆盖某个 runtime 产出 0 条 `DA:` 的退化记录。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/checks/test/coverage-scope.test.ts` :: `ignores zero-DA runtime records when merging LCOV coverage`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `checks/test/run.ts` (`combineLcovRuntimes`)
- 来源：Round 7 Hunter #5。
