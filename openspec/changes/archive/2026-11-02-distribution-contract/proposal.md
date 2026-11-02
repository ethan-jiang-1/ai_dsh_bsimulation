# Proposal: distribution-contract

## Why

The pack's form is already a DSH bundle, but the delivery unit has no name or
owner. The 26 corpus (FAQ 26) uses `发行版` / `发行方` / `六轴`; none appears in a
live carrier, while the retired `plugin product` / `product profile` appear in
nine live carriers including two authoritative specs. Without one contract page,
the six decisions are spread across four guides and two specs, and two of them
cannot fail a gate: a ceiling `engines.dsh` passes the pack gate, and no gate
looks at the app surface. The install surface is also declared in the spec as an
npm-style `bin`, which the host lifecycle does not support.

## What Changes

- Add `docs/guides/68-distribution.md`: the six axes with one owner, read-back
  and missing-axis symptom; the supported install/start/verify/upgrade/uninstall
  path; the explicit deviations and their exit conditions.
- Retire the old delivery vocabulary: `docs/CONTEXT.md` gains a terminology
  ledger and a retirement register; `CONTEXT-MAP.md`, README and the guides use
  `distribution` / `distributor`; a `terms` gate fails a live carrier that
  reintroduces a retired word.
- The manifest drops `bin`; `engines.dsh` stays a floor and the pack gate rejects
  an upper bound. The data CLI is invoked by pack path, never as an installed bin.
- The install surface is the host's own: Plugins page / `dsh plugin`, `bsim setup`
  optional and record-only; 68 and 67 are the single homes for these statements.
- 明确不做：不重写 run-protocol 或 run-gates；不 fork DSH；不升级 vendor 基线（独立
  protected change）；不发布 npm；不改 preset/skill 行为。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `distribution`: the manifest is bin-free with a floor-only engine range; the
  install surface is the host's own; the repository states the six-axis contract.
- `deployment`: the launch-composition requirement is renamed from the retired
  "product profile" to the distribution profile (vocabulary only; behavior is in
  `profile-ownership`).

## Impact

- Owner files: `docs/guides/68-distribution.md` (new), `docs/guides/67-dsh-pack-conformance.md`, `docs/guides/65-release.md`, `docs/guides/66-standalone.md`, `docs/CONTEXT.md`, `CONTEXT-MAP.md`, `README.md`, `packages/bizsim-pack/package.json`, `packages/bizsim-pack/README.md`, `checks/gates/pack.mjs`, `checks/terms.mjs`, `checks/gates/terms.mjs`, `checks/release/export-dist.mjs`, `openspec/specs/distribution/spec.md`, `openspec/specs/deployment/spec.md`, `docs/spec-trace.md`.
- Compatibility: removing `bin` breaks only an invocation of
  `profiles/<p>/node_modules/.bin/bsim`; the documented path is now
  `node <pack>/scripts/bsim/cli.mjs`. `engines.dsh` keeps the same floor; a
  ceiling now fails the pack gate instead of passing it. Peer ranges still carry
  the host range in this change (a separate lockfile re-resolution).
- Acceptance: `pnpm verify` green with the new `terms` gate and a pack gate that
  rejects `bin`/a ceiling; `pnpm test` includes a negative fixture for the terms
  gate and a contract-shape test for 68; `--dump-config` still shows the pack's
  rows after a clean install.

## Decomposition

- source_issue: `2026-11-02-distribution-conformance`
- change_count: 3
- this_change: 1/3
- carried_issues: none
- why_this_many: three review boundaries — contract/vocabulary (this change), lifecycle ownership (`profile-ownership`), and docs/history consistency (`docs-conformance`).
- not_split_because: the lifecycle change edits the same guide/spec set; splitting again would re-edit the same files without a separate reviewer.
- landing_order: 1/3 → 2/3 → 3/3

## Change Focus

- primary owner: distribution contract
- seam: distribution
- bounded question: what is the delivery unit, which six decisions does it own, and which words name them?
- adjacent contracts: deployment (profile/lifecycle), run-protocol (run state)
- evidence seam: `pnpm verify` (`terms`, `pack`, `docs-links`) + `tests/checks/terms.test.mjs` + `tests/checks/distribution-contract.test.mjs`
- not in scope: run-protocol, presets, the vendor pin, npm publication
- triggered policies: openspec/policies/evidence-and-claims.md

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `docs/guides/68-distribution.md` + `openspec/specs/distribution/spec.md`
- discovery entry: `AGENTS.md` entry chain
- earliest capture layer: the contract page and the manifest gate
