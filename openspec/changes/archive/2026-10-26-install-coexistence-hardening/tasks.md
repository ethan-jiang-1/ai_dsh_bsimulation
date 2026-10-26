# Tasks

## 1. Test lab and red tests

- [x] 1.1 Add `tests/installation/` helpers and fixtures for temp homes, profile manifests, block-YAML patches, fake/new DSH binaries, and tree snapshots.
- [x] 1.2 Add red tests for blank/tilde/whitespace `DSH_HOME`, data roots inside profile/sessions, init/index inside the pack, two case bins on PATH, and session-id containment.
- [x] 1.3 Add red tests for workspace-controller clean/quoted/no-config/disabled/other-row/unsupported shapes, copied home, tampered pack, file roots, missing roots, and invalid ports.
- [x] 1.4 Add a temp-git artifact test: untracked `src`/`workspace` file is rejected; clean tracked pack passes; dirty export does not replace the handoff.

## 2. Deployment boundaries

- [x] 2.1 Mirror DSH home resolution in `scripts/bsim/env.mjs`; add unit and CLI tests.
- [x] 2.2 Refuse profile/session/workspace/bizsim case roots in `setup`; canonicalize before any write.
- [x] 2.3 Refuse pack/profile run roots in `bsim init` and `bsim index`.
- [x] 2.4 Implement the block-YAML workspace row parser and use it in setup/doctor; remove duplicate-row behavior.
- [x] 2.5 Make `setup.json` and profile-patch writes atomic; validate the whole record before writing; update the setup output for quoting, mode, confinement, and the real DSH command.
- [x] 2.6 Harden doctor: home/profile/digest/root-type/missing-root checks, CLI port range, effective workspace, and no raw fs/Node exceptions.

## 3. Profile coexistence and bundle politeness

- [x] 3.1 Remove global default preset, locale, subagent disables, and `tool-present` from `cordis.patch.yml`; keep only the Agent Teams host rows and HITL/cockpit row.
- [x] 3.2 Implement `--profile-mode auto|dedicated|shared` and `workspaceConfined`; add dedicated defaults and shared no-op behavior.
- [x] 3.3 Preflight one-of-two and existing `bizsim-hitl-answerer` conflicts before installation; report existing bundles.
- [x] 3.4 Add composed-config tests for dedicated and shared profiles, including a non-BizSim preset retaining host defaults.
- [x] 3.5 Update profile-smoke/home-canary to assert shared-mode non-interference and mode persistence.

## 4. Case, resolver, and session guards

- [x] 4.1 Make the shell and Node case-local resolvers skip every case wrapper; test two bins on PATH with a timeout.
- [x] 4.2 Validate `session_id` in state and contain session lookup under `$DSH_HOME/sessions` after realpath.
- [x] 4.3 Document the post-uninstall read path (`BSIM_PACK` or retained CLI) and cover it with a release test.

## 5. Artifact and release

- [x] 5.1 Add the tracked-surface oracle to `checks/release/artifact.mjs` and `export-dist`; update negative tests.
- [x] 5.2 Add the installation matrix as keyless `tests/installation/` coverage and use the existing `DSH_BIN` smoke path for real DSH; keep Windows un-gated.
- [x] 5.3 Run `pnpm verify`, `pnpm test`, `release:smoke` (source + real DSH), `release:home-canary`, `release:upgrade-smoke`, and `release:tag-manifest 0.1.1` on the current tree.

## 6. Docs and contract trace

- [x] 6.1 Update `docs/guides/66-standalone.md`, `67-dsh-pack-conformance.md`, the pack README, and the generated `_dist/安装手册.md` for modes, shared-profile behavior, quoting, and the uninstall read path.
- [x] 6.2 Add the new requirements to `docs/spec-trace.md` with tests that can go red; update `docs/decisions.md` with one line for the coexistence choice.
- [x] 6.3 Record delivery evidence in the change and close BUG-011/012/013 with the actual commands and results.

## Delivery Record

- 外部行为: `bsim setup` now resolves the home like DSH, refuses profile/session/pack data roots, supports dedicated and shared profiles, and records mode/workspace confinement. The bundle no longer sets a global default preset or locale, disables host subagents, or inserts `tool-present`. `bsim doctor` verifies the recorded home/profile/pack digest/directory types/port and the effective workspace row. `bsim init`/`index` refuse the pack, two case bins no longer cycle, session ids cannot escape the sessions root, and the release artifact gate requires a tracked surface.
- 影响面: `scripts/bsim/{env,setup,doctor}.mjs`, `profile-patch.mjs`, `cordis.patch.yml`, `src/lib/{paths,init,session-log,trace,state}.mjs`, the run-local resolver, `checks/release/{artifact,profile-smoke}.mjs`, `tests/installation/`, docs/manual. Windows remains best-effort/un-gated.
- 实际跑了什么: `pnpm verify` PASS (13 gates); `pnpm test` PASS (486); `pnpm test:coverage` PASS (94.30% lines / 79.29% branches / 95.14% functions); `node checks/release/profile-smoke.mjs` PASS (dedicated + shared + standalone); `DSH_BIN=$(command -v dsh) node checks/release/profile-smoke.mjs` PASS (npm DSH 0.2.1-rc.3); `node checks/release/home-canary-smoke.mjs` PASS; `node checks/release/upgrade-smoke.mjs` PASS; `pnpm release:tag-manifest 0.1.1` PASS; `pnpm export-dist` regenerated the tarball and manual; `pnpm openspec:check` PASS.
- 未执行的检查: Windows CI, a real page/model turn against npm DSH, npm registry publication, Desktop app install, multi-user remote Web, and a tag smoke for 0.1.3 (no 0.1.3 tag exists). The real page/model claim remains separate evidence.

## Deviation Register

- none: the distribution delta moved to `host-boundary` because the existing host-boundary spec owns the bundle locale/default statement; the change still spans two capabilities.
- none: the separate "matrix report script" landed as keyless `tests/installation/` plus the existing `DSH_BIN` profile-smoke path instead of a third parallel runner.
