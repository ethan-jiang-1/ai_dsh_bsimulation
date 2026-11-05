# Proposal: dsh-rc5-host-pin

## Why

`vendor/dsh` is pinned at `dsh-v0.2.1-rc.2` while the installed and CI host is
`0.2.1-rc.5`. The spec makes the pinned host the floor of `engines.dsh`, and the
pack gate requires that literal, so a pin-only bump would fail the gate and the
literal-range test. The repo needs one tested baseline that matches the host it
actually runs.

## What Changes

- `vendor/dsh` gitlink, `vendor/MANIFEST.json`, `vendor/README.md`, and the
  `vendor` gate move to `dsh-v0.2.1-rc.5` (commit `b830ec950f…`).
- `engines.dsh` becomes `>=0.2.1-rc.5 <0.3.0`; the distribution spec's pinned
  host and range literals move with it; `release-canary` installs rc.5; the
  generated manual records the rc.5 baseline; 65/67/68 and the probe note align.
- The vendor tree is rebuilt with `dev/vendor-build.sh --clean`; the dev GUI is
  booted on rc.5 and rendered before the pin is committed.
- 明确不做：no pack version bump, no preset/run-protocol/cockpit behavior change,
  no support claim for rc.2–rc.4.

## Capabilities

### New Capabilities

- none: `distribution` already owns the pack's host-compatibility contract.

### Modified Capabilities

- `distribution`: the pinned-host scenario and the bounded-range requirement
  move from `0.2.1-rc.2` to `0.2.1-rc.5`.

## Impact

- Owner files: `vendor/MANIFEST.json`, `vendor/README.md`,
  `checks/gates/vendor.mjs`, `checks/gates/pack.mjs` (fallback),
  `packages/bizsim-pack/package.json#engines.dsh`,
  `openspec/specs/distribution/spec.md` (archive writes), `.github/workflows/release-canary.yml`,
  `docs/guides/65-release.md`, `docs/guides/67-dsh-pack-conformance.md`,
  `docs/guides/68-distribution.md`, `_dist/安装手册.md`, `pnpm-lock.yaml`.
- Compatibility: hosts below rc.5 are refused by `engines.dsh`; run data and
  workspaces are not migrated.
- Acceptance: `pnpm openspec:check`, `pnpm verify`, `pnpm test` green; dev GUI
  boots rc.5 and the page probe reports zero console errors; the manual baseline
  is rc.5.

## Decomposition

- source_issue: `2026-11-05-dsh-rc5-pin`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: one host pin and one compatibility fact (pin = floor).
- not_split_because: splitting pin and floor leaves an intermediate tree whose
  spec, gate, and manifest disagree.
- landing_order: dsh-rc5-host-pin

## Change Focus

- primary owner: `vendor/MANIFEST.json` + `openspec/specs/distribution/spec.md`
- seam: distribution
- bounded question: can rc.5 become the single tested baseline without changing
  pack behavior?
- adjacent contracts: release manual, CI canary, vendor build
- evidence seam: `pnpm verify`/`pnpm test`, page probe, generated manual
- not in scope: pack behavior, run protocol, presets, cockpit data
- triggered policies: none

## Approval

- approver: human: ethan1
- date: 2026-11-05
- decision: approved
- conditions: rc.5 boots the dev GUI and the page probe reports zero console errors
- decision_id: D111

## Routing

- class: protected
- single home: `openspec/specs/distribution/spec.md`
- discovery entry: `docs/00-index.md` + `docs/guides/68-distribution.md`
- earliest capture layer: spec delta; the card records the trigger
