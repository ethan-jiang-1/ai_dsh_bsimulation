# Proposal: profile-ownership

## Why

`bsim setup` writes four rows into the user's profile patch
(`workspace-controller`, `agent-preset-registry`, `locale`, `ui-trajectory`),
can install the pack, and writes those rows **before** it knows the pack is a
profile layer. `locale.preference` is the same field the Settings UI writes, so a
user who switches language leaves a row the product cannot repair; `doctor`
keeps asking for `bsim setup`, which is a no-op because the row already exists.
The only tool that removes the rows (`bsim uninstall`) lives in the package that
`dsh plugin remove` deletes, so the documented uninstall order is required for
the cleanup to exist at all. The docs count three rows while the code removes
four (`ui-trajectory` stays disabled after uninstall).

## What Changes

- `bsim setup` becomes record-only: it ensures the profile exists (thin
  bootstrap), **preflights** that the pack is already a profile layer, then
  records the workspace, port, pack identity and start command. It installs
  nothing, writes no profile patch, and has no dedicated/shared mode. The
  install flags and the mode flags fail with the host command instead.
- `bsim uninstall` removes only the deployment record and prints the
  `dsh plugin --profile <p> remove dsh-bizsim-pack` command. `--legacy-rows`
  removes the four rows written by 0.3.x when their text still matches, so an
  old deployment can be cleaned once; the default never edits a profile.
- `doctor` drops the dedicated/shared, workspace-confinement and preset/locale
  WARNs; it keeps home, profile, roster, pack identity, workspace, port and the
  one-of-two check. A clean deployment is one that has the pack in the roster and
  a workspace record.
- The release smoke runs `bsim uninstall` then `dsh plugin remove` and asserts
  the profile patch is byte-identical afterwards.
- 明确不做：不引入 `Config.volatile()` 设置页；不自动选择 Lead/中文；不迁移旧
  记录之外的数据；不改 run-protocol。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `deployment`: setup records an installed deployment and never edits a profile;
  uninstall removes the record only. Four setup-owned profile-write requirements
  are removed.

## Impact

- Owner files: `packages/bizsim-pack/scripts/bsim/commands/setup.mjs`,
  `uninstall.mjs`, `doctor.mjs`, `scripts/bsim/env.mjs`,
  `checks/release/profile-smoke.mjs`, `tests/cli/setup.test.mjs`,
  `uninstall.test.mjs`, `setup-data.test.mjs`,
  `tests/installation/setup-doctor-boundaries.test.mjs`,
  `openspec/specs/deployment/spec.md`, `docs/spec-trace.md`,
  `docs/guides/66-standalone.md`, `docs/guides/68-distribution.md`,
  `packages/bizsim-pack/README.md`, `checks/release/export-dist.mjs`.
- Compatibility: a 0.3.x deployment keeps its rows until `bsim uninstall
  --legacy-rows`; a new deployment gets no rows. `setup --install/--link/
  --from-tarball` stops installing; the error names the host command. A profile
  that relied on the product's Lead default now selects Lead through the client,
  which already sends `agentPreset: 'lead'`.
- Acceptance: setup on a clean profile with the pack absent fails before any
  write; setup with the pack installed leaves `cordis.patch.yml` byte-identical;
  uninstall leaves it byte-identical; the release smoke proves the pair.

## Decomposition

- source_issue: `2026-11-02-distribution-conformance`
- change_count: 3
- this_change: 2/3
- carried_issues: none
- why_this_many: three review boundaries — contract/vocabulary, lifecycle ownership, docs/history.
- not_split_because: setup, uninstall, doctor, the profile-write requirements and the smoke are one behavior; splitting them would leave the spec and the code disagreeing mid-sequence.
- landing_order: 1/3 → 2/3 → 3/3

## Change Focus

- primary owner: deployment lifecycle
- seam: distribution
- bounded question: who writes the profile, and what does uninstall own?
- adjacent contracts: distribution (install surface), run-protocol (state owner)
- evidence seam: `tests/cli/setup.test.mjs`, `tests/cli/uninstall.test.mjs`, `checks/release/profile-smoke.mjs`
- not in scope: session evidence, run state, preset composition, npm publication
- triggered policies: openspec/policies/evidence-and-claims.md, openspec/policies/simple-reliable-control.md

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/deployment/spec.md` + `docs/guides/68-distribution.md`
- discovery entry: `AGENTS.md` entry chain → 68
- earliest capture layer: the setup preflight and the profile-byte tests
