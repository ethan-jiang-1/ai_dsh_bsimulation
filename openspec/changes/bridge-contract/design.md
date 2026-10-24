# Design

## Context

The bridge has three different state carriers: the card header (`状态`, `毕业门`, `可关闭`), the `Change map` (`change_count`, `changes`), and the change directory (active / archived / missing). Only `source_issue` links change to card; the reverse link is checked only when a card claims `毕业门: 已过`, and the close writer only recently became able to update a multi-change card. The live backlog is already using `0` to mean “no change”, “skip_specs change”, “carried by another card”, and “not decided”. The root cause is an ordering contradiction: the gate requires a `Change map` on every card, while the method says to decide the map only after the capability boundary is known.

This change chooses one small state model, keeps transitions human, and gates only the structure that follows from it.

## Goals / Non-Goals

- Goal: every live card can say “undecided”, “no change”, “one/many owned changes”, or “carried” without lying.
- Goal: a change cannot be opened from an unready or pending card, and a card cannot be closed while a named change is missing.
- Goal: the card map and the proposal decomposition are checked against each other, not just copied.
- Goal: `backlog:status` derives the real state; `毕业门` and `可关闭` stop being unread fields.
- Non-goal: adding a workflow engine or a stored change-state field. The change directory remains the state.
- Non-goal: re-grading archived cards; they keep their old headers.
- Non-goal: changing product behavior, capability specs, envelope, or index.

## Decisions

1. **Retire `毕业门` and `可关闭` from live cards.** They duplicate `状态` and the existence of a change, and the old “first change flips 毕业门” rule contradicts the gate’s “all named changes exist” check. `backlog:status` derives `ready / pending / planned / open / carried / landed`. The gate ignores the old fields so archived cards and old links remain readable.
2. **`Change map` is required only at `已完备` and `已结`.** A card doing capability discovery (`case-artifacts`, `run-gates`) can stay `推敲中` with no map; when it is ready, it writes `pending` with the open question. This removes the “0 means undecided” workaround.
3. **`pending` is a state, not a count.** `change_count: pending` requires `changes: none` and a real `why_this_many`; it is refused at `已结`. A numeric count with a TBD rationale is refused, so a card cannot look decided when it is not.
4. **`0` means no OpenSpec change.** `changes: none`; `why_this_many` names the direct edit or decision; at `已结`, the card needs `- change: none (reason)`. A routed tooling change is `1` with `skip_specs: true`, matching the two historical precedents (`backlog-change-cardinality`, `shape-v2-closeout`).
5. **`carried_by` is the co-delivery relation.** A card with `change_count: 0`, `changes: none`, and `carried_by: <change>` is delivered by another card’s change. The carrier proposal lists it under `carried_issues`; the carrier’s `source_issue` remains the primary card. Before the carrier exists, the carried card stays `pending`; after it opens, the card flips to `carried_by` in the same commit.
6. **All five map fields are required when the map exists.** `why_this_many`, `not_split_because`, and `landing_order` are the reason the map survives after the card archives; a count plus names is not a map. Chinese placeholders (`待定`, `未定`, `待盘点`) are rejected only when a numeric count claims a decision.
7. **The source card must be ready.** `checkChangeShape` resolves every `source_issue`: an issue must be `已完备`, a bug must be `修就绪`/`已落修`; a pending card cannot be a source; `change_count` must agree; the change id must be in `changes`; `change_count > 1` requires `this_change: n/N`; `carried_issues` must point at cards whose `carried_by` matches.
8. **Close is all-or-nothing.** `move` refuses to archive a card while any named change is missing; the archive wrapper already refuses. `new-change` refuses an unready/pending card. The transition remains a human command; the gate only checks its consequence.

## Alternatives

- **Keep `毕业门` and enforce it.** Rejected: it would still duplicate `状态` + change existence, and “first change” vs “all named changes” needs a second definition; the live cards already stopped using it as a gate.
- **Require a `Change map` on every card, with `0` as “undecided”.** Rejected: it is the current behavior and the reason `backlog:status` lies; `0` already means “no change”.
- **Allow multiple `source_issue` values with one `change_count`.** Rejected: a carrier card (count 1) plus a carried card (count 0) cannot share one count; `carried_issues` names the relation without overloading the number.
- **Make `new-change` auto-edit the source card.** Rejected: it would make a scaffolder a state writer; the card edit stays human, the gate checks it.
- **Gate `N > 3` as an error.** Rejected for now: “smell” is a judgment; `backlog:status` warns, the human decides.

## Risks / Trade-offs

- **A live card is temporarily invalid while this change is active.** The migration is part of the same change; the gate is updated first, then the cards, then the land commit.
- **A carried card can name a carrier that does not exist yet.** At `已完备` this is allowed as a plan; at `已结` both the carrier and its `source_issue` relation are required. The carrier proposal check enforces the relation when it opens.
- **`this_change` is a new field for multi-change proposals.** It is required only when the primary card count is greater than one; single-change proposals stay unchanged.
- **The parser is shared with `move` and `new-change`.** A malformed map produces a gate error, not a silent pass; the negative fixtures cover the shapes.
- **No automatic migration of archived cards.** They keep `毕业门`/`可关闭`; the gate ignores them.

## Migration Plan

1. Add the new parser `checks/backlog/card.mjs` and the failing state-matrix tests.
2. Update `checkCardShape` / `checkChangeShape`, then `new-change`, `move`, and `backlog:status`.
3. Migrate the five live cards and the program card; remove `毕业门`/`可关闭` from them.
4. Update the method, pool READMEs, AGENTS/CONTEXT, and dev-loop.
5. Run `pnpm test`, `pnpm verify`, `pnpm openspec:check`; archive with `--skip-specs`; link the program card.
