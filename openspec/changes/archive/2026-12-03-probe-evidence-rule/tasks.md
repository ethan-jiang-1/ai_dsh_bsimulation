# Tasks

## 1. Codify probe evidence and reporting rules

- [x] 1.1 Update `openspec/methods/bug-fix.md` Step 8 review checklist with the probe `known-bad` fixture rule (no fix-born probe as sole E2E proof) and AC `"X and Y"` non-masking rule.
- [x] 1.2 Update `docs/engineering/testing.md` with the probe evidence independence rule and honest `未执行的检查` rule (`none` only when all required suites actually ran).
- [x] 1.3 Update `openspec/schemas/bizsim/templates/tasks.md` `未执行的检查` prompt and verify `tests/contracts/doc-contract.spec.mjs`, `tests/checks/gates/openspec-flow.test.mjs`, `pnpm openspec:check`, and `pnpm verify:fast`.

## 2. Sighting & Review

- [x] 2.1 Real entry: read `openspec/methods/bug-fix.md`, `docs/engineering/testing.md`, and `openspec/schemas/bizsim/templates/tasks.md` to confirm all three rules are explicitly anchored.
- [x] 2.2 Falsifier: `pnpm openspec:check` and `pnpm verify:fast` verify template/doc integrity and link resolution.

## Delivery Record

- 外部行为: docs/method/template update only (`skip_specs: true`); codifies probe `known-bad` fixture independence, AC `"X and Y"` conjunction rule, and strict `未执行的检查` reporting across `bug-fix.md`, `testing.md`, and `tasks.md` template.
- 影响面: `openspec/methods/bug-fix.md`, `docs/engineering/testing.md`, `openspec/schemas/bizsim/templates/tasks.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: rule drift / template shape
- 选层理由: docs/template change; `openspec:check`, `verify:fast`, `doc-contract.spec.mjs`, and `openspec-flow.test.mjs` validate template parsing and doc invariants directly.
- 台阶: n/a
- 实际跑了什么: `node --import ./checks/test/preload.mjs --test tests/contracts/doc-contract.spec.mjs tests/checks/gates/openspec-flow.test.mjs` (99/99 pass); `pnpm openspec:check`; `pnpm verify:fast`
- 证据坐标: `openspec/methods/bug-fix.md` (Step 8), `docs/engineering/testing.md`, `openspec/schemas/bizsim/templates/tasks.md`
- 先红检查: `none: docs/method/template change (skip_specs)`
- 未执行的检查: full `pnpm test` (`--all`) and `pnpm verify` (pack-artifact/pack-install) deferred to final verification after the 3-change `defect-family-loop` sequence

## Deviation Register

- none
