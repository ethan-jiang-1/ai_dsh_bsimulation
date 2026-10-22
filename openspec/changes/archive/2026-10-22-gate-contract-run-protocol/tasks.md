# Tasks

## 1. Red tests

- [x] 1.1 `tests/cli.test.mjs`: `candidate_disposition` at `intake` exits 2,
  appends no row; a `closed` decision exits 2 and keeps the status
- [x] 1.2 `tests/lib/artifact-gates.test.mjs`: a FINAL seeded with an
  intake-recorded disposition still fails the final gate
- [x] 1.3 `tests/lib/run.test.mjs`: `checkPev` rejects a comment-only
  `validation_verdict: pass` and fails closed on an unreadable `state.json`
- [x] 1.4 `tests/lib/publish.test.mjs`: publish accepts a valid `present` event
  through a symlinked run directory (realpath on both sides)
- [x] 1.5 `tests/cli.test.mjs`: the trace gate rejects a failed last turn and a
  missing `session.cwd` (the spec proof)

## 2. Implementation

- [x] 2.1 `src/lib/ledger.mjs`: phase guard for `candidate_disposition` and
  `closed`; `hasDecisionTypeAt` reads the recorded `node`
- [x] 2.2 `src/lib/gates/final.mjs`, `src/lib/gates/structure.mjs`: accept only
  a disposition row recorded at `reviewed` or `validated`
- [x] 2.3 `src/lib/gates/pev.mjs`: anchored verdict line; fail closed on an
  unreadable state
- [x] 2.4 `src/lib/publish.mjs`: realpath both sides of the present path

## 3. Docs and close

- [x] 3.1 `openspec/specs/run-protocol/spec.md`: H2 phase/closed terminality and
  trace-gate provenance (delta applied at archive)
- [x] 3.2 `docs/spec-trace.md`: one proof row per new requirement
- [x] 3.3 `docs/design/50-run-state.md`, `docs/design/70-feedback-and-traces.md`,
  `docs/decisions.md`: H2 phase, trace owner, D14/D15
- [x] 3.4 run `pnpm verify`, `pnpm test`, `pnpm openspec:check`; archive and
  update the residual card to 1/2

## Delivery Record

- 外部行为: `candidate_disposition` is accepted only at `reviewed`/`validated`;
  a closed run rejects every new decision; final/structure accept only a row
  recorded at the review route; PEV requires an anchored `validation_verdict:
  pass` line and fails closed on unreadable state; publish resolves symlinked
  present paths; the trace-gate provenance rule is now in run-protocol.
- 影响面: `src/lib/ledger.mjs`, `src/lib/gates/{final,structure,pev}.mjs`,
  `src/lib/publish.mjs`, `openspec/specs/run-protocol/spec.md`,
  `docs/spec-trace.md`, `docs/design/{50,70}`, `docs/decisions.md`,
  workspace `AGENTS.md`, `tests/cli.test.mjs`, `tests/lib/{run,publish,artifact-gates}.test.mjs`,
  `tests/contracts/module-surface.test.mjs`.
- 实际跑了什么: `pnpm test` green 196/196 after the implementation;
  `node checks/verify/openspec.mjs` PASS; `pnpm verify` PASS (9 gates);
  `pnpm test:coverage` measured 95.70/85.82/97.74 before this change, and the
  new tests are included in the 196 count. No separate red-first run was
  captured (see Deviation Register).
- 未执行的检查: no model/Web page run; this is a protocol change, and the
  existing e2e evidence is unchanged. No live-run repair was attempted.

## Deviation Register

- red-first evidence: the tests were written with the implementation, so the
  red run was not captured as a standalone command. Basis: the new assertions
  fail on the old behavior by construction (intake disposition accepted,
  comment pass accepted, symlink path rejected). Landing: this record; the
  green suite is the evidence for the fixed behavior.
