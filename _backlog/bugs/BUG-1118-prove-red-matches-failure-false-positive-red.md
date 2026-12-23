---
status: 修就绪
opened: 2026-12-23
severity: P1
source: toolchain
fix: round7-harness-gates-and-runners
family: none
---

# BUG-1118: prove-red matchesFailure accepts unrelated ENOENT crashes and passing named Vitest tests as RED

## 症状

For `dom-replay`, any `Error: ENOENT` counts as proving RED for `title`; for `vitest`, a run where the named test PASSED (`counts.failed === 0 && passed === 1`) counts as RED if `FAIL` (e.g. another suite/import error) and `title` both appear in stdout/stderr.

## 根因

`tools/backlog/prove-red.ts` (`matchesFailure`) uses `red.out.includes(title) || /failed|Error/i.test(red.out)` for `dom-replay` and `(counts.failed > 0 || red.out.includes("FAIL")) && red.out.includes(title)` for `vitest`. Boundary: real failures of the named test/view continue returning `true`.

## 复现

- `matchesFailure({ kind: "dom-replay", out: "Error: ENOENT: no such file or directory" }, "my-view")` → `true`
- `matchesFailure({ kind: "vitest", out: "FAIL tests/other.spec.ts\n ✓ my-regression-title\n Tests  1 passed (1)\n" }, "my-regression-title")` → `true`

## 本该红的检查

`prove-red` 自身元测试未包含“同名测试实际通过但别处报错”与“无标题 ENOENT”的负向探针（RE-51 Gate 05 / RE-31 三臂证明）。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/checks/backlog/prove-red.test.ts` :: `rejects unrelated ENOENT and passing named tests in matchesFailure`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `tools/backlog/prove-red.ts` (`matchesFailure`)
- 来源：Round 7 Hunter #5。
