# Tasks

## 1. Red tests

- [x] 1.1 Fresh v8 `intake`: no `basis/BASIS.md`, `basis/basis.json`,
  `basis/sources.json`, `scenarios/SCENARIOS.md`, `scenarios/model.json`,
  `assessment/ASSESSMENT.md`, `assessment/DECISIONS.md`, `panel/RUBRIC.md`,
  `panel/brief.md`, or blank `research/`; L0/scaffolds/ledgers present.
- [x] 1.2 `structure` passes at v8 intake; phase matrix (intake → framed →
  basis → simulated → reviewed/candidates → validated → closed); quick/stress/
  decision exceptions; missing current-phase artifact fails.
- [x] 1.3 v7 (old and A1-era) keeps the 19-file list and old frame behavior.
- [x] 1.4 A blank real Basis/assessment still fails its content gate.
- [x] 1.5 v8 `frame` rejects `(H0 pending)`; a filled RUN question passes.
- [x] 1.6 `writeFrame`/`writePanel`/cockpit/lifecycle/list/run-record fixtures
  move to v8 and create only what they exercise.

## 2. Implementation

- [x] 2.1 `RUN_SCHEMA_VERSION = 8`.
- [x] 2.2 `init`: remove the 13 real artifacts and the Basis seed; keep L0,
  scaffolds, ledgers, and the atomic rename.
- [x] 2.3 `structure`: read state first; v7 old list; v8 phase/run-type
  required set; keep state/record/freeze/FINAL checks.
- [x] 2.4 `frame`: v8 `readQuestion` check.
- [x] 2.5 `navigation`: required-set helper or keep it in `structure`; no
  state-cycle.
- [x] 2.6 `checks/gates/workspace`: template list reflects the new set;
  `tests/helpers/run.mjs`: question/RUBRIC.

## 3. Docs and spec

- [x] 3.1 `run-protocol` delta (v8 init set, phase-aware structure, v7 branch).
- [x] 3.2 `docs/design/50`, `61-run-playbook`, `CONTEXT`, `spec-trace`,
  `decisions`; v8 boundary.
- [x] 3.3 No migration; v7 docs unchanged.

## 4. Evidence and close

- [x] 4.1 `pnpm verify`, `pnpm test`, `pnpm openspec:check`,
  `git diff --check`; v8 file-set snapshot; v7 fixture.
- [x] 4.2 Fill Delivery Record; archive; update the issue `落地关联`; scan
  triggers.

## Delivery Record

- 外部行为: A v8 `bsim init` creates 42 files (L0, intake GOAL, run-wide
  ledgers, scaffolds) and none of the 13 later-phase real artifacts; `structure`
  passes at intake and requires the current phase's set (quick vs long); the v8
  frame gate rejects a pending H0 question; v7 keeps the old 19-file list and
  old frame behavior; no migration.
- 影响面: `RUN_SCHEMA_VERSION`, `init`, `structure`, `frame`, the template tree
  (13 removed files), `checks/gates/workspace`, `tests/helpers/run.mjs`, run/
  record/list/artifact/lifecycle/cockpit tests, a new `tests/lib/on-demand.test.mjs`,
  and docs 50/61. 300 keyless tests pass; `pnpm verify` 9/9;
  `pnpm openspec:check` PASS.
- 实际跑了什么: `pnpm test` (300/300), `pnpm verify` (9/9), `pnpm openspec:check`,
  a fresh v8 init (`42` files; `structure` PASS; Basis/scenario/assessment/panel
  absent), a v7 legacy fixture (`19`-file list), a long-run panel/PEV missing
  test, and a blank-Basis content-gate test.
- 未执行的检查: no v7-to-v8 migration (intentionally unsupported); no cockpit/UI
  change; no model behavior claimed.

## Deviation Register

- The v8 structure gate does not require `work/` or `red-team`: v7 never
  required them, and the issue says no new content requirement. Basis: the
  content gates and skills own the evidence; landing: this change's design and
  the issue's on-demand section. Barely a deviation, recorded for the record.
