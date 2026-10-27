# Tasks

## 1. Feedback path

- [x] 1.1 Add the `.bsim-doc` / terminal `.bsim-state` classifier and keep `none` waiting for the timeout.
- [x] 1.2 Preserve a dated `reports/<ISO>.json` for every probe run; keep failure reports.
- [x] 1.3 Add the e2e prerequisite preflight for dist, `--dsh-bin`, and an explicit Chrome path.
- [x] 1.4 Re-run the v9 page replay (document) and the legacy replay (refused).

## 2. Structure and tests

- [x] 2.1 Split `brief.mjs` into a facade plus core/readiness/render modules.
- [x] 2.2 Move `sectionBody`/`headerValue` into `md.mjs` and add boundary tests.
- [x] 2.3 Unify the CLI surface test under `tests/cli/`.
- [x] 2.4 Add the `src`, `tests/lib`, and `run-protocol` map guards plus the entry-doc budget.

## 3. Documentation and decisions

- [x] 3.1 Add `docs/design/15-run-protocol-map.md` and link it from 00-index, 50-run-state, and spec-trace.
- [x] 3.2 Clean the closed-program, 40/43, 0.1.0, D36/D43, and D50/D51 claims.
- [x] 3.3 Record D75 (capability boundaries follow behavior, not file size).

## 4. Delivery

- [x] 4.1 Commit the cleanup as `e641bda`.
- [x] 4.2 Re-run `pnpm verify` (13 gates) and `pnpm test` (583).
- [x] 4.3 Archive this change and close the card through `pnpm openspec:archive`.

## Delivery Record

- 外部行为: page replay rejects legacy/error states, retains dated reports, and
  fails before spawn on missing prerequisites; no BizSim product behavior change.
- 影响面: `probes/e2e/`, `brief*`/`md` refactors, tests, docs and D75; no spec or
  case/state/report schema change.
- 实际跑了什么: commit `e641bda`; `pnpm verify` 13 gates; `pnpm test` 583;
  coverage 95.35/81.21/95.59; v9 page replay `surface: document`; legacy replay
  `surface: state`; earlier real-model page turn (recorded in the review).
- 未执行的检查: T-004 clean single-session L4 rerun; fresh-clone Web client build;
  keyless browser DOM gate (deliberately out of scope).

## Deviation Register

none: the retrospective record is the declared shape, not a deviation; the
implementation commit predates the card by necessity and is named explicitly.
