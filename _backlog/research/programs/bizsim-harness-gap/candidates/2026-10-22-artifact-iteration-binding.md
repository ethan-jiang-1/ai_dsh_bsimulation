# Issue: Bind assessment, candidate, and PEV evidence to the iteration

> Research candidate (2026-10-23). Not an issue yet; see the
> [program README](../README.md). Promote with `git mv` after review.

> 立卡: 2026-10-22 | 状态: 推敲中 | 类型: Feature | 毕业门: 未过 | 可关闭: 否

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
active candidate; a stale artifact fails with a precise error.

## 当前情况

- `packages/bizsim-pack/src/lib/state.mjs` initializes `iteration: 0`; no command
  increments it. `bsim status` prints it.
- `packages/bizsim-pack/workspace/templates/run/assessment/ASSESSMENT.md` has no
  source iteration/digest header.
- `packages/bizsim-pack/workspace/templates/run/candidates/CANDIDATE.template.md`
  has no source iteration/digest header.
- `packages/bizsim-pack/src/lib/gates/pev.mjs` iterates every candidate lane
  (`candidates/*/pev/c`) and never reads `state.active_candidate`; it checks the
  newest iteration's `validation_verdict`, not that PLAN and VALIDATE describe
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

## 未决问题

- Header fields: `source_iteration` + `source_basis_digest` (reuse the existing
  digest) in ASSESSMENT and CANDIDATE; `source_iteration` + `plan_digest` in PEV
  PLAN/VALIDATE. Is that enough, or do we need a full context digest?
- Where does the active candidate live? `state.active_candidate` is set by
  `decide --type candidate_selection`; the PEV gate can read it without a
  candidate state file.
- Decision options: define finite options per type (`candidate_selection`:
  select/revise/build_alternatives/close; `candidate_disposition`: adopt/
  revise_same/reject_select_alternative/reject_close). Does this belong here or
  in the human-control issue? The phase guard is already in `run-protocol`; the
  options are part of the same decision contract.
- Does a rerun archive prior ASSESSMENT/candidates, or only invalidate them by
  iteration mismatch? The latter is cheaper; the failure-surface issue owns the
  rerun command.

## 下一步

One `run-protocol` change. Red tests:

- an ASSESSMENT with `source_iteration` different from state fails;
- a CANDIDATE with a stale `source_basis_digest` fails;
- a PEV lane for a non-active candidate is ignored; the active lane is checked;
- a `candidate_disposition` with an unknown option fails;
- a decision `--candidate C9` where C9 does not exist fails.

## 方案与取舍

- Do not add a candidate state file. `active_candidate` + a directory is enough
  for one run; a real candidate state machine is only needed when two candidates
  share a parent and can be revised independently.
- Reuse `basis_digest` as the evidence digest; a separate context digest is
  premature until the source ledger and human control path land.
- Keep PEV-A/PEV-C lanes; the change is selection by `active_candidate` and
  source binding, not a new validation method.
- A stale artifact must fail, not silently re-bind; the error should name the
  expected and actual iteration/digest.

## 验收标准

- ASSESSMENT and CANDIDATE name `source_iteration` and `source_basis_digest`; a
  mismatch fails the assessment/PEV gate.
- PEV PLAN/VALIDATE name `source_iteration` and `plan_digest`; a mismatch fails.
- The PEV gate checks only the active candidate lane; a superseded lane cannot
  block or satisfy the run.
- `candidate_selection` and `candidate_disposition` accept only finite options;
  an unknown option or a missing candidate id fails without a row.
- `pnpm verify`, `pnpm test`, `pnpm openspec:check` green; negative tests cover
  each rule.

## Change map

- change_count: 1
- changes: 2026-10-22-artifact-iteration-binding
- why_this_many: one source-binding contract across assessment, candidate, PEV,
  and decision options; they share the same iteration/digest seam
- not_split_because: a PEV active-candidate check without source fields still
  cannot tell whether the verdict is current; source fields without PEV
  selection still validate the wrong lane
- landing_order: 1/1

## 落地关联

- change: none yet
