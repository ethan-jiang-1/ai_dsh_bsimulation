# Tasks

## 1. Red tests

- [x] 1.1 `tests/lib/run/state.e2e.mjs` :: `a parked advance refuses a run that moved while it waited`
- [x] 1.2 `tests/lib/run/failure-rerun.e2e.mjs` :: `a material rerun starts a fresh comparison round`
- [x] 1.3 `tests/lib/run/comparison-set.e2e.mjs` :: `a single selection cannot replace a confirmed set`

## 2. Implementation

- [x] 2.1 `state.mjs`: `mutateState` accepts `expect`/`staleMessage` and refuses before writing
- [x] 2.2 `lifecycle.mjs`: `advance` expects the phase/revision it read
- [x] 2.3 `rerun.mjs`: archive `decisions/` with the iteration and reset `comparison_round`
- [x] 2.4 `decisions.mjs`: no change (the live ledger is the set's only source)
- [x] 2.5 `ledger.mjs`: a single selection outside a confirmed set is refused

## 3. Sighting

- [x] 3.1 Real entry: the parked advance, the rerun, and the stray selection run through the CLI
- [x] 3.2 Falsifier: restore any one guard; its named regression goes red

## 4. Landing

- [x] 4.1 `pnpm test:census`
- [x] 4.2 `pnpm backlog:prove-red` for BUG-165/166/167
- [x] 4.3 `pnpm test:spec`, `pnpm test:e2e`, `pnpm export-dist` re-cut, `pnpm verify:fast`

## Delivery Record

- 外部行为: an advance that decided its target from an earlier snapshot refuses when the run moved before the write and leaves the newer state untouched (`run moved while the advance was parked`); a rerun archives the iteration's ledger with the other evidence and starts at `comparison_round: 0`, so the old set cannot arm the candidate route; and a single `candidate_selection` outside a confirmed set is refused without appending a row.
- 影响面: `packages/bizsim-pack/src/lib/state.mjs`, `packages/bizsim-pack/src/lib/ledger.mjs`, `packages/bizsim-pack/src/lib/publish.mjs`, `packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs`, `packages/bizsim-pack/scripts/bsim/commands/rerun.mjs`, `tests/lib/run/state.e2e.mjs`, `tests/lib/run/failure-rerun.e2e.mjs`, `tests/lib/run/comparison-set.e2e.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the three tests run by name against the pre-fix code (all red: the parked advance committed `basis`, the rerun kept `comparison_round: 1`, the stray selection appended a row) and after (all green); `pnpm test:spec` (77 files), `pnpm test:e2e` (47 files), `pnpm test:census` (175 suites); `pnpm export-dist` re-cut; `pnpm verify:fast`; `pnpm backlog:prove-red` for BUG-165/166/167.
- 证据坐标: `tests/lib/run/state.e2e.mjs` :: `a parked advance refuses a run that moved while it waited`; `tests/lib/run/failure-rerun.e2e.mjs` :: `a material rerun starts a fresh comparison round`; `tests/lib/run/comparison-set.e2e.mjs` :: `a single selection cannot replace a confirmed set`.
- 先红检查: before the fix the parked advance exited 0 and wrote `phase=basis` over the committed `simulated`; the rerun left `comparison_round: 1` and the old set readable; a `--candidate C9` selection exited 0 and appended a second select row.
- 未执行的检查: full `pnpm verify` (including `pack-install`) at the branch close; no L1-L4 face (run protocol).

## Review and corrections

The independent review found (1) a refused advance still rewrote CURRENT from its stale snapshot and `publish` shared the same unguarded read-then-write; (2) the delta dropped key PEV wording and duplicated a scenario heading; (3) the rerun regression did not assert the PEV gate. All fixed: the refusal repairs CURRENT from the winning state, `publish` passes the same expectation, the delta restores the wording under the shape budget, and the rerun test asserts the gate no longer reads the archived round. The 165 test also asserts CURRENT and uses wider timing margins.

## Deviation Register

- deviation: the rerun archives `decisions/` with the iteration instead of scoping `comparisonSet` by the round; a single selection records no round, so the ledger is the set's only honest source. The 165 regression uses a helper process to hold the case lock deterministically.
