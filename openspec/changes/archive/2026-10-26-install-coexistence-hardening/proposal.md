# Proposal: 2026-10-26-install-coexistence-hardening

## Why

The pack installs keylessly, but exploratory probes found second-layer
boundaries that stay green: an empty `DSH_HOME` writes a whole deployment into
the cwd, a workspace-controller row without a usable directory is recorded as
confined, a copied home and a tampered same-version pack pass doctor, a case can
be written into the pack, and the release gate accepts untracked files under
`src/`. The bundle patch also changes a profile's default preset, locale, and
host tool rows, so installing into an existing profile changes unrelated
sessions.

## What Changes

- Setup and doctor resolve the home exactly like DSH (`~`, blank, relative) and
  refuse a home/data boundary that a profile operation can delete or that mixes
  case data with profile state.
- Setup supports a dedicated profile (adds the lead default and Chinese locale)
  and a shared profile (leaves existing defaults and host tools alone); the mode
  is auto-detected or explicitly selected and recorded in `setup.json`.
- The static bundle patch becomes polite: no global default preset, locale,
  subagent disables, or `tool-present` insert; the presets already carry what
  they need.
- Workspace confinement is checked against the effective workspace-controller
  row (block YAML scanner), not a substring; unsupported or unusable rows fail
  instead of producing a duplicate row.
- The release artifact gate requires a clean tracked surface; `bsim init` and
  `bsim index` refuse the pack tree; the local resolver skips all case wrappers;
  session lookup is contained under `$DSH_HOME/sessions`.
- 明确不做：Windows CI/gating, Desktop app installation, npm registry
  publication, multi-user/remote hosting, or a second runtime.

## Capabilities

### New Capabilities

- none: `deployment` and `distribution` own this install surface.

### Modified Capabilities

- `deployment`: home resolution, data-root/profile boundaries, dedicated vs
  shared setup mode, effective workspace confinement, and doctor integrity.
- `host-boundary`: the bundle leaves the global locale/default preset to the
  profile; dedicated setup adds them, shared setup does not.

## Impact

- Owner files: `packages/bizsim-pack/scripts/bsim/{env,setup,doctor}.mjs`,
  `packages/bizsim-pack/cordis.patch.yml`, `src/lib/init.mjs`,
  `src/lib/session-log.mjs`, `workspace/templates/run/bin/{bsim,bsim.mjs}`,
  `checks/release/{artifact,profile-smoke,home-canary-smoke,upgrade-smoke}.mjs`.
- Compatibility: macOS/Linux first; Windows remains best-effort and un-gated.
  The pack remains a DSH bundle; no vendor edit.
- Acceptance: the new `tests/installation/` matrix, `pnpm verify`, `pnpm test`,
  release smokes with vendor source and `DSH_BIN=$(command -v dsh)`, and the
  generated manual.

## Decomposition

- source_issue: `2026-10-26-install-coexistence-hardening`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one install-surface contract: host resolution, profile mode,
  workspace policy, release artifact, and the tests that prove them share the
  same deployment seam.
- not_split_because: splitting the bundle patch from setup would leave either a
  shared profile that still changes defaults or a dedicated setup that cannot
  add them; package/data boundaries are the same "package is not data" rule.
- landing_order: 1 (test lab -> deployment boundaries -> bundle/profile ->
  release/case guards -> docs/manual)

## Change Focus

- primary owner: `packages/bizsim-pack/scripts/bsim` + `cordis.patch.yml`
- seam: config
- bounded question: can one pack install into a dedicated or existing profile
  without a false-green deployment, data write into the pack/profile, or an
  untracked release artifact?
- adjacent contracts: `deployment`, `distribution`, `run-protocol` (case
  boundary only; no identity change)
- evidence seam: temp home/profile/cases + `dsh --dump-config` + `git ls-files`
- not in scope: Windows gating, Desktop/NPM/multi-user, model-quality claims
- triggered policies: `openspec/policies/evidence-and-claims.md`,
  `openspec/policies/simple-reliable-control.md`,
  `openspec/policies/human-decision-boundaries.md` (no human decision is
  automated here)

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/deployment/spec.md` + `openspec/specs/host-boundary/spec.md`
- discovery entry: `bsim setup`, `cordis.patch.yml`, `checks/release/artifact.mjs`
- earliest capture layer: `scripts/bsim/commands/setup.mjs`
