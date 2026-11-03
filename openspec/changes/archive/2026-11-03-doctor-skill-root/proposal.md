# Proposal: doctor-skill-root

## Why

The five presets point `skill-filesystem` at
`node_modules/dsh-bizsim-pack/presets/<role>/skills/` through a `!!js` URL that
resolves against the profile root. When the pack is installed in any layout where
that path is empty (a `link:` install, an alias, an interrupted upgrade), the
vendor service only warns: the preset mounts, a session starts, and the Lead has
no intake/basis/candidate/simulate/synthesize/deliver procedures. `bsim doctor`
stays green because it only checks that the pack's CLI file exists.

## What Changes

- `bsim doctor` gains a `skill-root` check: each installed preset's skills
  directory must hold at least one `<skill>/SKILL.md`; otherwise doctor exits
  non-zero and names the role.
- One negative test (remove the fake pack's skills dir) and one positive path
  (the clean-setup test already covers it, once the fake pack carries skills).
- 明确不做：不改 `!!js` 表达式本身，不引入 fallback 目录，不把 skill root 变成可配置项。

## Capabilities

### New Capabilities

- none: `deployment` owns doctor.

### Modified Capabilities

- `deployment`: one ADDED requirement under its existing owner; no existing
  requirement text changes.

## Impact

- Owner files: `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs`,
  `tests/cli/setup.test.mjs` (and the `makeProfile` fake pack),
  `docs/spec-trace.md`.
- Compatibility: a profile whose installed pack has no skills now fails doctor;
  that is the defect being named. Clean installs are unchanged.
- Acceptance: the negative test plus `pnpm verify`, `pnpm test`,
  `pnpm openspec:check` green.

## Decomposition

- source_issue: `2026-11-03-doctor-skill-root-unchecked`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: one read-only check in one command, with its negative test.
- not_split_because: the requirement, the check and the test are the same statement.
- landing_order: doctor-skill-root

## Change Focus

- primary owner: `openspec/specs/deployment/spec.md` (doctor readiness)
- seam: skill
- bounded question: does the installed pack still give the presets their
  procedures, and who says so before a user starts a session?
- adjacent contracts: `distribution` (install layouts), `host-boundary` (the pack
  stays a guest)
- evidence seam: `tests/cli/setup.test.mjs` (a fake pack without skills)
- not in scope: changing the skill path expression or adding a fallback
- triggered policies: none

## Approval

<!-- contract: write `- none: not a protected surface` and delete the approval fields.
     protected: delete the `none` line; write `approver: human: <name>`, `decision: approved`,
     and a `decision_id: D<n>` that resolves in docs/decisions.md. -->

- none: not a protected surface
- approver:
- date:
- decision: approved
- conditions:
- decision_id:

## Routing

- class: contract
- single home: `openspec/specs/deployment/spec.md`
- discovery entry: `docs/guides/67-dsh-pack-conformance.md` (skills via
  `bundledSkillDir`)
- earliest capture layer: `bsim doctor`'s `skill-root` line
