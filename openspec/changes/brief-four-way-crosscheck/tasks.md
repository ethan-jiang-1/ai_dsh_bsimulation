# Tasks

## 1. v13 Brief Four-Way Cross-Check & `--sync-facts`

- [x] 1.1 Write RED tests in `tests/lib/gates/brief-v13-crosscheck.e2e.ts` (registered in `tests/lib/README.md`) covering all 4 cross-check dimensions (`basis.json`, `model.json`/`timeseries.json` with `effect_kind`, `panel/verdicts/*.json`, `pev/a` & `pev/c` verdicts + deferred `CRITICAL`/`MAJOR` findings), `bsim brief --sync-facts` (happy path + `v8`/`closed`/symlink refusals), and `v12` exemption.
- [x] 1.2 Extend `brief-core.ts` and `DECISION.template.json` with optional v13 link fields; implement `src/lib/brief-crosscheck.ts` (registered in `src/README.md`, re-exported from `brief.ts`); wire `crossCheck` into `gates/read-state.ts`, `gates/brief.ts`, and `--sync-facts` into `scripts/bsim/commands/brief.ts`; update `presets/lead/skills/synthesize/SKILL.md` (`<= 4,096 B`), `tests/helpers/brief.ts`, `docs/reference/extension-catalog.generated.md`, and `snapshots/surface/assembled.json`.

## 2. Issue `02` Boundary Verification & Independent Audit

- [x] 2.1 Real entry: `bsim brief <run> --sync-facts --write` syncs objective facts and renders cleanly; `bsim check <run> --gate brief` returns structured 4-way `crossCheck`.
- [x] 2.2 Falsifier: skipping any of the 4 cross-check dimensions or treating `delta` as base level turns `brief-v13-crosscheck.e2e.ts` red.
- [x] 2.3 Run `pnpm catalog:gen`, `pnpm build:pack`, `profile-smoke --record-surface`, full `pnpm test:spec`, `pnpm test:e2e`, `pnpm test:checks`, `pnpm probe:eval -- --self-check`, and `pnpm verify --strict-warnings` (32/32 PASS).
- [x] 2.4 Spawn independent read-only `research` subagent to audit committed Changes 2/3 and 3/3 (`subagent:44976157-5f8d-48fc-b72b-2fd0639b87b1` `VERDICT: APPROVED` after fixing comma-delta split in `what-if.ts` and unknown candidate PEV verdict fail-closed in `brief-crosscheck.ts`; Issue `02` `--close` waits for Checkpoint 2 `review: user`).

## Delivery Record

- 外部行为: Added v13 four-way `briefCrossCheck` (`basis.json`, `scenarios`, `panel`, `pev`) to `checkBrief`, optional machine-link fields on `DECISION.json` and `DECISION.template.json`, and locked atomic `bsim brief --sync-facts` (v9–v12 exempt); fixed comma-delta split in `what-if.ts` and unknown PEV verdict collapse in `brief-crosscheck.ts`.
- 影响面: `docs/reference/extension-catalog.generated.md`, `packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md`, `packages/bizsim-pack/scaffold/templates/run/assessment/DECISION.template.json`, `packages/bizsim-pack/scripts/bsim/commands/brief.ts`, `packages/bizsim-pack/src/README.md`, `packages/bizsim-pack/src/cockpit/projection.ts`, `packages/bizsim-pack/src/lib/brief-core.ts`, `packages/bizsim-pack/src/lib/brief-crosscheck.ts`, `packages/bizsim-pack/src/lib/brief.ts`, `packages/bizsim-pack/src/lib/gates/brief.ts`, `packages/bizsim-pack/src/lib/gates/read-state.ts`, `packages/bizsim-pack/src/lib/methods/what-if.ts`, `snapshots/session/lead-bsim-init/workspace.expected/runs/case-auth-test/assessment/DECISION.template.json`, `snapshots/surface/assembled.json`, `tests/cli/surface.e2e.ts`, `tests/contracts/cockpit-surface-parity.spec.ts`, `tests/contracts/template-skill-gate-conformance.spec.ts`, `tests/helpers/brief.ts`, `tests/helpers/bundle/advance.ts`, `tests/helpers/bundle/final.ts`, `tests/lib/README.md`, `tests/lib/gates/artifact-gates.spec.ts`, `tests/lib/gates/brief-v13-crosscheck.e2e.ts`, `tests/lib/gates/gates.spec.ts`, `tests/lib/gates/round1-artifact-grammar-gates.spec.ts`, `tests/lib/method/whatif-scenarios.e2e.ts`
- 验收面: L0, L1
- 证据等级: deterministic test
- 失败类: gate / schema / provenance / symlink-escape / prompt
- 选层理由: `brief-v13-crosscheck.e2e.ts` exercises real `bsim brief --sync-facts`, `bsim brief --write`, and `bsim check --gate brief` against all four ledgers without LLM or browser overhead.
- 台阶: 2
- 实际跑了什么: `pnpm catalog:gen` (PASS); `pnpm build:pack` (PASS); `npx tsx checks/release/profile-smoke.ts --record-surface` (profile/shared/standalone smoke PASS; `DECISION.template.json` 3,741 B <= 4,096 B, `synthesize/SKILL.md` 3,263 B <= 4,096 B); `pnpm test:spec` (187/187 files, 1892 cases PASS); `pnpm test:e2e` (72/73 files, 680/682 + synced `snapshot-scenarios.e2e.ts` 4/4 PASS); `pnpm test:checks` (119/119 files, 1021 cases PASS); `pnpm probe:eval -- --self-check` (26/26 slices, replay `dsh-web-replay` PASS); targeted re-run `npx vitest run tests/lib/method/whatif-scenarios.e2e.ts tests/lib/gates/brief-v13-crosscheck.e2e.ts` (2/2 files, 9/9 PASS); `pnpm verify --strict-warnings` (32/32 PASS, `runtime/reports/verify/2026-12-26T09-10-44-594Z.json`).
- 证据坐标: `runtime/logs/test-spec-v13-spine.log` (187/187), `runtime/logs/test-e2e-v13-spine.log` (72/73 + `snapshot-scenarios.e2e.ts` 4/4), `runtime/logs/test-checks-v13-spine.log` (119/119), `runtime/logs/eval-v13-spine.log` (26/26), `runtime/reports/verify/2026-12-26T09-10-44-594Z.json`, `subagent:44976157-5f8d-48fc-b72b-2fd0639b87b1`, `snapshots/surface/assembled.json`.
- 先红检查: `npx vitest run tests/lib/gates/brief-v13-crosscheck.e2e.ts` failed `4 failed (4)` before implementation (`unknown flag --sync-facts`, missing `crossCheck` dimension checks, `delta` check absent).
- 未执行的检查: `pnpm test:client:whole`, `pnpm test:page:dsh` (no client UI changes in this slice); live LLM trajectories (static carrier checks do not prove model adherence).
- 删除项: eliminates the unverified gap between `DECISION.json` claims and the four underlying case ledgers on `v13+` runs by replacing manual transcription with `bsim brief --sync-facts` and machine-checked `crossCheckBrief`.

## Deviation Register

- none: scoped directly to Change 3/3 of Issue `02`.
