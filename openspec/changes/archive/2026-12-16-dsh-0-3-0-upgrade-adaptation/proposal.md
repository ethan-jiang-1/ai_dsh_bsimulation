# Proposal: dsh-0-3-0-upgrade-adaptation

## Why

`vendor/dsh` and the pack manifest are pinned to `dsh-v0.2.2-rc.5` while upstream has released
`dsh-v0.3.0-rc.2`. DSH 0.3.0 changes the host baseline the pack declares and composes against: the
node range becomes `^24.22.3 || >=26.13.1` (Node 25 excluded), a pack whose `engines.dsh` upper bound
is `<0.3.0` is disabled at startup, two host UI rows the pack disables (`ui-settings-plugins`,
`ui-settings-plugin-inventory`) were deleted, React moved to 19, the pi-ai patch moved to 1.9.0, and
`tool-fs.applyPatch` now defaults to `edit`. This change moves the pin, vendor manifest, workspace
inputs, pack manifest, patch rows, presets, and docs to 0.3.0. Host tool visibility and web route
admission follow in `dsh-0-3-0-host-adaptation`.

## 可观察断言

- 入口: fresh isolated `DSH_HOME` profile install/start of the pack on `dsh` 0.3.0-rc.2 plus
  `pnpm verify --strict-warnings` and `pnpm test` in the repo.
- 看到: the pack row activates on 0.3.0 without `disabling profile plugin row`, `engines.dsh` accepts
  `0.3.0-rc.2` with a `<0.4.0-0` bound, Node 25 is refused, the pack patch lists 23 existing disabled
  rows with no unmatched id, and role presets declare `applyPatch: false`.
- 反例: restore `>=0.2.2-rc.5 <0.3.0`, re-add the two deleted patch rows, or restore the Node
  `>=24.9.0` floor; `pack`/`vendor` gates, `node-version.test.ts`, and distribution/deployment specs
  go red.

## What Changes

- Clean-sync `vendor/dsh` to `dsh-v0.3.0-rc.2` (`3c8592f5417a5cb74e52832ac656260f3a3b58ee`) and update
  `vendor/MANIFEST.json` (tag, commit, all 24 `reviewedUpgradeGuides`) and the vendor/pack gates.
- Move `engines.dsh` to `>=0.3.0-rc.2 <0.4.0-0`, `engines.node` to `^24.22.3 || >=26.13.1`, mirror
  peer ranges, and align root preinstall, `tools/dev/require-node.ts`, and node-version tests.
- Align `pnpm-workspace.yaml` with 0.3.0: pi-ai 1.9.0 patch, `@yao-pkg/pkg` patch, `vendor/im/*`
  workspace globs, undici overrides, release-age exclusions, and build allow-list; move React/types to
  19 and refresh the lockfile.
- Delete `ui-settings-plugins` / `ui-settings-plugin-inventory` from `cordis.patch.yml`; add
  `applyPatch: false` to every preset `tool-fs` row; cut the release line to `0.7.0` (root/pack mirror,
  README/CHANGELOG/release.md, `pnpm export-dist` artifact manifest + generated manual; `R-012`); update
  spec text for the changed pack baseline.
- 明确不做：does not adapt host tool visibility or web route admission (that is
  `dsh-0-3-0-host-adaptation`), does not edit `vendor/dsh` content, add runtime dependencies, keep a
  0.2.2 dual-version path, enable `apply_patch` for roles, or trigger any deferred `T-NNN`.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `platform/distribution`: bounded pack manifest engines for DSH 0.3.0 and Node `^24.22.3 || >=26.13.1`.
- `platform/deployment`: the pack bundle patch disables 23 existing host chrome rows (25 → 23) with no unmatched row id.

## Impact

- Owner files: `vendor/MANIFEST.json`, `checks/gates/vendor.ts`, `checks/gates/pack.ts`, `checks/release/artifact-manifest.json`, `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `tools/dev/require-node.ts`, `tests/checks/dev/node-version.test.ts`, `packages/bizsim-pack/package.json`, `packages/bizsim-pack/cordis.patch.yml`, `packages/bizsim-pack/presets/**/preset.patch.yml`, `packages/bizsim-pack/CHANGELOG.md`, `packages/bizsim-pack/README.md`, README, `_dist/安装手册.md`, docs, snapshots/tests that pin the host baseline
- Compatibility: 0.6.x remains on the previous tag; this release line requires DSH `>=0.3.0-rc.2 <0.4.0-0` and Node `^24.22.3 || >=26.13.1`; 0.3.0 sessions are one-way readable (not shared with 0.2.2 processes).
- Acceptance: `pnpm openspec:check`, `pnpm verify --strict-warnings`, `pnpm test`, pack/profile smoke with `--dump-config` and boot output free of `disabling profile plugin row`.

## Decomposition

- source_issue: `2026-12-15-dsh-0-3-0-upgrade-adaptation`
- change_count: 3
- this_change: 1/3
- carried_issues: none
- why_this_many: the host-generation migration shares one vendor-pin boundary, but the change envelope admits at most two capabilities; the pack/distribution half (`platform/distribution` + `platform/deployment`) lands first, the host/cockpit runtime half (`platform/host-boundary` + `cockpit/projection`) follows in `dsh-0-3-0-host-adaptation`, and the implementation-window `run/gates` event rename closes in `dsh-0-3-0-session-event-adaptation`.
- not_split_because: all three changes share the same vendor pin and must land and close the source issue in one window; the split reflects the OpenSpec capability envelope, not an independent release batch.
- landing_order: dsh-0-3-0-upgrade-adaptation -> dsh-0-3-0-host-adaptation -> dsh-0-3-0-session-event-adaptation

## Change Focus

- primary owner: `vendor/MANIFEST.json`, `packages/bizsim-pack/package.json`, `packages/bizsim-pack/cordis.patch.yml`
- seam: distribution
- bounded question: What must the pin, workspace, pack manifest, patch, and presets change so the pack activates cleanly on DSH 0.3.0-rc.2?
- adjacent contracts: `platform/host-boundary` (typed tools and routes follow in change 2), `platform/deployment`, `agent/orchestration`
- evidence seam: `pnpm verify --strict-warnings`, `pnpm test`, `checks/release/profile-smoke.ts`, `dsh --profile <p> --dump-config`
- not in scope: host `typed-tools.ts`/`routes.ts` adaptation, any `vendor/dsh` edit, dual-version support, runtime dependencies, apply_patch for roles, deferred triggers
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/simple-reliable-control.md`, `openspec/policies/human-decision-boundaries.md`

## Approval

- approver: human: bowhead
- date: 2026-12-15
- decision: approved
- conditions: explicit user instruction to upgrade `vendor/dsh` to `dsh-v0.3.0-rc.2` via clean upstream sync only; `vendor/dsh` stays read-only; isolated `DSH_HOME`; real gates and boot/profile smoke before archive.
- rejected_impact: R-001, R-003, R-004, R-008, R-011, R-012, R-014, R-019, R-059

## Routing

- class: protected
- single home: `vendor/MANIFEST.json` + `packages/bizsim-pack/{package.json,cordis.patch.yml,presets}`
- discovery entry: `AGENTS.md` → `docs/distribution/contract.md` / `docs/distribution/pack-conformance.md`
- earliest capture layer: `pnpm verify` (`vendor`/`pack`) + `tests/checks/dev/node-version.test.ts` + `tests/contracts/*distribution*`
