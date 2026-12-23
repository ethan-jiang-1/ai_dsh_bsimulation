---
status: 修就绪
opened: 2026-12-23
severity: P1
source: gate
fix: round7-harness-gates-and-runners
family: none
---

# BUG-1116: checkHygiene runs git ls-files without -z and silently skips non-ASCII tracked files

## 症状

Tracked non-ASCII files (including live `_dist/安装手册.md` in this repo!) are returned C-quoted by `git ls-files` (`"_dist/\345\256\211..."`). `fs.statSync` throws `ENOENT` and silently `continue`s, skipping size, `HOME_PATH`, `SESSION_ID`, `CRLF`, link, and prefix checks.

## 根因

`checks/gates/hygiene.ts` (`checkHygiene`) calls `git(root, ["ls-files"])` without `-z` or `-c core.quotePath=false`. Boundary: ASCII tracked paths keep existing checks.

## 复现

Put `leaked <HOME>/secret` in `_dist/安装手册.md` and `spaces file.md` in a temp repo:
- `checkHygiene(d)` flags `spaces file.md` only; `_dist/安装手册.md` is completely skipped.

## 本该红的检查

`hygiene` 门禁测试未包含非 ASCII 跟踪路径（如中文文件名）。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/checks/gates/repo-gates.test.ts` :: `checks non-ASCII tracked files using git ls-files -z`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `checks/gates/hygiene.ts` (`checkHygiene`)
- 来源：Round 7 Hunter #5（RE-51 路径规范化绕过审计）。
