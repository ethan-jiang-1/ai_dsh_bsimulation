# Proposal: 2026-10-22-gate-contract-run-protocol

> **Archive status: partially superseded (2026-10-30).** History, not current
> authority. The trace “BizSim Lead persona” requirement and the no-candidate H2
> folded into H1 were rewritten; D84 records the H2 disposition as a separate
> card. The gate provenance and phase checks survive. See [STATUS.md](../STATUS.md).


## Why

The run-protocol gates are greener than the contract they name:

- `bsim decide --type candidate_disposition` is accepted at any phase. A row
  recorded at `intake` satisfies the FINAL gate, so H2 can be skipped.
- `bsim decide` after `publish` rewrites `accepted_working_view` to
  `human_review_needed`; a closed run is not terminal for decisions.
- `bsim check --gate pev` accepts `validation_verdict: pass` inside an HTML
  comment, and an unreadable `state.json` skips the candidate-lane check.
- `bsim publish` compares `path.resolve` strings; the host records `present`
  paths as realpaths, so a run under a symlinked directory rejects a valid
  present event.
- The trace gate has no `run-protocol` requirement; design/70 is the only owner,
  which conflicts with `openspec/specs/` being normative.

These are observable protocol defects, not style. The artifact-content residuals
(Basis, scenario, panel, FINAL body) are the separate 2/2 change.

## What Changes

- Add a phase guard at the decision writer: `candidate_disposition` only at
  `reviewed` or `validated`; a `closed` run rejects every new decision.
- Make the final and structure gates accept only a `candidate_disposition` row
  whose recorded `node` is `reviewed` or `validated`.
- Anchor the PEV verdict to a real `validation_verdict:` line and fail closed
  when `state.json` is unreadable.
- Resolve both sides of the publish `present` path through `realpath` when the
  file exists.
- Add the trace-gate provenance requirement to `run-protocol`, so the existing
  gate has a normative owner and a spec-trace row.
- 明确不做：Basis/scenario/panel/FINAL body semantics (2/2), host-boundary
  detector allowlist/vendor SHA (0-change implementation fix), a trusted
  external log for authorship.

## Capabilities

### New Capabilities

- none.

### Modified Capabilities

- `run-protocol`: H2 disposition phase and closed-run terminality; trace-gate
  provenance.

## Impact

- Owner files: `src/lib/ledger.mjs`, `src/lib/gates/final.mjs`,
  `src/lib/gates/structure.mjs`, `src/lib/gates/pev.mjs`, `src/lib/publish.mjs`,
  `openspec/specs/run-protocol/spec.md`, `docs/spec-trace.md`,
  `docs/design/50-run-state.md`, `docs/design/70-feedback-and-traces.md`,
  `docs/decisions.md`.
- Compatibility: a `candidate_disposition` at `intake` now fails (the old
  behavior was the defect). No state-schema change. Archived history is not
  rewritten; the archive audit remains the closeout gate.
- Acceptance: the named CLI/lib tests are red before the fix and green after;
  `pnpm verify`, `pnpm test`, `pnpm openspec:check` green.

## Decomposition

- source_issue: `2026-10-22-gate-contract-residual`
- change_count: 2
- why_this_many: this change owns the state/protocol seam; the artifact-content
  seam lands separately so each can be reviewed and verified alone
- not_split_because: publish realpath, PEV and the trace requirement are all
  observations of the same run-protocol contract; splitting them would produce
  half-verified protocol changes
- landing_order: 1/2 this change; 2/2 `2026-10-22-gate-contract-artifacts`

## Change Focus

- primary owner: the decision/state writer and the run-protocol spec
- seam: protocol
- bounded question: which phase may record H2, and what proves a trace belongs
  to this run?
- adjacent contracts: decision ledger, final/structure gates, publish present
  lookup, PEV verdict parsing
- evidence seam: `tests/cli.test.mjs`, `tests/lib/publish.test.mjs`,
  `tests/lib/run.test.mjs`
- not in scope: artifact content semantics; host-boundary detector hardening
- triggered policies: `openspec/policies/human-decision-boundaries.md`,
  `openspec/policies/evidence-and-claims.md`

## Approval

- approver: user instruction (2026-10-22 cleaning sweep)
- date: 2026-10-22
- decision: approved
- conditions: protocol only; do not fold the artifact-content change in

## Routing

- level: L2
- owner files: `src/lib/ledger.mjs`, `src/lib/gates/{final,structure,pev}.mjs`,
  `src/lib/publish.mjs`
- single home: the decision writer owns the phase rule; the gates read the row
- discovery entry: `bsim decide`, `bsim check --gate trace|pev`, `bsim publish`
- earliest capture layer: CLI/lib tests before the implementation
