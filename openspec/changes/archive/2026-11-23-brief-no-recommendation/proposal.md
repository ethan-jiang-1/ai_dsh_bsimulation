# Proposal: brief-no-recommendation

## Why

The cockpit spec already settles the state: "**WHEN** the ask's `recommended` is empty
**THEN** the Brief says no option is recommended instead of `无`", and the client
dictionary already carries `ask.noRecommendation` for it
([BUG-220](../../../_backlog/bugs/BUG-220-empty-recommendation-rejected.md)). But
`validateBrief` treated an empty string as a malformed recommendation, readiness
turned that into `not_ready` + `missing:ask.recommended`, and the Brief rendered
"简报还没准备好: 还缺 ask.recommended". A legal display state was unreachable: the
copy existed, the render branch existed, and no case could ever reach it.

## 可观察断言

- 入口: `bsim brief <case>` / the cockpit Brief for a case whose
  `assessment/DECISION.json` carries `ask.recommended: ""`.
- 看到: readiness is not `missing:ask.recommended`, and the Brief shows
  `未给出推荐` / `No recommendation given` instead of a missing-field box.
- 反例: restore the old guard in `validateAsk`; the named regression
  `an empty recommendation is ready, not missing` goes red and the Brief is blocked.

## What Changes

- `validateAsk` treats `recommended` as optional: absent, `null`, and a
  whitespace-only string all mean "no recommendation"; any other value must still
  name an option label or index.
- The `decision-brief` brief-field requirement states the empty value as legal.
- 明确不做：no change to the Brief's rendering branch or copy, no change to
  `ask.options`, no weakening of the label/index check for a non-empty value.

## Capabilities

### New Capabilities

- none: `decision-brief` owns the brief document.

### Modified Capabilities

- `decision-brief`: an empty `ask.recommended` is a legal state, not a missing field.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/brief-core.mjs`,
  `tests/lib/cockpit/brief-readiness.spec.mjs`,
  `tests/contracts/cockpit-documents.spec.mjs`.
- Compatibility: a valid recommendation still validates; an invalid non-empty value
  still fails; the Brief's normal rendering is unchanged.
- Acceptance: the two named regressions red then green; the dismiss/valid brief
  corpus and the exists/missing readiness cases stay green.

## Decomposition

- source_issue: `BUG-220-empty-recommendation-rejected`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one contract — the validator must accept every state the Brief can render.
- not_split_because: the validator and the render branch are two halves of one display state.
- landing_order: 1/1.

## Change Focus

- primary owner: `lib/brief-core.mjs` (`validateAsk`)
- seam: state
- bounded question: is an empty recommendation a missing field or a legal state?
- adjacent contracts: readiness attribution, the Brief's `AskOptions` branch, and the
  brief field schema.
- evidence seam: the real projection/brief for a case with an empty recommendation.
- not in scope: the rendered copy, `ask.options`, and the recorded option.
- triggered policies: `openspec/specs/cockpit/spec.md` "Scenario: No recommendation".

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `lib/brief-core.mjs` (`validateAsk`)
- discovery entry: the Brief / `bsim brief`
- earliest capture layer: the brief validator
