---
status: 修就绪
opened: 2026-12-23
severity: P1
source: toolchain
fix: round7-harness-gates-and-runners
family: none
---

# BUG-1117: tools/dev/headless.sh runtime/* guard bypassed by .. path traversal

## 症状

Setting `BSIM_DSH_HOME="$repo/runtime/../../escaped"` passes the `case "$DSH_HOME" in "$repo"/runtime/*)` guard and runs `headless-store.ts` + `dsh` against a directory outside `runtime/`.

## 根因

`tools/dev/headless.sh` matches the raw un-canonicalized string prefix instead of resolving `..` / symlinks first. Boundary: valid canonical paths inside `<repo>/runtime/` remain allowed.

## 复现

`BSIM_DSH_HOME="$TMP/repo/runtime/../../escaped"` matches `"$TMP/repo"/runtime/*` → resolves to `.../escaped` outside `runtime/`.

## 本该红的检查

`headless.sh` 隔离测试未覆盖含 `..` 或软链逃逸的 `BSIM_DSH_HOME`。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/checks/dev/dev-headless.test.ts` :: `rejects dotdot and symlink escapes in BSIM_DSH_HOME`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `tools/dev/headless.sh`
- 来源：Round 7 Hunter #5。
