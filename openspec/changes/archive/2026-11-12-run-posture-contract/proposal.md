# Proposal: run-posture-contract

## Why

The card [2026-11-12-run-settings](../../../../_backlog/issues/2026-11-12-run-settings.md) starts from a
concrete gap: every new run asks or guesses how it will run. The frame already
owns the question, success measures, constraints, decision preferences and risk
posture, but it has no machine-readable place for **how this run is conducted**:
which method family, which evidence standard, which delivery form.

The current frame gate checks headings and the `SM/FC/DP` tables only
(`frame.mjs:60-67`); `DP-*` mixes case-specific tradeoffs, cross-case
dispositions and analytical conclusions; the risk posture is free text with no
downstream reader. The research thread
[simulation-preferences](../../../../_backlog/research/2026-11-12-simulation-preferences/README.md)
records the inventory and the input contract.

This change lands only the **contract**: a declared posture on new runs, a gate
that can go red on its shape, and a compass line. It deliberately does not move
case creation, resolve the pace, or build the settings page.

## What Changes

- `frame/GOAL.md` gains a `## Run posture` table with `field | value | source |
  note`; required rows are `family`, `evidence`, `output`; `conventions` is
  optional.
- `run_schema_version` becomes `11`; a v11 run must declare a valid posture.
  v10 and earlier runs keep the old frame rules (no backfill).
- The `frame` gate rejects a missing table, an unknown enum, a duplicate field,
  or a `derived` row without a real note.
- `CURRENT.md` gains one derived line: `- posture: family=…, evidence=…,
  output=…` (or `none` when absent).
- The `intake` skill writes the table at H0 and names it in the H0 card.
- 明确不做：case 创建顺序与 session binding（`run-start-at-h0`，protected）；
  右栏设置页与双语 UI（`run-settings-surface`）；档位「自动」的解析与
  `run_type` 改写；方法族内容目录；跨案例 profile；活覆盖。

## Capabilities

### New Capabilities

- none: `run-protocol` already owns the frame and the compass.

### Modified Capabilities

- `run-protocol`: add the v11 run-posture requirement and the compass line.

## Impact

- Owner files: `packages/bizsim-pack/scaffold/templates/run/frame/GOAL.md`,
  `src/lib/posture.mjs` (new), `src/lib/gates/frame.mjs`, `src/lib/state.mjs`,
  `src/lib/navigation.mjs`, `presets/lead/skills/intake/SKILL.md`,
  `docs/design/50-run-state.md`.
- Compatibility: v11 only for new runs; v10 and earlier skip the posture rule.
  No state field is added; the posture lives in the frame and travels with the
  case.
- Acceptance: `pnpm verify:fast`, `pnpm test`; keyless frame-gate cases for
  missing/unknown/derived-without-note; a compass test; `pnpm openspec:check`.

## Decomposition

- source_issue: `2026-11-12-run-settings`
- change_count: N
- this_change: 1/3
- carried_issues: none
- why_this_many: The card now has three independent landing boundaries: this
  contract, the protected creation-order change, and the cockpit settings
  surface. Split after reading the creation/binding code: the contract can land
  and be tested without touching how a case is created.
- not_split_because: Not by file or layer. The posture table, its gate, the
  schema version and the compass line are one contract question: what a new run
  must declare about how it runs. Creation order and UI are different owners.
- landing_order: `run-posture-contract` → `run-start-at-h0` →
  `run-settings-surface`

## Change Focus

- primary owner: `run-protocol`
- seam: protocol
- bounded question: What must a new run declare about its own method, evidence
  and delivery, and what can the gate check without judging quality?
- adjacent contracts: `cockpit` (the compass is rendered from the run projection;
  no projection field is added in this change), `decision-brief` (no requirement
  change yet).
- evidence seam: `frame` gate keyless tests + a compass test.
- not in scope: creating a case at H0, binding a session, the right-sidebar
  settings page, resolving `auto` into `run_type`, method-family content.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `frame/GOAL.md` (the posture is declared at H0 and frozen with
  the frame)
- discovery entry: `docs/design/50-run-state.md` (state and compass)
- earliest capture layer: `frame` (the H0 confirmation), before Basis
