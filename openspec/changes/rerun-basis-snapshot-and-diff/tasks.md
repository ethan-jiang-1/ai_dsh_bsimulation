# Tasks

## 1. Rerun Basis Snapshot, `bsim diff`, `sources` `bp_only` & Subagent Skill Language

- [x] 1.1 Add RED tests in `tests/lib/run/round2-rerun-transaction.spec.ts`, `tests/lib/run/failure-rerun.e2e.ts`, `tests/lib/gates/sources.spec.ts`, and `tests/cli/surface.e2e.ts` and confirm RED.
- [x] 1.2 Implement `snapshotFiles` in `src/lib/write.ts` + `commands/rerun.ts`, `src/lib/iteration-diff.ts` + `commands/diff.ts` + `cli-main.ts` + `scripts/bsim/README.md` + `src/README.md`, `v14+` `bp_only` URL refusal in `gates/sources.ts`, 1-line delivery-language rule in `panel-review/SKILL.md` & `pev-validate/SKILL.md`, and audit fixes in `src/lib/posture.ts` & `src/lib/gate-hints.ts`.
- [x] 1.3 Rebuild, regenerate `docs/reference/extension-catalog.generated.md`, re-record `snapshots/surface/assembled.json`, run targeted suites, `pnpm test:spec`, `pnpm test:e2e`, `pnpm verify --strict-warnings`, `pnpm probe:eval -- --self-check`, and consolidated read-only `research` subagent audit covering Changes 1–3.

## 2. Sighting

- [x] 2.1 Real entry: `bsim rerun`, `bsim diff`, and `bsim check --gate sources`.
- [x] 2.2 Falsifier: hostile `present.invalidated.json` directory during rerun rolls back `history/iter-<n>/basis/`; symlinked `basis/basis.json` fails before move; `v14` `bp_only` with `kind: 'url'` fails `sources`; missing `value` column, blank/bare `TBD` `evidence`, and intra-case symlink on `frame/GOAL.md` fail `readEvidencePosture`.

## Delivery Record

- 外部行为: `bsim rerun` atomically snapshots `basis/{basis,sources}.json` into `history/iter-<n>/basis/` with rollback; new read-only `bsim diff <run> [--from <n>] [--to <n>] [--json]` reports basis/metric/panel/decision changes across iterations; `v14+` `bsim check --gate sources` rejects `kind: url` under `bp_only` and fails closed on corrupt/symlinked/missing-`value`-column `frame/GOAL.md` (`readEvidencePosture`); `gate-hints.ts` imports `COVERAGE_REQUIREMENTS`/`COVERAGE_STATES` from `gates/sources.ts`; `panel-review` and `pev-validate` skills reinforce case delivery language (`zh`/`en`).
- 影响面: `packages/bizsim-pack/src/lib/write.ts`, `packages/bizsim-pack/src/lib/iteration-diff.ts`, `packages/bizsim-pack/src/lib/gates/sources.ts`, `packages/bizsim-pack/src/lib/posture.ts`, `packages/bizsim-pack/src/lib/gate-hints.ts`, `packages/bizsim-pack/scripts/bsim/commands/rerun.ts`, `packages/bizsim-pack/scripts/bsim/commands/diff.ts`, `packages/bizsim-pack/scripts/bsim/cli-main.ts`, `packages/bizsim-pack/scripts/bsim/README.md`, `packages/bizsim-pack/src/README.md`, `packages/bizsim-pack/presets/panelist/skills/panel-review/SKILL.md`, `packages/bizsim-pack/presets/validator/skills/pev-validate/SKILL.md`, `docs/reference/extension-catalog.generated.md`, `snapshots/surface/assembled.json`, `tests/lib/run/round2-rerun-transaction.spec.ts`, `tests/lib/run/failure-rerun.e2e.ts`, `tests/lib/run/posture.spec.ts`, `tests/lib/gates/sources.spec.ts`, `tests/lib/method/research.e2e.ts`, `tests/cli/adversarial-matrix.e2e.ts`, `tests/cli/surface.e2e.ts`
- 验收面: L0, L3
- 证据等级: deterministic test
- 失败类: lost basis history / partial rerun rollback / `bp_only` URL leak / posture fail-open / shadow enum / subagent English drift
- 选层理由: in-process Vitest (`round2-rerun-transaction`, `sources`, `posture`) + CLI e2e (`failure-rerun`, `surface`, `adversarial-matrix`, `research`) test the real rerun transaction, CLI verb, posture reader, and gate directly
- 台阶: 2
- 实际跑了什么: `BSIM_TEST_WORKERS=5 pnpm test:spec` (188/189 PASS, 1909/1910; regenerated `docs/reference/extension-catalog.generated.md` via `pnpm catalog:gen` -> `tests/contracts/extension-catalog.spec.ts` 4/4 PASS); `BSIM_TEST_WORKERS=5 pnpm test:e2e` (72/74 PASS, 682/688; fixed `adversarial-matrix.e2e.ts` `diff` vector & `research.e2e.ts` `public_research` fixture -> 2/2, 22/22 PASS); targeted post-audit fix check `posture.spec.ts` + `sources.spec.ts` + `egress.spec.ts` + `host-typed-tools.spec.ts` + `research.e2e.ts` (5/5, 96/96 PASS); `pnpm probe:eval -- --self-check` (PASS, 18s); `pnpm verify --strict-warnings` (32/32 PASS)
- 证据坐标: `runtime/logs/change3-spec.log`, `runtime/logs/change3-e2e.log`, `runtime/logs/change3-eval.log`, `runtime/logs/change3-verify.log`, `snapshots/surface/assembled.json`
- 先红检查: confirmed 6/6 RED failures before implementation across `round2-rerun-transaction.spec.ts`, `failure-rerun.e2e.ts`, `sources.spec.ts`, and `surface.e2e.ts`, plus audit-identified `readEvidencePosture()` fail-open repros (missing `value` column, blank cell, bare `TBD`, intra-case symlink)
- 未执行的检查: `pnpm test:checks`, `pnpm test:client:whole`, `pnpm test:page:dsh`, `pnpm test:mutants` (no client UI behavior edits in this slice; deferred to Issue 05/06 & CI), live LLM turns
- 删除项: 无可删项（本片补齐 `rerun` 原子 `basis/` 快照、只读 `bsim diff`、`v14+` `sources` `bp_only` 拒绝、posture fail-closed 加固与子代理语言强化，同时消除 `gate-hints.ts` 中 1 处重复覆盖率枚举字面量）。

## Deviation Register

- audit-fixes: consolidated read-only `research` audit caught `readEvidencePosture()` failing open on missing `value` column / blank `evidence` / intra-case symlink and 1 hardcoded coverage enum in `gate-hints.ts`; fixed inline with regression tests before closing Issue `04`.
