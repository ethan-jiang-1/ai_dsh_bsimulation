# Tasks

## 1. Red tests

- [x] 1.1 `tests/lib/iteration-binding.test.mjs`: a stale ASSESSMENT
  iteration/digest fails the assessment gate; a valid one passes.
- [x] 1.2 PEV-A stale basis digest fails; PEV-C stale `plan_digest` fails; a
  non-active candidate lane is ignored; the active lane is checked; no active
  candidate at candidates fails.
- [x] 1.3 `candidate_selection`/`candidate_disposition` finite options; a
  missing candidate directory and a non-active disposition fail without a row;
  a non-candidate run records `none`.

## 2. Implementation

- [x] 2.1 `state.mjs`: v4.
- [x] 2.2 `digest.mjs`: `planDigest`.
- [x] 2.3 `ledger.mjs`: candidate options/phases, candidate-directory check,
  active-candidate disposition, non-candidate `none`.
- [x] 2.4 `gates/assessment.mjs`: v4 header check when the Basis digest is set.
- [x] 2.5 `gates/pev.mjs`: active lane, PEV-A/C headers, candidate PLAN header.
- [x] 2.6 Templates: ASSESSMENT, CANDIDATE, PEV-A/C PLAN/VALIDATE.
- [x] 2.7 Skills/helpers: synthesize/simulate/pev-validate/deliver; the test
  helper syncs headers and creates a candidate before selection.

## 3. Docs

- [x] 3.1 `docs/design/50`, `docs/guides/61`, `workspace/AGENTS.md`,
  `workspace/NODES.md`, `docs/decisions.md` (D22).
- [x] 3.2 `docs/spec-trace.md`: rows after the archive.

## Delivery Record

- 外部行为: v4+ ASSESSMENT and the active candidate PLAN carry
  `source_iteration`/`source_basis_digest`; PEV-A carries the same, PEV-C carries
  `source_iteration`/`plan_digest`; a mismatch fails. PEV checks only
  `pev/a` + the active candidate lane; a non-active lane is superseded. Candidate
  options are finite; `select` needs a directory; a `decision_review` disposition
  uses the active candidate; a non-candidate run records `none`.
- 影响面: assessment/pev gates, digest, ledger, state (v4), templates, skills,
  docs, tests. v0–v3 runs skip the new header/selection checks; no migration.
- 实际跑了什么: `pnpm test` — 243 pass, 0 fail; `pnpm verify` — 9/9 PASS;
  `pnpm openspec:check` — PASS; the iteration-binding tests cover the stale,
  wrong-lane, stale-plan, missing-active, and option cases.
- 未执行的检查: no live run/migration; no model/Web session; the prose quality of
  the evidence is a human/validator judgment.

## Deviation Register

- A non-candidate run (`quick_review`/`stress_test`) records a disposition with
  `none`; requiring `active_candidate` for every disposition would break the H2
  checkpoint on runs that have no candidate. Recorded in the spec/design.
- The header checks run only when `basis_digest` is set (after `simulated`), so a
  pre-simulation unit check does not demand a digest it cannot have.
- The candidate PLAN header is checked by the PEV gate (not a new gate), keeping
  the gate matrix unchanged.
