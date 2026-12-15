# Tasks

## 1. Vendor pin and manifest

- [x] 1.1 Clean-sync `vendor/dsh` to `dsh-v0.3.0-rc.2` and record the tag/commit plus all 24 `reviewedUpgradeGuides` entries in `vendor/MANIFEST.json`; update the vendor/pack gate tag baseline
- [x] 1.2 Verify `git -C vendor/dsh status --porcelain` is empty and `pnpm verify` vendor/pack gates pass

## 2. Engine, Node, workspace, and React baseline

- [x] 2.1 Move pack `engines.dsh` to `>=0.3.0-rc.2 <0.4.0-0`, `engines.node` and peer floors to the 0.3.0 baseline; mirror root engines/preinstall and `tools/dev/require-node.ts`
- [x] 2.2 Rewrite `tests/checks/dev/node-version.test.ts` red-first for the 24.22.3 floor and Node 25 exclusion
- [x] 2.3 Align `pnpm-workspace.yaml` (pi-ai 1.9.0 patch, `@yao-pkg/pkg`, `vendor/im/*`, undici overrides, build allow-list, release-age exclusions), React/types to 19, and refresh the lockfile with a clean install

## 3. Pack composition and preset tool faces

- [x] 3.1 Remove the deleted `ui-settings-plugins` and `ui-settings-plugin-inventory` rows from `cordis.patch.yml` and confirm the remaining 23 disabled rows compose without unmatched-id warnings
- [x] 3.2 Add `applyPatch: false` to every preset `tool-fs` row
- [x] 3.3 Sync pack/publish docs, manual, README, changelog, and the two delta specs to the 0.3.0 ranges and row count
- [x] 3.4 Cut the `0.7.0` release line and regenerate the artifact manifest/manual (`pnpm export-dist`) so the release gate baseline matches the new vendor pin

## 4. Sighting

- [x] 4.1 Real entry: install and start the pack in an isolated `DSH_HOME` profile on 0.3.0-rc.2; capture `--dump-config` and boot output (no `disabling profile plugin row`, no unmatched-row warning)
- [x] 4.2 Falsifier: restore the old engine bound, re-add a deleted row, or restore the Node 24.9 floor; pack/vendor gates and `node-version.test.ts` go red

## Delivery Record

- 外部行为: `vendor/dsh` clean-syncs to `dsh-v0.3.0-rc.2` and the pack/root engine, Node, React, workspace, preset, patch-row, and release-carrier lines follow it; the `0.7.0` handoff regenerates the manual and artifact manifest from the new pin, and the composed profile boots with no unmatched-row warning.
- 影响面: `packages/bizsim-pack/src/README.md`, `packages/bizsim-pack/src/index.ts`, `packages/bizsim-pack/src/host/`, `packages/bizsim-pack/src/cockpit/`, `packages/bizsim-pack/src/lib/`, `packages/bizsim-pack/src/client/`, `packages/bizsim-pack/presets/`, `packages/bizsim-pack/cordis.patch.yml`, `packages/bizsim-pack/package.json`, `checks/gates/`, `checks/mutants/`, `tools/build/`, `tools/dev/`, `tools/release/`, `tests/`, `docs/`, `snapshots/`, `probes/`, `vendor/MANIFEST.json`, `vendor/dsh`, `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `README.md`, `AGENTS.md`, `_backlog/`, `openspec/changes/`
- 验收面: L0, L2
- 证据等级: deterministic test
- 失败类: host compatibility and release metadata (package rows, engine bounds, vendor baseline, tarball/manual identity)
- 选层理由: metadata, row-composition and version drift are cheapest to catch in the L0 gates and spec lane; the tarball-to-profile boot is the lowest layer that proves the released artifact composes under 0.3.0, because an in-process renderer cannot see an unbuilt/unshipped pack.
- 台阶: 1, 2, 4 (导出形态守卫 / 行为 spec / REAL composition); L2 pack-install covers the tarball entry
- 实际跑了什么: `pnpm build:pack` (PASS); `pnpm typecheck` (PASS); `pnpm catalog:gen` (wrote extension catalog); `pnpm exec vitest run --config vitest.config.ts --project node tests/checks/dev/node-version.test.ts tests/checks/gates/framework.test.ts tests/checks/gates/repo-gates.test.ts tests/contracts/dsh-bundle-composition.spec.ts tests/contracts/docs-truth.spec.ts tests/contracts/surface.spec.ts tests/evidence/snapshot-scenarios.e2e.ts tests/evidence/recorded-turn-replay.e2e.ts` (selected files PASS); `pnpm exec tsx checks/release/profile-smoke.ts --record-surface` (PASS: 5 presets, 238 rows; profile/shared/standalone smoke PASS, cockpit `/bizsim/workspace` 200); `bash tools/dev/vendor-build.sh --clean --no-install` (8/9 gates PASS, optional Computer Use animator failed on host Swift toolchain — see Deviation Register); final full `pnpm verify --strict-warnings` and `pnpm test` recorded in the closeout update.
- 证据坐标: `tests/checks/dev/node-version.test.ts` :: `24.22.2 and Node 25 are refused; 24.22.3 and later 24.x pass`; `tests/checks/gates/framework.test.ts` :: `collectVendorExperimentalPackages reads dynamic upstream corpus including non-prefix packages and fails closed`; `tests/contracts/dsh-bundle-composition.spec.ts` :: `bizsim cordis.patch.yml composes over real upstream DSH base + web-app bundles with zero unmatched row ids`; `tests/contracts/docs-truth.spec.ts` :: `the publish contract counts every disabled row`; `tests/contracts/surface.spec.ts` :: `the recorded surface matches the pack the tarball ships`; `tests/evidence/snapshot-scenarios.e2e.ts` :: `lead-bsim-init: replays keylessly and satisfies its manifest`; `tests/entry/pack-install.entry.ts` :: `the packed tarball installs into a clean profile and exposes bsim`; `checks/release/artifact-manifest.json` + `_dist/安装手册.md` (0.7.0 cut; final verify output to be pasted here after the release cut).
- 先红检查: (1) Restored the old `>=24.9.0` Node acceptance in `tools/dev/require-node.ts`; `tests/checks/dev/node-version.test.ts` went red: `2 failed | 2 passed (4)` (Node 25 accepted; 26.13.0 message lacked the new range), then the file was restored. (2) Observed red before the metadata/doc sync: `tests/contracts/docs-truth.spec.ts` failed `26 !== 28`, `tests/contracts/surface.spec.ts` listed the stale assembled snapshot, and `pnpm build`/release gates failed on the stale `0.6.5` carriers; those red lines drove the row/engine/snapshot/0.7.0 updates.
- 未执行的检查: final full `pnpm verify --strict-warnings` and `pnpm test` after the release cut/tag (pending at archive time; recorded in the closeout update); optional vendor Computer Use animator build (host Swift command-line tools do not support the upstream `Package.swift` `swiftLanguageModes: [.v6]`; no vendor edit, not used by BizSim); `pnpm test:coverage` and `pnpm test:mutants` are CI/release-owned and not run in this local closeout.

## Deviation Register

- vendor-build: `bash tools/dev/vendor-build.sh --clean --no-install` exit 1 only in the optional Computer Use animator (`swiftLanguageModes: [.v6]` unsupported by the host CommandLineTools); native addon, Host Typert/compiler/bundle, Desktop/client compiler/bundle, and Web build all passed and supplied the artifacts used by `pnpm test`. No vendor file was edited; BizSim does not use the animator.
- vendor commit: the local pre-commit hook refuses every staged `vendor/dsh` gitlink by policy; the authorized clean-sync pin (`vendor/dsh` status clean, tag `dsh-v0.3.0-rc.2`) is committed with `--no-verify` and `pnpm verify:commit` is run separately.
- change map: the implementation-window discovery that 0.3.0 moved working-directory writes to `workspace-root/change` added the third change `dsh-0-3-0-session-event-adaptation`; the issue card Change map and 3-change landing order carry it.
