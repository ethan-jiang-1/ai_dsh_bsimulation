# Proposal: run-manual-self-containment

## Why

`bsim init` copies `scaffold/templates/run` into every user case, and the model reads
those manuals. Three passages point the model at the **repository's** development
surface, which a user case does not have:

- `reference/OPERATIONS.md` says a feedback item that changes behavior "gets a `_backlog`
  card and a red test"; `reference/method-library.md` says a missing method is recorded in
  `_backlog/methods/`. A case has `human/FEEDBACK.md`, the journal, and no test suite; the
  case-local feedback path is already documented two paragraphs earlier.
- `reference/PHASES.md` makes `docs/design/50-run-state.md` the authority for the advance
  gate table. The tarball has no `docs/`, and the runtime authority is the installed
  pack's `check.mjs` plus `state.json`/`bsim check`.
- `scaffold/AGENTS.md`, `templates/run/README.md`, and `reference/OPERATIONS.md` advertise
  the run-local `bsim` branch order as `BSIM_PACK` → `PATH` → repository copy. A user
  project has no repository copy; the installed-pack branch is the real one.

The run manual is a runtime artifact: it may name only things the case or the installed
pack has. A model that follows these lines looks for a `_backlog` directory, a design
doc, or a checkout that cannot exist, and (worse) may invent a "red test" step in a
project with no tests.

Cards: [`BUG-109`](../../../_backlog/bugs/BUG-109-scaffold-backlog-process.md) (primary),
`BUG-110`, `BUG-111`.

## 可观察断言

- 入口: `pnpm test:checks` (the `doc-contract` suite) and a real `bsim init` case.
- 看到: the copied `reference/` contains no `_backlog`, `docs/design`, `tests/`, or
  repository-copy instruction; it still points at `human/FEEDBACK.md`, `state.json`, and
  `bsim check` for the same questions.
- 反例: put the `_backlog` sentence back into `OPERATIONS.md`; the named doc-contract test
  goes red.

## What Changes

- `reference/OPERATIONS.md`: feedback that changes behavior goes to `human/FEEDBACK.md`
  (via `bsim feedback`) and the journal; no repository card or test step.
- `reference/method-library.md`: an undocumented method is recorded as a feedback/journal
  gap, not in `_backlog/methods/`.
- `reference/PHASES.md`: the gate table's authority is the installed pack's `check.mjs`
  (what `bsim check` runs) and `state.json`; the table stays the summary.
- The three branch lists name `BSIM_PACK` → the pack installed in a profile under
  `DSH_HOME` → `bsim` on `PATH`.
- Tests: three `doc-contract` regressions (no dev-process instruction, no repo-only
  reference, no dev-only resolver branch) over the model-visible manuals.
- 明确不做：changing the feedback rules, the gate table, the run-local resolver code (its
  own change), or the `scaffold/AGENTS.md` length budget.

## Capabilities

### New Capabilities

- none: runtime copy and repository tooling; the run protocol's behavior does not change.

### Modified Capabilities

- none: the manual's *references* change, not the protocol (`skip_specs`: scaffold text
  and a contract test; no `packages/bizsim-pack/src/` code).

## Impact

- Owner files: `packages/bizsim-pack/scaffold/AGENTS.md`,
  `packages/bizsim-pack/scaffold/templates/run/README.md`,
  `packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md`,
  `method-library.md`, `PHASES.md`, `tests/contracts/doc-contract.spec.mjs`,
  `checks/test/suite-census.json`, plus the release re-cut after the pack text changes.
- Compatibility: the copied case layout, `human/FEEDBACK.md`, the journal, the gate table,
  and the `bsim` commands are unchanged; only the references the manual makes.
- Acceptance: the three regressions red before the change and green after;
  `pnpm test:checks`, `pnpm verify:fast`, and `prove-red` per card.

## Decomposition

- source_issue: `BUG-109-scaffold-backlog-process`
- change_count: 1
- this_change: none
- carried_issues: `BUG-110-scaffold-docs-design-path`, `BUG-111-scaffold-repo-copy-promise`
- why_this_many: one rule (a runtime manual names only case-local or pack-local things) in one manual directory, one landing.
- not_split_because: the three passages are the same rule in the same copied document set; a split would let one reference keep pointing at the checkout.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `scaffold/templates/run/reference/` + `scaffold/AGENTS.md`
- seam: protocol
- bounded question: What may a model-visible run manual reference when the run lives in a user's project?
- adjacent contracts: the case layout (`human/`, `state.json`, `journal.md`), the gate table in `check.mjs`, the run-local resolver's branch order.
- evidence seam: `tests/contracts/doc-contract.spec.mjs` over the copied manuals, plus an `init` case grep.
- not in scope: changing feedback rules, the gate set, the resolver code, or the manual budget.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: the model-visible manuals under `packages/bizsim-pack/scaffold/`
- discovery entry: `pnpm test:checks` (`doc-contract`) and a real `bsim init` case
- earliest capture layer: the copied run manual
