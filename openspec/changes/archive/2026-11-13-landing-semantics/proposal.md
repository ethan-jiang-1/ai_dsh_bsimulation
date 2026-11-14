# Proposal: landing-semantics

## Why

The five-gate table points `落地` at the `待落地` **state**
([_backlog/AGENTS.md](../../../../_backlog/AGENTS.md)), and `openspec/AGENTS.md`
defines `applied` as "tasks checked; code/tests/docs and the Delivery Record
filled". A change whose `影响面` names only `_backlog/` and its own
`openspec/changes/<id>/` therefore reaches `archived` and closes its card as
`已结` with **zero system change**. The sibling project hit this twice
("你对系统改了啥嘛？啥都没改呀"); this repo has the same shape and no detector:
`closeout-evidence-gate` blocks "did not run", nothing blocks "did not change the
system".

## What Changes

- Root `AGENTS.md`, `_backlog/AGENTS.md`, `docs/guides/60-dev-loop.md`: one
  repeatable definition — landing is a verifiable change in the system plus
  real-run evidence; writing cards, research, moving cards, and archiving are
  not landing; `待落地` means "ready, waiting for a carrier".
- `checkChangeShape`: `Delivery Record.影响面` must name at least one path
  outside `_backlog/`, `openspec/changes/`, and `runtime/`; otherwise the change
  must write `- delivery: docs` with its reason. The error names the rule.
- 明确不做：does not rename `待落地` (separate decision); does not detect
  doc-only commits (would flag legitimate card/research commits); does not add a
  `## 落地证据` section to cards.

## Capabilities

### New Capabilities

- none: the change grades repository tooling and wording; no product capability.

### Modified Capabilities

- none: no delta spec; the change is `skip_specs: true`.

## Impact

- Owner files: `AGENTS.md`, `_backlog/AGENTS.md`,
  `docs/guides/60-dev-loop.md`, `checks/gates/openspec.mjs`,
  `tests/checks/openspec-flow.test.mjs`.
- Compatibility: the negative rule only fires on a change that names no system
  path; every current change names one.
- Acceptance: a fixture whose `影响面` is only `_backlog/issues/2026-11-13-landing-means-change.md` fails and names
  the rule; the same fixture with `- delivery: docs (wording only)` passes.

## Decomposition

- source_issue: `2026-11-13-landing-means-change`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: one owner (the archive shape check) and one definition spread
  over three entry docs; one review reads it whole.
- not_split_because: definition and detector must land together; wording alone
  is the option the sibling project already falsified, and a detector alone
  would red without an explanation.
- landing_order: `landing-semantics`

## Change Focus

- primary owner: `checks/gates/openspec.mjs`
- seam: gate
- bounded question: can a change archive and close its card without changing the
  system?
- adjacent contracts: `_backlog/AGENTS.md` five gates; `openspec/AGENTS.md`
  applied; `60-dev-loop` delivery slice.
- evidence seam: `tests/checks/openspec-flow.test.mjs`
- not in scope: renaming `待落地`; commit-level doc-only detection.
- triggered policies: none: tooling change, no policy file.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `checks/gates/openspec.mjs`
- discovery entry: the `pnpm openspec:check` error line and the archive refusal
- earliest capture layer: `checkChangeShape`
