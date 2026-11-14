# Proposal: init-question-prestage

## Why

`bsim init` validates workspace, slug, BP, and run type before creating the run
set, but validates `--question` only inside `initRun`, after `ensureRunsDir` and
`writeRunSetMarker` have run. An invalid question (empty or multi-line) exits
non-zero and leaves a run set with `.bizsim.json` and `.gitignore` but no case.
Observed defect:
[`BUG-017-init-question-failure-leaves-run-set`](../../../../_backlog/_archive/bugs/BUG-017-init-question-failure-leaves-run-set.md)
(P2).

## What Changes

- `bsim init` validates the question (non-empty, single line) before
  `ensureRunsDir` / `writeRunSetMarker`, alongside slug/BP/type/language.
- The rejected-input tests add empty and newline questions on a fresh workspace
  and an existing run set.
- 明确不做：changing `initRun`'s direct-call validation; a new question syntax;
  changing the marker or `.gitignore` content.

## Capabilities

### New Capabilities

- none: `deployment` owns `bsim init` pre-write validation.

### Modified Capabilities

- `deployment`: `A rejected init leaves the workspace unchanged` names question
  among the pre-write validations and adds a question scenario.

## Impact

- Owner files: `scripts/bsim/commands/lifecycle.mjs`,
  `tests/cli/case-creation.test.mjs`.
- Compatibility: valid questions are unchanged; empty/newline questions already
  failed, but now leave no run-set residue. `initRun` still validates for direct
  callers.
- Acceptance: targeted CLI tests + `pnpm test` / `pnpm verify:fast`; the fresh
  workspace remains without `runs/`.

## Decomposition

- source_issue: `BUG-017-init-question-failure-leaves-run-set`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: one input moved before one write boundary.
- not_split_because: question validation and the marker write are one rejection
  boundary; a second check in `initRun` already exists.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `deployment` (`bsim init` validation order)
- seam: protocol
- bounded question: Which inputs must be valid before the first run-set write?
- adjacent contracts: `initRun` direct callers; `bsim init` rejected-input
  matrix; run-set marker.
- evidence seam: CLI test on a fresh and an existing workspace.
- not in scope: question content policy beyond non-empty/single-line; a new flag.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `scripts/bsim/commands/lifecycle.mjs` init pre-write validation
- discovery entry: `bsim init`
- earliest capture layer: the init input validation
