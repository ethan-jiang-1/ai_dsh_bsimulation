# Proposal: preset-skill-contract

## Why

The carriers shipped with the pack describe a contract the gates do not accept, so an
agent that follows the shipped text still fails:

- the H1/H2 card contract diverges: `synthesize`, `OPERATIONS`, and the preset say H1 and H2
  are one card for a no-candidate run, while `deliver` and `COMMUNICATION` say separate
  cards (BUG-177).
- the panel gate tells the agent to "copy the template", but no brief template ships
  (BUG-178); the synthesize skill says keep the ASSESSMENT brief markers, but neither the
  scaffold nor the skill names them (BUG-179); the basis skill omits the gate-required
  `## Readiness Summary` and its columns (BUG-180); and the candidate route never names an
  advance to `candidates`/`validated` or the `pev` gate (BUG-181).

Cards: [`BUG-177`](../../../_backlog/bugs/BUG-177-h1-h2-card-contract-contradiction.md)
(primary), [`BUG-178`](../../../_backlog/bugs/BUG-178-panel-brief-template-missing.md),
[`BUG-179`](../../../_backlog/bugs/BUG-179-assessment-brief-markers-impossible.md),
[`BUG-180`](../../../_backlog/bugs/BUG-180-basis-skill-missing-readiness.md),
[`BUG-181`](../../../_backlog/bugs/BUG-181-candidate-route-dead-end.md).

## 可观察断言

- 入口: the shipped preset, skills, scaffold reference, and templates.
- 看到: every carrier states one card per checkpoint; `panel/brief.template.md` exists and
  the simulate skill names its labels; the synthesize skill carries the literal ASSESSMENT
  region markers; the basis skill names every required section/column; the candidate route
  names both advances and the `pev` gate.
- 反例: restore any one carrier; its named regression goes red.

## What Changes

- `presets/lead/preset.patch.yml`, `scaffold/templates/run/reference/OPERATIONS.md`,
  `presets/lead/skills/synthesize/SKILL.md`: one card per checkpoint, a separate H2 card.
- `scaffold/templates/run/panel/brief.template.md` (new) + `simulate/SKILL.md` names it.
- `synthesize/SKILL.md` carries the literal `<!-- bizsim:brief:start/end -->` skeleton.
- `basis/SKILL.md` names `## Readiness Summary` and its columns.
- `candidate/SKILL.md` names `advance --to candidates|validated` and `check --gate pev`.
- The surface snapshot and spec-trace rows record the new carriers/requirements.
- 明确不做：no `src/**` change; no gate, requirement, or behavior change (`--skip-specs`
  with this reason).

## Capabilities

### New Capabilities

- none: it aligns shipped carriers with existing requirements.

### Modified Capabilities

- none: no spec delta; the change edits carriers only (`skip_specs: true`).

## Impact

- Owner files: `packages/bizsim-pack/presets/lead/preset.patch.yml`,
  `packages/bizsim-pack/presets/lead/skills/{basis,candidate,simulate,synthesize}/SKILL.md`,
  `packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md`,
  `packages/bizsim-pack/scaffold/templates/run/panel/brief.template.md` (new),
  `tests/contracts/doc-contract.spec.mjs`, `tests/lib/gates/artifact-gates.spec.mjs`,
  `tests/lib/gates/brief.e2e.mjs`, `snapshots/surface/assembled.json`, `docs/spec-trace.md`,
  `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`,
  `_dist/安装手册.md` (a re-cut).
- Compatibility: no runtime behavior changes; a fresh run still has no live `panel/brief.md`
  or `assessment/ASSESSMENT.md`.
- Acceptance: the five regressions red before the change and green after; the two lanes,
  `pnpm verify:fast`, `prove-red` per card.

## Decomposition

- source_issue: `BUG-177-h1-h2-card-contract-contradiction`
- change_count: 1
- this_change: none
- carried_issues: `BUG-178-panel-brief-template-missing`,
  `BUG-179-assessment-brief-markers-impossible`, `BUG-180-basis-skill-missing-readiness`,
  `BUG-181-candidate-route-dead-end`
- why_this_many: one "the shipped carriers name the gate contract" rule over five carriers.
- not_split_because: all five are text/templates in the same shipped surface and lane.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: the shipped preset/skill/scaffold text
- seam: protocol
- bounded question: Does the shipped text name what the gate accepts?
- adjacent contracts: the panel/basis/assessment/candidate gates and the card contract.
- evidence seam: the carrier-content contracts and the scaffold surface snapshot.
- not in scope: runtime behavior, gates, or requirements.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: the preset/skills/scaffold carriers
- discovery entry: the shipped skills and templates
- earliest capture layer: the carrier text
