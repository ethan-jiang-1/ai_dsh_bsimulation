# Tasks

## 1. The oracle re-derives from its generator

- [x] 1.1 Red at HEAD: `pnpm exec vitest run --config vitest.config.ts --project node tests/evidence/snapshot-scenarios.e2e.ts` fails 2 of 4 with
  `the control starts green` and the `reference/OPERATIONS.md` research paragraph
  diff. The permanent regression already exists; it was red, not written for this fix.
- [x] 1.2 Re-project `workspace.expected/runs/case-auth-test/reference/OPERATIONS.md`
  from `packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md` (the
  byte copy `bsim init` lands into the case the scenario harvests).
- [x] 1.3 Route a `packages/bizsim-pack/scaffold/**` push to the evidence lane:
  `test:evidence` in `package.json`, `SCAFFOLD_PATH` + `PACK_SCAFFOLD_COMMANDS` in
  `tools/dev/pre-push.ts`, and two router cases (scaffold adds the lane, `src/` does not).

## 2. Sighting

- [x] 2.1 Real entry: a maintainer runs `pnpm test` on this tree and the
  `lead-bsim-init` scenario replays keylessly to a green assertion; a maintainer
  edits a scaffold template and `selectPrePushPlan` returns the pack lane with
  `test:evidence` (recorded in the router case, which asserts the returned command list).
- [x] 2.2 Falsifier: reverting the oracle copy to the stale paragraph makes the
  scenario test fail on `the control starts green`; removing the `SCAFFOLD_PATH`
  branch makes `a scaffold template move replays the recorded-session oracles`
  fail with `the scaffold lane must replay the oracles it just invalidated`.

## Delivery Record

- 外部行为: `pnpm test` is green again on the tree, and the one pack input whose
  committed copy lives in an oracle (the scaffold shell) now triggers the lane
  that replays it on push.
- 影响面: `snapshots/session/lead-bsim-init/workspace.expected/runs/case-auth-test/reference/OPERATIONS.md`,
  `tools/dev/pre-push.ts`, `package.json`, `tests/checks/dev/pre-push.test.ts`.
- 验收面: L0
- 证据等级: deterministic test
- 失败类: rule drift — a path-scoped proof lane that no longer observes a generator's committed copies.
- 选层理由: the failure only exists after a real Loader boot copies the scaffold
  into a case, so `.e2e` (keyless replay over the committed fixture) is the
  lowest rung that sees it; `.spec` can read the two files but cannot produce the
  harvested tree, and the gate matrix cannot boot the driver without becoming a test lane.
- 台阶: n/a (no model-visible prompt surface moved)
- 实际跑了什么:
  - `pnpm exec vitest run --config vitest.config.ts --project node tests/evidence/snapshot-scenarios.e2e.ts` → RED before (2 failed / 4), GREEN after (4 passed)
  - `pnpm test:evidence` → 7 files, 23 tests passed
  - `pnpm exec vitest run --config vitest.config.ts --project node tests/checks/dev/pre-push.test.ts` → 14 passed; and 1 failed with the fix stashed (the new case)
  - `pnpm test` → 303 files / 2848 tests passed (e2e 59, spec 142, checks 101, entry 1)
  - `pnpm verify --strict-warnings` → PASS (32 gates, `pack-artifact` + `pack-install` included)
  - `pnpm openspec:check` → PASS
- 证据坐标: `tests/evidence/snapshot-scenarios.e2e.ts :: lead-bsim-init: replays keylessly and satisfies its manifest`;
  `tests/checks/dev/pre-push.test.ts :: a scaffold template move replays the recorded-session oracles`
- 先红检查: the red existed before the fix and named the contract (`the control starts green`), not a missing module or a broken fixture.
- 未执行的检查: `pnpm verify:ci` (`--full` matrix: coverage + mutants) — CI/release own it; the touched paths are a snapshot, a hook router, and one script.

## Deviation Register

- none: the push-lane route is the class fix, not a drive-by — `tools/dev/pre-push.ts` is the documented owner of "which local proof runs on push", and the obligation it deletes is "every scaffold editor must remember to re-project the oracles".
