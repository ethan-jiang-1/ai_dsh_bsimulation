# Tasks

## 1. Route refusals

- [x] 1.1 Red: `tests/lib/cockpit/routes-contract-hardening.spec.ts` (10 tests, one per card)
- [x] 1.2 Guard `/bizsim/projection` to GET/HEAD and answer `405 method-not-allowed` (BUG-643)
- [x] 1.3 Answer `state-unreadable` / `projection-unreadable` and log the real reason (BUG-644)
- [x] 1.4 Answer `unreadable-final` for a thrown FINAL read (BUG-645)
- [x] 1.5 Degrade an unreadable workspace into its own row; name a run set (BUG-646, BUG-647)
- [x] 1.6 Answer a portable `400 settings-unreadable` and log the detail (BUG-648)
- [x] 1.7 Refuse `mode=reset` with no live agent (BUG-649)
- [x] 1.8 Keep the intake body out of the response and manifest (BUG-650)
- [x] 1.9 Resolve a linked single run from a workspace value; refuse relative runs (BUG-651, BUG-652)
- [x] 1.10 Update `routes-adversarial.spec.ts` corrupt-settings expectation (500 → 400, portable)

## 2. CLI honesty

- [x] 2.1 Red: `tests/cli/commands-errors.spec.ts` :: status on a missing run names the run instead of a lock temp file
- [x] 2.2 `bsim status` names a missing run before taking the lock (BUG-653)
- [x] 2.3 Red: `tests/cli/commands-errors.spec.ts` :: every bsim command printed in the run playbook executes
- [x] 2.4 `runGate` accepts the documented `basis/sources` composite (BUG-654)

## 3. Sighting

- [x] 3.1 Real entry: a person opens the dev GUI, hits the routes with `curl`, and runs `bsim status` / `bsim check` on a real run; every symptom in the cards was observed there first
- [x] 3.2 Falsifier: revert `runFrom`'s absolute-only guard; the relative-run test goes red; restore it; the suite is green

## Delivery Record

- 外部行为: read routes answer coded, portable refusals; the documented `run=<workspace>` and `--gate a/b` forms work; a mixed cases batch keeps its readable rows.
- 影响面: `packages/bizsim-pack/src/cockpit/routes.ts`, `packages/bizsim-pack/src/cockpit/cases.ts`, `packages/bizsim-pack/src/host/workspace.ts`, `packages/bizsim-pack/src/lib/ingest.ts`, `packages/bizsim-pack/src/lib/check.ts`, `packages/bizsim-pack/src/lib/state.ts`, `checks/test/suite-census.json`, `tests/lib/cockpit/routes-contract-hardening.spec.ts`, `tests/lib/cockpit/routes-adversarial.spec.ts`, `tests/lib/cockpit/cockpit-cases.e2e.ts`, `tests/cli/commands-errors.spec.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: protocol drift (a client keyed on a status/code), persistence (manifest key set), CLI exit
- 选层理由: the route handlers are the lowest seam that sees the refusal shape; an in-process client mount would prove rendering but not the status/code/body contract, and a live browser probe is not repeatable enough for a gate.
- 台阶: 3 (in-process route + CLI command over real fixtures)
- 实际跑了什么: `pnpm typecheck`; `npx vitest run --config vitest.config.ts --project node tests/lib/cockpit/routes-contract-hardening.spec.ts tests/lib/cockpit/routes-adversarial.spec.ts tests/cli/commands-errors.spec.ts`; live `curl` re-probe of the dev GUI for projection methods, damaged state, cases batch, run-settings, session enter; `pnpm test:spec`; `pnpm verify:fast`
- 证据坐标: `tests/lib/cockpit/routes-contract-hardening.spec.ts` (10 tests), `tests/lib/cockpit/routes-adversarial.spec.ts` (19 tests), `tests/cli/commands-errors.spec.ts` (20 tests); live repros recorded in each bug card's `## 复现`
- 先红检查: reverse-applying the source diff makes each named test fail (see each card's `## 红绿证据`); `pnpm backlog:prove-red <card>` re-runs it per card
- 未执行的检查: `pnpm test:mutants` (no mutant baseline entry covers these routes); `pnpm test:client:whole` (no client source changed)

## Deviation Register

- none: the cluster landed in one change; no card was left unproven, no spec requirement was relaxed, and no `vendor/dsh/` file was touched.
