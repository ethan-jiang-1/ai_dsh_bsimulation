# Tasks

## 1. RED Test & Implementation

- [x] 1.1 Add `lead skills clarify one-way send_message, forbid bash sleep polling, and align child tool faces` to `tests/contracts/presets.spec.mjs` and confirm RED before editing skills/docs.
- [x] 1.2 Update `packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md` and `packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md`, then run `pnpm surface:record`.

## 2. Sighting

- [x] 2.1 Real entry: reading `simulate/SKILL.md` and `reference/OPERATIONS.md` states one-way `send_message`, no `bash sleep` polling, and Lead-owned shell checks.
- [x] 2.2 Falsifier: revert `simulate/SKILL.md` and `OPERATIONS.md`; `presets.spec.mjs` fails RED (`pnpm backlog:prove-red`).

## Delivery Record

- 外部行为: `simulate/SKILL.md` 与 `reference/OPERATIONS.md` 明确 `send_message` 仅由 Lead 单向调用（子代理无该工具且经 `subagent-settled` 最终回复返回）、禁止 `bash sleep` 轮询等待、且子代理无 shell（由 Lead 执行 `bsim calc`/`bsim check` 并将 `VALIDATE.md` 修复路由回 `validator`），同时严格维持既有 resident prompt 字节预算与子代理隔离边界。
- 影响面: `packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md`, `packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md`, `snapshots/surface/assembled.json`, `tests/contracts/presets.spec.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `pnpm surface:record && node --test tests/contracts/presets.spec.mjs tests/contracts/surface.spec.mjs && pnpm typecheck` -> 16/16 pass + typecheck PASS
- 证据坐标: `tests/contracts/presets.spec.mjs :: lead skills clarify one-way send_message, forbid bash sleep polling, and align child tool faces`
- 先红检查: `node --test --test-name-pattern="lead skills clarify one-way send_message, forbid bash sleep polling, and align child tool faces" tests/contracts/presets.spec.mjs` -> FAIL (`simulate/SKILL.md must clarify send_message is Lead-only/one-way`)
- 未执行的检查: `pnpm verify` 与全量 `pnpm test` 将于全部 bug 收口后统一执行

## Deviation Register

- none: skill and runbook alignment with zero `src/` changes (`--skip-specs`) | no deviation
