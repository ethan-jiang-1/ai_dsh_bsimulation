# Proposal: headless-hitl-answerer

## Why

A headless `session/follow` run has no answerer for `ask_user_question`; H0/H1/H2
only work with the Web UI or operator-supplied decisions. A full run cannot be
driven without a UI, and an agent must never answer its own human checkpoint.

## What Changes

- Add a host-side `user-questions/request` answerer mounted from the pack.
- Read answers only from the run-scoped `human/ANSWERS.json` with `schema: 1`
  and `operatorSupplied: true`.
- Fail closed: missing file, missing question id, unknown option, or incomplete
  batch delegates to the next answerer; no fabricated answer.
- Add an `ANSWERS.example.json` template and a run-manual note.
- 明确不做：no UI replacement, no H1/H2 self-approval, no state writes.

## Capabilities

### New Capabilities

- none.

### Modified Capabilities

- `run-protocol`: add the run-scoped headless HITL answerer contract.

## Impact

- Owner files: `packages/bizsim-pack/src/index.js`,
  `packages/bizsim-pack/src/hitl/answers.mjs`,
  `packages/bizsim-pack/cordis.patch.yml`, run manual/templates.
- Compatibility: only runs with a prepared answer file are answered; all other
  runs fail closed.
- Acceptance: red tests for valid/missing/unknown answers; a dev-profile
  `--dump-config` shows the row; `pnpm verify`, `pnpm test`, OpenSpec strict.

## Decomposition

- source_issue: `_backlog/issues/2026-10-22-headless-hitl-answerer.md`
- change_count: 1
- why_this_many: one HITL answerer contract in `run-protocol`, one landing, one
  red-test family; the answer-file schema and fail-closed behavior must land
  together.
- not_split_because: no second capability; cockpit is a separate UI contract.
- landing_order: 1/1

## Change Focus

- primary owner: `run-protocol`
- seam: config | protocol
- bounded question: may a headless run answer a human question from a prepared
  run-scoped file without fabricating a human decision?
- adjacent contracts: `ask_user_question`, `user-questions/request`, `bsim`
  decisions
- evidence seam: `tests/lib/hitl.test.mjs` + dev-profile row
- not in scope: UI panel, H1/H2 approval, state writes
- triggered policies: human-decision-boundaries; evidence-and-claims

## Approval

- approver: user instruction (2026-10-22)
- date: 2026-10-22
- decision: approved
- conditions: fail-closed; operator-supplied only

## Routing

- level: L2
- owner files: `packages/bizsim-pack/src/index.js`,
  `packages/bizsim-pack/src/hitl/answers.mjs`,
  `packages/bizsim-pack/cordis.patch.yml`,
  `packages/bizsim-pack/workspace/AGENTS.md`,
  `packages/bizsim-pack/workspace/templates/run/human/ANSWERS.example.json`
- single home: `readOperatorAnswerBatch` + the pack plugin row
- discovery entry: `pnpm dsh --profile bizsim --dump-config`
- earliest capture layer: keyless helper test
