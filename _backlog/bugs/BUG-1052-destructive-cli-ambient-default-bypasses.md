---
status: 修就绪
opened: 2026-12-23
severity: P0
source: toolchain
fix: round6-harness-gates-and-runners
family: round6-static-gate-bypass
---

# BUG-1052: document-only no-ambient-default-in-destructive-cli bypassed by bracket env, destructuring, named homedir/cwd, and renamed variable

## 症状

`checks/gates/document-only.ts` (`violationsIn`, rule `no-ambient-default-in-destructive-cli`) forbids destructive CLI commands under `packages/bizsim-pack/scripts/bsim/` from falling back to `DSH_HOME`, `BSIM_HOME`, `BSIM_WORKSPACE`, `os.homedir()`, or `process.cwd()`, and requires listed destructive commands to declare `destructive: true`. All 4 equivalent spellings return `[]` (0 violations).

## 根因

`checkAmbientDefaultInDestructiveCli()` compares `node.getText(sourceFile)` literally against `'process.env.DSH_HOME'`, `'process.env.BSIM_HOME'`, `'process.env.BSIM_WORKSPACE'`, `'os.homedir'`, and `'process.cwd'`, and checks `DESTRUCTIVE_COMMANDS.has(varName)` only against the exact variable identifier (`clean`, `uninstall`, `archive`, `restore`, `purge`). Bracket access (`process.env['DSH_HOME']`), destructuring (`const { DSH_HOME } = process.env`), named imports (`homedir()`, `cwd()`), and renamed bindings (`cleanCommand`) all evade detection.

Boundary: non-destructive CLI commands and explicit caller-supplied `--workspace`/`--home` flags must remain unaffected; avoid flagging ordinary property names unrelated to `process.env` or `node:os`/`node:process`.

## 复现

Call `violationsIn(src, 'packages/bizsim-pack/scripts/bsim/commands/clean.ts')` on each snippet:
1. `export const clean = { destructive: true, run() { return process.env['DSH_HOME'] } }\n`
2. `export const clean = { destructive: true, run() { const { DSH_HOME, BSIM_HOME } = process.env; return DSH_HOME ?? BSIM_HOME } }\n`
3. `import { homedir } from 'node:os'\nimport { cwd } from 'node:process'\nexport const clean = { destructive: true, run() { return homedir() + cwd() } }\n`
4. `export const cleanCommand = { run() { return process.env.DSH_HOME } }\n`

Observed output:
```text
bracketEnv => []
destructuredEnv => []
namedHomedir => []
renamedVar => []
```

Expected output: snippets 1–3 report forbidden ambient default fallback; snippet 4 reports missing `destructive: true` and ambient fallback.

## 本该红的检查

检查面：破坏性 CLI 安全门禁（语法/语义覆盖）。既有测试仅验证 `export const clean = { destructive: true, ... process.env.DSH_HOME }` 字面形态，未覆盖下标读取、解构、具名导入 `homedir`/`cwd` 或非字面变量名。

## 修复编组

- 编组: cluster
- 共同契约: 静态门禁必须基于真实 AST/语义绑定判断违规，不能用脆弱正则或字面量白名单放行等价绕过形式。
- 同组: BUG-1049, BUG-1051, BUG-1052, BUG-1053, BUG-1054, BUG-1055, BUG-1056, BUG-1058, BUG-1059
- 不并组: BUG-1050, BUG-1057, BUG-1060; BUG-1061

## 修好判据

- 永久回归: tests/checks/gates/document-only.test.ts :: no-ambient-default-in-destructive-cli catches bracket env, destructuring, named homedir/cwd, and alias names
- 必须保持：非破坏性命令与显式参数路径不受影响。

## 红绿证据

- 先红: 待落修时补齐（当前 `调查中`）
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1052`（反向补丁待落修时填）

## 修复关联

- `checks/gates/document-only.ts`
- `packages/bizsim-pack/scripts/bsim/commands/clean.ts`
- `packages/bizsim-pack/scripts/bsim/commands/uninstall.ts`
- `packages/bizsim-pack/scripts/bsim/commands/archive.ts`
