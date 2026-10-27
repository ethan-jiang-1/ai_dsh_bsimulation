# Design

## Context

The six-dimension cleanup is already committed in `e641bda`. The work is a
mixture of probe behavior, test structure, documentation, and refactoring; none
of it changes the BizSim product contract. The repository's change workflow
expects a card and a change record, including for a tooling/docs delivery with
`skip_specs: true`.

## Goals / Non-Goals

- Goals: record the delivery, its evidence, and its explicit non-scope; give the
  card a durable closeout; keep `pnpm verify`, `pnpm test`, and the page probes
  reproducible.
- Non-goals: change `bsim` behavior, add a capability, split `run-protocol`,
  introduce a DOM dependency, or retroactively rewrite the implementation commit.

## Decisions

- One `skip_specs` change: the work is tooling/docs and has no observable
  behavior delta; a spec delta would invent requirements.
- Record `e641bda` as the implementation commit: the delivery is retrospective by
  necessity, but the code, tests, and evidence are real and already on `master`.
- Keep the change's tasks checked against actual commands; the Delivery Record
  names the exact runs and the one commit.
- D75 is referenced, not rewritten: the no-split decision belongs in the decision
  index, while this change only records that the cleanup did not alter it.

## Alternatives

- A zero-change card: rejected because the probe/tooling surface changed and the
  repository convention routes that through one `skip_specs` change.
- A behavior change with invented requirements: rejected because no product
  behavior changed; it would create a false contract.
- Splitting by file (probes / brief / docs): rejected because the parts share one
  evidence set and one verification run; split boundaries must be independent
  acceptance boundaries.

## Risks / Trade-offs

- [Retrospective record is mistaken for prospective approval] → the proposal
  states the commit and the non-scope; the card remains a Task, not a behavior
  authorization.
- [Tooling change grows into product work] → D75 and the explicit non-scope keep
  `run-protocol` and the DOM dependency out.
- [Evidence becomes stale after archive] → the Delivery Record names the exact
  commit and commands; the review remains the narrative source.

## Migration Plan

none: no persistent format, case, report schema, or product behavior changes.
