# Tasks

## 1. RED test & fixture alignment

- [x] 1.1 Add fixture-truth test in `tests/checks/eval/eval-organic-and-explain.test.ts` asserting `organic-neg-control-plain-summary` names `input/BP.md`, omits `draft deck`, and keeps `legacy` (`29`) + `PINNED_LEGACY_SHA` unchanged; observe RED before editing `case.json`.
- [x] 1.2 Edit only `prompt` (line 10) of `probes/eval/cases-organic/organic-neg-control-plain-summary/case.json` to name `input/BP.md`; update Issue 3 AC1.

## 2. Sighting & closeout

- [x] 2.1 Run `env -u CI pnpm exec vitest run --config vitest.config.ts tests/checks/eval/eval-organic-and-explain.test.ts`, `env -u CI pnpm probe:eval -- --self-check`, and `env -u CI pnpm probe:eval -- --track organic --self-check`.
- [x] 2.2 Complete fresh-context dual-axis subagent review, run `env -u CI BSIM_TEST_WORKERS=2 pnpm verify:closeout`, and archive without `--issue` (Issue 3 stays `待落地` for Change 2/2 `lead-deep-typed-tools-zero-bash-loop`).

## Delivery Record

- 外部行为: 对齐 `organic-neg-control-plain-summary` 评测夹具 `prompt` 与实际提供的 `input/BP.md`，不再诱导查找不存在的 `draft deck`；`legacy` 29 条与 `PINNED_LEGACY_SHA` 保持字节不变。
- 影响面: `probes/eval/cases-organic/organic-neg-control-plain-summary/case.json`, `tests/checks/eval/eval-organic-and-explain.test.ts`, `_backlog/issues/2026-12-29-round4-lead-deep-typed-tools.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: eval-fixture-mismatch / legacy-sha-drift
- 选层理由: 改动面仅在 `probes/eval/cases-organic/` 夹具文本，最小真实可观察层是 `tests/checks/eval/eval-organic-and-explain.test.ts` 与 `pnpm probe:eval -- --self-check`（legacy + organic）。
- 台阶: n/a
- 实际跑了什么: `env -u CI pnpm exec vitest run --config vitest.config.ts tests/checks/eval/eval-organic-and-explain.test.ts` (11/11); `env -u CI pnpm probe:eval -- --self-check` (PASS, legacy 29 slices, `evalSetSha=84ffbc3ae624`); `env -u CI pnpm probe:eval -- --track organic --self-check` (PASS, organic 7 slices, `evalSetSha=b20af0dc83c7`); `env -u CI BSIM_TEST_WORKERS=2 pnpm verify:closeout` (full profile: `verify --strict-warnings` 32/32 + `test` 400/400 files, 3,823/3,823 passed: checks=125 spec=197 e2e=77 entry=1)
- 证据坐标: `tests/checks/eval/eval-organic-and-explain.test.ts`, `probes/eval/cases-organic/organic-neg-control-plain-summary/case.json`
- 先红检查: `env -u CI pnpm exec vitest run --config vitest.config.ts tests/checks/eval/eval-organic-and-explain.test.ts` failed RED before editing `case.json` (1 failed | 10 passed: `organic-neg-control-plain-summary prompt names input/BP.md and leaves legacy SHA pinned` — received `"I just dropped our draft deck in the workspace..."`, did not match `/input\/BP\.md/`)
- 未执行的检查: `live credentialed model eval (pnpm probe:eval -- --track organic --repeat 3): BLOCKED — DEEPSEEK_API_KEY / DSH_API_KEY unset (R-054)`
- 删除项: removed the misleading `"draft deck in the workspace"` fixture wording from `organic-neg-control-plain-summary/case.json`

## Deviation Register

- none: scoped strictly to Issue 3 AC1 per Change map (1/2).
