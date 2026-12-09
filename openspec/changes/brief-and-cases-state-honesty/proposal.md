# Proposal: brief-and-cases-state-honesty

## Why

Five projection states were rendered as if the case were still moving: a blocked
case hid its block reason and kept offering stale decision options, a legacy case
rendered as a normal brief with a new decision, a not-ready run waiting on a human
claimed the simulation was still progressing, the frame_run "revise" consequence
described an adoption step that does not apply, and a closed case with an
unreadable decisions ledger looked healthy because only a pending ask read the
ledger. One family: **the projection's state is told as it is.**

## 可观察断言

- 入口: the cockpit Case/Brief/Process surfaces fed by the real projection.
- 看到: a blocked case names its reason and drops the options; a legacy case is
  labelled read-only; a waiting not-ready run says it waits; the frame_run revise
  line names its own checkpoint; a closed case with a corrupt ledger is attributed
  in Cases.
- 反例: revert the render patch and `cockpit-state-honesty.spec.ts` /
  `cases-ledger-attribution.spec.ts` fail.

## What Changes

- `brief.tsx` renders a block banner (with `ask.hitl.reason`) and a legacy notice,
  and drops `AskOptions` for blocked/legacy cases.
- `brief-not-ready.tsx` uses a waiting sentence when the only next step is a human
  answer.
- `hitl.consequence.revise` names its own checkpoint instead of adoption.
- `cases.ts` reads the decisions ledger for every run and attributes an
  unreadable one.
- 明确不做：不改投影契约（`cockpit/projection` 不动），不新增决策类型，不改 host 路由。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit/ui`: blocked/legacy/waiting states and per-run ledger attribution.

## Impact

- Owner files: `packages/bizsim-pack/src/client/decision/{brief.tsx,brief-not-ready.tsx}`,
  `packages/bizsim-pack/src/client/contract/{dictionaries-zh.ts,dictionaries-en.ts}`,
  `packages/bizsim-pack/src/cockpit/cases.ts`,
  `tests/contracts/cockpit-state-honesty.spec.ts`,
  `tests/lib/cockpit/cases-ledger-attribution.spec.ts`,
  `checks/test/suite-census.json`, `tests/contracts/README.md`, `tests/lib/README.md`.
- Compatibility: rendering only; the projection payload is unchanged and the
  ledger read is a read-only classification.
- Acceptance: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm verify:fast`,
  `pnpm backlog:prove-red` per card.

## Decomposition

- source_issue: `BUG-704-blocked-brief-hides-reason-and-offers-options`
- change_count: 1
- this_change: none
- carried_issues: `BUG-705-legacy-brief-offers-a-new-decision`,
  `BUG-706-not-ready-claims-progress-while-waiting`,
  `BUG-707-frame-run-revise-consequence-says-adopt`,
  `BUG-708-cases-hides-unreadable-ledger-on-closed-runs`
- why_this_many: one contract family — a state is told as it is — over one
  rendering seam and one Cases row builder.
- not_split_because: the five fixes share the projection's state vocabulary and a
  single closeout; the user asked to avoid per-bug changes.
- landing_order: `brief-and-cases-state-honesty`

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/decision/`
- seam: ui
- bounded question: Which projection state is rendered as if the case were still
  moving, and how can one suite pin all five?
- adjacent contracts: `openspec/specs/cockpit/projection/spec.md` (unchanged),
  `openspec/specs/cockpit/ui/spec.md`.
- evidence seam: `tests/contracts/cockpit-state-honesty.spec.ts` (4) +
  `tests/lib/cockpit/cases-ledger-attribution.spec.ts` (1).
- not in scope: the projection payload and host routes.
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: `ui` seam; closeout review recorded.

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/decision/`
- discovery entry: the cockpit Brief / Cases surfaces
- earliest capture layer: the client state-honesty suite plus the Cases row suite
