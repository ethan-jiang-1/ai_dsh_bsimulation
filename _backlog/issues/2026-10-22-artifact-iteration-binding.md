# Issue: Bind assessment, candidate, and PEV evidence to the iteration

> 立卡: 2026-10-22 | 状态: 已结 | 类型: Feature | 毕业门: 已过 | 可关闭: 否

## 问题与期望结果

The old Harness bound every assessment, candidate, and PEV verdict to the
material iteration and effective-context digest it was built from; PEV selected
the active candidate, not every candidate directory. The current run has
`state.iteration` but never increments it, and ASSESSMENT/CANDIDATE/PEV files
carry no source iteration or Basis digest. A rerun leaves old evidence looking
current; the PEV gate walks every `candidates/*/pev/c` lane and ignores
`active_candidate`, so a stale failing lane can block close and an unselected
passing lane can satisfy it.

Expected: each evidence artifact names the iteration and Basis digest it used;
the assessment/PEV gates compare those fields to state; PEV inspects only the
active candidate; a stale artifact fails with a precise error; the candidate
decision options are finite and match the existing deliver vocabulary.

## 当前情况

- `packages/bizsim-pack/src/lib/state.mjs` initializes `iteration: 0`; no command
  increments it. `bsim status` prints it.
- `packages/bizsim-pack/workspace/templates/run/assessment/ASSESSMENT.md` has no
  source iteration/digest header.
- `packages/bizsim-pack/workspace/templates/run/candidates/CANDIDATE.template.md`
  has no source iteration/digest header.
- `packages/bizsim-pack/workspace/templates/run/pev/a/PLAN.template.md` has
  `- iteration: <n>` but no `plan_digest`/`source_basis_digest`; the PEV-C
  templates under `candidates/PEV-C/` mirror it.
- `packages/bizsim-pack/src/lib/gates/pev.mjs` iterates every candidate lane
  (`candidates/*/pev/c`) and never reads `state.active_candidate`; it checks the
  newest iteration’s `validation_verdict`, not that PLAN and VALIDATE describe
  the same artifact.
- `packages/bizsim-pack/src/lib/ledger.mjs` accepts free-text `--option` for
  `candidate_selection`/`candidate_disposition`; a typo or a `reject` is not
  distinguished by the gate.
- The old evidence is
  `<old-harness>/ops/ASSESSMENT_GENERATION_PROTOCOL.md`
  (`source_context_digest`, `material_iteration`), `playbook/candidate-workflow.md`
  (source binding), and `playbook/pev-adoption.md` (active candidate + latest
  matching verdict).
- The archived blueprint §1.1 retained D-ID/FINAL provenance and candidate
  minimum; it did not retain a candidate state machine, so this issue should not
  invent one.

## 决议

**Every evidence artifact carries `source_iteration` and the digest it was built
from; PEV follows `state.active_candidate`; candidate options are finite and use
the existing `adopt|revise|alternative|reject` vocabulary.** One
`run-protocol` change.

Decisions:

- **Assessment header:** `assessment/ASSESSMENT.md` carries
  `source_iteration` and `source_basis_digest`.
- **Candidate header:** `candidates/C*/PLAN.md` carries `source_iteration` and
  `source_basis_digest`; `CANDIDATE.template.md` shows them.
- **PEV-A:** `pev/a/iter-<n>/PLAN.md` and `VALIDATE.md` carry
  `source_iteration` and `source_basis_digest` (the assessment it validates).
- **PEV-C:** `candidates/C*/pev/c/iter-<n>/PLAN.md` and `VALIDATE.md` carry
  `source_iteration` and `plan_digest` (the candidate PLAN it validates).
- **`plan_digest`:** SHA-256 of `candidates/<id>/PLAN.md`; add a `planDigest`
  helper to `digest.mjs`. A changed PLAN needs a new PEV-C iteration.
- **Active candidate:** the PEV gate selects only
  `candidates/<state.active_candidate>/pev/c`; a non-active lane is reported as
  `superseded` and cannot block or satisfy. If `active_candidate` is null at
  `candidates`, the gate fails with “select a candidate first”; no candidate
  state file.
- **Finite options:**
  - `candidate_selection`: `select | build_alternatives | revise` (at
    `reviewed`). `close`/`stop` is the `review_route` (I3), not a candidate
    selection; do not duplicate it.
  - `candidate_disposition`: `adopt | revise | alternative | reject` (at
    `reviewed`/`validated`), matching
    `presets/lead/skills/deliver/SKILL.md`.
  - An unknown option fails without a row; `--candidate C9` must resolve to a
    `candidates/C9/` directory; a disposition must name the active candidate.
- **Rerun:** I4 only makes staleness visible. I8 owns `bsim rerun` and the
  archive; do not add the command here.
- **No candidate state machine:** `active_candidate` + the directory is enough
  for one run. A state machine is only justified when two candidates share a
  parent and can be revised independently; not now.

## 方案与取舍

- Do not add a candidate state file. `active_candidate` + a directory is enough
  for one run; a real candidate state machine is only needed when two candidates
  share a parent and can be revised independently.
- Reuse `basis_digest` as the evidence digest; a separate context digest is
  premature until the source ledger and human control path land.
- PEV-A and PEV-C bind different things: PEV-A validates the assessment against
  the Basis; PEV-C validates a candidate against its PLAN. Using one field for
  both would let a candidate verdict satisfy an assessment check.
- The option vocabulary is not invented here: `deliver` already uses
  `adopt|revise|alternative|reject`; the ledger validates that set instead of
  free text.
- A stale artifact must fail, not silently re-bind; the error names the expected
  and actual iteration/digest.

## 未决问题

None blocking. The change design owns the exact header syntax (`- key: value`
lines) and the `planDigest` error text. I8 adds `rerun`; I4 does not.

## 下一步

One `run-protocol` change. Red tests first:

- an ASSESSMENT with `source_iteration` different from state fails;
- a CANDIDATE with a stale `source_basis_digest` fails;
- a PEV-A PLAN/VALIDATE with a stale `source_basis_digest` fails;
- a PEV-C PLAN/VALIDATE whose `plan_digest` does not match the current PLAN
  fails;
- a PEV lane for a non-active candidate is ignored; the active lane is checked;
  no active candidate at `candidates` fails;
- a `candidate_selection`/`candidate_disposition` with an unknown option fails
  without a row;
- a decision `--candidate C9` where C9 does not exist fails; a disposition for a
  non-active candidate fails.

Update the skills/templates: `simulate` (headers, active candidate, PEV-A/C),
`pev-validate` (header fields), `deliver` (finite disposition options),
`ASSESSMENT.md`, `CANDIDATE.template.md`, `pev/a/*`, `candidates/PEV-C/*`.

## 验收标准

- ASSESSMENT and CANDIDATE name `source_iteration` and `source_basis_digest`; a
  mismatch fails the assessment/PEV gate with expected and actual values.
- PEV-A names `source_iteration` + `source_basis_digest`; PEV-C names
  `source_iteration` + `plan_digest`; a mismatch fails.
- The PEV gate checks only the active candidate lane; a superseded lane cannot
  block or satisfy the run; no active candidate fails with a clear message.
- `candidate_selection` and `candidate_disposition` accept only finite options;
  an unknown option or a missing/non-active candidate fails without a row.
- The disposition vocabulary matches `deliver`; no second enum.
- No candidate state file; `state.json` remains the only mutable state.
- `pnpm verify`, `pnpm test`, `pnpm openspec:check` green; negative tests cover
  each rule.

## 依赖与顺序

- Depends on: I3 (the `basis_digest` is authorized and stable; the review route
  records the H1 choice).
- Unlocks: I5 (the D-ID status and FINAL outcome need the current iteration and
  disposition options), I7 (the plan gate uses the active candidate and
  `plan_digest`), I8 (rerun increments the iteration that these headers read).
- Must precede I8. A rerun command before this issue would increment a number no
  artifact reads.
- See [sequencing](../research/programs/bizsim-harness-gap/sequencing.md) §2–§4.

## Change map

- change_count: 1
- changes: 2026-10-22-artifact-iteration-binding
- why_this_many: one source-binding contract across assessment, candidate, PEV,
  and decision options; they share the same iteration/digest seam
- not_split_because: a PEV active-candidate check without source fields still
  cannot tell whether the verdict is current; source fields without PEV selection
  still validate the wrong lane
- landing_order: 1/1 (after I3)

## 落地关联

- change: `2026-10-22-artifact-iteration-binding` (archived 2026-10-22)
