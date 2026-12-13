# Proposal: artifact-file-kind-preflight

## Why

A gate that reads a case artifact must fail closed when the artifact is not a regular file, and its diagnostic must name the artifact, not the host path. Two entry points violated that: the `panel` gate asked `exists` for `panel/RUBRIC.md`, so a directory passed as the rubric (BUG-744), and `caseFiles.read` reported the absolute path it was handed, leaking the host path into the gate failure. The brief writer had the mirror-image defect: `deliverables/FINAL.md` was skipped when it was a directory instead of failing the preflight, and `assessment/ASSESSMENT.md` passed a preflight that accepted any writable entry, including a directory (BUG-745).

## 可观察断言

- 入口: `bsim check <run> --gate panel` and `bsim brief <run> --write` on a case with an artifact directory-swapped for a file.
- 看到: the panel gate fails naming `<artifact> is a directory, not a regular file` with no host path; the brief writer refuses the commit atomically and names `assessment/ASSESSMENT.md` or `deliverables/FINAL.md`; legitimate regular files still pass and commit.
- 反例: reverting the regular-file preflight makes the directory-swapped panel pass and the brief writer silently commit the other two documents.

## What Changes

- `caseFiles.requireFile(target)` is the one regular-file preflight: it returns `null` for a file and the sentence to report otherwise (`is missing`, `is a directory, not a regular file`, `is unreadable, …`), always with the run-relative path.
- `caseFiles.read` reports the run-relative artifact in its wrong-kind diagnostic instead of the absolute path it was given.
- `checkPanel` uses `kind()`/`requireFile` for the rubric, brief, and report and never reads a non-file; `brief-render`'s `targetProblem` uses `requireFile`, and a present-but-not-regular `FINAL.md` is a preflight failure rather than an absent document to skip.
- 明确不做: no change to what the `panel` gate grades or to the brief's atomic-commit mechanism; no `vendor/dsh` edit.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/read.ts`, `packages/bizsim-pack/src/lib/gates/panel.ts`, `packages/bizsim-pack/src/lib/brief-render.ts`
- Compatibility: a missing artifact keeps its `is missing` sentence; a regular file is unchanged; a read-only regular file still refuses with `is not writable`.
- Acceptance: `tests/lib/gates/artifact-gates.spec.ts` and `tests/cli/commands.spec.ts` (the two named regressions), the gate/contract/cockpit suites, `pnpm backlog:prove-red` on both cards.

## Decomposition

- source_issue: `BUG-744-directory-swapped-panel-artifacts-pass-rubric-and-leak-abspath`
- change_count: 1
- this_change: `artifact-file-kind-preflight`
- carried_issues: `BUG-745-bsim-brief-write-skips-dir-final-and-preflight-misses-dir-assessment`
- why_this_many: one contract (a required artifact is a regular file, and its diagnostic is the run-relative path) in one reader (`caseFiles`) used by the gate and the writer.
- not_split_because: both symptoms are the same missing predicate at the same owner; the writer half is the same `requireFile` call.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/read.ts`
- seam: gate
- bounded question: does a required artifact's *kind* gate the read, and is the diagnostic the artifact rather than the host path?
- adjacent contracts: `run/gates` contained reads, `artifacts/decision-brief` atomic commit
- evidence seam: gate evaluation and the real `brief --write` handler over real artifacts
- not in scope: symlink containment (unchanged), the panel's grading rules, the brief's renderer
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/read.ts`
- discovery entry: `bsim check --gate panel` and `bsim brief --write`
- earliest capture layer: gate evaluation (`tests/lib/gates/artifact-gates.spec.ts`)
