# Proposal: preset-instruction-truth

## Why

The model-visible instructions drifted from the product: the Lead persona offers
an H1 `rerun` option `review_route` rejects, the method library names eight
methods that are not skills, the research-plan path cannot be approved as
written, the `stress_test` roster omits the validator its gates require, the
basis skill never states the enums its gate enforces, the PEV-C lane calls a
`subagent` tool the Lead preset does not mount, the operations manual restricts
`candidate_selection` to one of its two legal phases, and the synthesize skill
offers the candidate route on every run type. One family: **what the model is
told must exist.**

## 可观察断言

- 入口: the shipped Lead preset, the eleven skills, and the case scaffold.
- 看到: every printed option/method/field/tool/roster child/phase exists in the
  CLI, gates, tool face, or skill catalog; a case assembled from the scaffold can
  pass its own gates.
- 反例: revert the preset patch and `preset-instruction-truth.spec.ts` fails on
  every card.

## What Changes

- Correct the eight instructions/roster/phase lines listed above.
- Add a `preset-instruction-truth` suite that resolves every method name against
  the shipped skills and asserts the closed option/phase/enum sets.
- 明确不做：不改 CLI/门禁词汇本身，不改预设挂载的插件行，不重写与本组指示无关的文案。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `agent/orchestration`: the shipped carriers stay aligned with the CLI, gates,
  tool face, and skill catalog.

## Impact

- Owner files: `packages/bizsim-pack/presets/lead/{preset.patch.yml,skills/{intake,basis,synthesize}/SKILL.md}`,
  `packages/bizsim-pack/scaffold/templates/run/reference/{method-library,OPERATIONS}.md`,
  `packages/bizsim-pack/scaffold/templates/run/candidates/PEV-C/README.md`,
  `tests/contracts/preset-instruction-truth.spec.ts`, `checks/test/suite-census.json`,
  `tests/contracts/README.md`.
- Compatibility: instructions only; no CLI/gate behavior change.
- Acceptance: `pnpm typecheck`, `pnpm lint`, `pnpm test:spec`, `pnpm verify:fast`,
  `pnpm backlog:prove-red` per card.

## Decomposition

- source_issue: `BUG-687-lead-persona-offers-rerun-h1`
- change_count: 1
- this_change: none
- carried_issues: `BUG-688-method-library-names-missing-skills`,
  `BUG-689-intake-research-plan-not-approvable`,
  `BUG-690-stress-test-roster-missing-validator`,
  `BUG-691-basis-skill-missing-enums`,
  `BUG-692-pev-c-lane-uses-unavailable-subagent`,
  `BUG-693-operations-candidate-selection-phase`,
  `BUG-694-synthesize-offers-candidates-everywhere`
- why_this_many: one contract family — printed instructions are real — in one
  preset/scaffold set.
- not_split_because: one regression suite covers all eight and a split would
  re-open the same carriers.
- landing_order: `preset-instruction-truth`

## Change Focus

- primary owner: `packages/bizsim-pack/presets/`
- seam: skill
- bounded question: Which printed option/method/field/tool/roster/phase is not
  real, and how can one suite resolve them?
- adjacent contracts: `openspec/specs/agent/orchestration/spec.md`,
  `openspec/specs/run/gates/spec.md`.
- evidence seam: `tests/contracts/preset-instruction-truth.spec.ts` (8 tests).
- not in scope: the CLI/gate vocabulary itself.
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: `skill` seam; closeout review recorded.

## Routing

- class: contract
- single home: `packages/bizsim-pack/presets/`
- discovery entry: the shipped preset, skills, and scaffold
- earliest capture layer: the preset-instruction-truth contract suite
