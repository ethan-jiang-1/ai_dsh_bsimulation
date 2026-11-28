# Tasks

## 1. RED Test & Implementation

- [x] 1.1 Add `PEV-A PLAN template placeholders round-trip cleanly and pev gate detects Lead tampering with VALIDATE.md` to `tests/lib/gates/pev-contract.e2e.mjs` and confirm RED before editing templates or `src/`.
- [x] 1.2 Remove backticks in `packages/bizsim-pack/scaffold/templates/run/pev/a/PLAN.template.md`, clarify machine constraints in `VALIDATE.template.md` and `presets/validator/skills/pev-validate/SKILL.md`, and add Lead `VALIDATE.md` tampering detection in `packages/bizsim-pack/src/lib/gates/pev.mjs` (+ `pnpm surface:record`).

## 2. Sighting

- [x] 2.1 Real entry: substituted `PLAN.template.md` passes `check:pev`; Lead `read_file` on `VALIDATE.md` passes; Lead `write_file`/`edit_file`/mutating `bash` on `VALIDATE.md` fails `check:pev`.
- [x] 2.2 Falsifier: restore backticks in `PLAN.template.md` or remove `checkLeadValidateTampering`; `pev-contract.e2e.mjs` fails RED (`pnpm backlog:prove-red`).

## Delivery Record

- 外部行为: `pev/a/PLAN.template.md` 移除头字段反引号后可直接通过 `check:pev`；当可读的 Lead 会话日志存在对 `VALIDATE.md` 的直接写入、编辑或 mutating bash `tool/call` 时，`check:pev` 拒批并点名越权工具，而只读查看 `VALIDATE.md` 与合法 `validator` 子代理写入仍通过；`VALIDATE.template.md` 与 `pev-validate` 技能明确严格机读枚举与单节单表规则。
- 影响面: `packages/bizsim-pack/scaffold/templates/run/pev/a/PLAN.template.md`, `packages/bizsim-pack/scaffold/templates/run/pev/a/VALIDATE.template.md`, `packages/bizsim-pack/presets/validator/skills/pev-validate/SKILL.md`, `packages/bizsim-pack/src/lib/gates/pev.mjs`, `snapshots/surface/assembled.json`, `tests/lib/gates/pev-contract.e2e.mjs`
- 验收面: L1
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/gates/pev-contract.e2e.mjs tests/lib/gates/iteration-binding.e2e.mjs && pnpm typecheck`（以及 `artifact-gates.spec.mjs`, `presets.spec.mjs`, `surface.spec.mjs`, `document-only.test.mjs` PASS）
- 证据坐标: `tests/lib/gates/pev-contract.e2e.mjs :: PEV-A PLAN template placeholders round-trip cleanly and pev gate detects Lead tampering with VALIDATE.md`
- 先红检查: `node --test --test-name-pattern="PEV-A PLAN template placeholders round-trip cleanly and pev gate detects Lead tampering with VALIDATE.md" tests/lib/gates/pev-contract.e2e.mjs` -> FAIL (`substituted PEV-A PLAN.template.md must pass pev gate`)
- 未执行的检查: `pnpm verify` 与全量 `pnpm test` 将于全部 bug 收口后统一执行

## Deviation Register

- none: uses existing `session-log.mjs` streaming reader inside `gates/pev.mjs` | no deviation
