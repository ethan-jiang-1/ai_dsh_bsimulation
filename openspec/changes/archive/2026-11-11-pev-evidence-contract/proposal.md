# Proposal: pev-evidence-contract

## Why

The PEV gate currently proves only that a lane has files and a
`validation_verdict: pass`. Experiment A1 (research card) built an empty PLAN
with no hooks, an empty VALIDATE hook table, an empty DISPOSITION, and a `pass`
verdict; the gate returned `PASS pev`. A3 showed a fourth iteration can still
pass. The product's independent-validation promise is therefore a shape ritual:
the hooks, the per-hook evidence, the validator identity, the disposition, and
the attempt cap are not enforced.

## What Changes

- The PEV gate parses `## Hooks` in PLAN, `## Hook results` and `## Findings` in
  VALIDATE, and the `## Disposition`/`## Next` in DISPOSITION. It requires:
  non-empty unique hook ids; a result and evidence for every hook; no extra
  result; `pass` only when every hook passes and no CRITICAL finding exists; a
  disposition for every finding; a repair/escalate next step on a non-pass; and
  no more than three attempts (initial + two retries).
- The VALIDATE template carries `validated_by`; both lanes require it. When the
  DSH home is readable, the gate requires a `validator` child session for the
  run and checks a session-id `validated_by`; when the home is unavailable, it
  reports `validator evidence unavailable` instead of passing silently.
- The templates and skills name the attempt cap and the `bsim block` escalation
  path; a fail still fails the gate, and a fourth iteration cannot pass.
- 明确不做：不让 fail 通过 gate；不把 validator 变成 workflow；不改 panel/goal/team。

## Capabilities

### New Capabilities

- none: `run-gates` owns the PEV gate.

### Modified Capabilities

- `run-gates`: the PEV gate requires a passing verdict plus the evidence
  coverage, validator identity, disposition, and attempt cap; a fourth attempt
  is rejected and a fail still blocks.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/gates/pev.mjs`,
  `packages/bizsim-pack/scaffold/templates/run/pev/a/*`,
  `packages/bizsim-pack/scaffold/templates/run/candidates/PEV-C/*`,
  `packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md`,
  `packages/bizsim-pack/presets/lead/skills/candidate/SKILL.md`,
  `packages/bizsim-pack/presets/lead/preset.patch.yml`, tests/fixtures.
- Compatibility: older PEV lanes with a pass but no hook coverage now fail; this
  is the intended tightening. A run with no readable DSH home records an
  unavailable note instead of a false pass.
- Acceptance: empty hooks fail; missing hook result fails; pass with a failing
  hook or CRITICAL finding fails; a fake/absent validator child fails when
  readable; iter-4 fails; a clean lane passes; a fail + `bsim block` path works.

## Decomposition

- source_issue: `2026-11-11-pev-evidence-contract`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one contract: the PEV evidence gate and the templates/skills that write what it reads.
- not_split_because: the gate without the template fields checks prose; the templates without the gate let an empty lane pass.
- landing_order: pev-evidence-contract

## Change Focus

- primary owner: `checkPev`
- seam: gate
- bounded question: can a PEV pass be backed by hook coverage, validator
  identity, disposition, and a three-attempt cap?
- adjacent contracts: PEV templates, simulate/candidate skills, Lead persona,
  trace child evidence.
- evidence seam: PLAN/VALIDATE/DISPOSITION files + child session headers.
- not in scope: panel, goal, team topology.
- triggered policies: openspec/policies/evidence-and-claims.md; openspec/policies/simple-reliable-control.md

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/gates/pev.mjs`
- discovery entry: `bsim check --gate pev`
- earliest capture layer: the lane files
