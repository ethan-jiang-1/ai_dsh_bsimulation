---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: round7-gates-cli-and-unit-truth
family: none
---

# BUG-1079: Whitespace-only BSIM_HOME shadows DSH_HOME and leaks reads to ~/.dsh/bizsim/setup.json

## 症状

When `BSIM_HOME="   "` and `DSH_HOME` points to an isolated dev home, `resolveWorkspace` ignores `DSH_HOME` and falls back to reading the global `<HOME>/.dsh/bizsim/setup.json` (same `||` pattern appears in `lifecycle.ts`, `adopt.ts`, `ingest.ts`).

## 根因

`packages/bizsim-pack/scripts/bsim/commands/runs.ts` (`resolveWorkspace`) tests `if (process.env.BSIM_HOME || process.env.DSH_HOME)` (truthy for `"   "`), then calls `(process.env.BSIM_HOME || process.env.DSH_HOME || "").trim()` which evaluates to `""`, falling back to `path.join(os.homedir(), ".dsh")`. Boundary: unset `BSIM_HOME`/`DSH_HOME` behavior remains unchanged; non-blank `BSIM_HOME` still overrides `DSH_HOME`.

## 复现

Set `HOME="$tmp/fake-home"`, `BSIM_HOME="   "`, `DSH_HOME="$tmp/isolated-home"` with distinct `setup.json` files:
- `resolveWorkspace()` → `{"workspace":".../global-ws","root":".../global-ws/runs","source":"setup:bizsim"}` (expected `iso-ws`).

## 本该红的检查

隔离环境环境变量解析测试未覆盖空白 `BSIM_HOME="   "` 遮蔽有效 `DSH_HOME` 的场景。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/cli/runs.e2e.ts` :: `ignores whitespace-only BSIM_HOME when DSH_HOME is set`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/scripts/bsim/commands/runs.ts` (`resolveWorkspace`)
- `packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts` / `adopt.ts` / `ingest.ts` (同类 `||`)
- 来源：Round 7 Hunter #2。
