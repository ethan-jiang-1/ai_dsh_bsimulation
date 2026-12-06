# Tasks

## 1. Front-load Test Assets (Red First)

- [x] 1.1 Add failing short-name subagent resolution tests (`started subagent <name>` + `block.meta.name` → `subagentCatalog` `id || name` UUID resolution, plus historical UUID fallback) in `tests/contracts/cockpit-expert-onboarding.spec.mjs` and `tests/contracts/dsh-whole-client.vitest.ts`; add `subagent/catalog` payload v3 compatibility tests in `tests/lib/evidence/trajectory-diagnose.spec.mjs`.
- [x] 1.2 Update contract assertions for `0.2.2` target behavior (`tests/contracts/presets.spec.mjs`, `tests/contracts/dsh-bundle-composition.spec.mjs`, `tests/contracts/transcript-detail-default.spec.mjs`) and confirm they fail red before W1/W2 implementation.

## 2. W1 — Host Pin, Node 24.9+, Build Simplification, and CI

- [x] 2.1 Update `vendor/MANIFEST.json` (`dsh-v0.2.2-rc.5`, `9c2670d3bce5275e0d1610272958121af87787bb`, all 7 new `reviewedUpgradeGuides`), `vendor/README.md`, `checks/gates/vendor.mjs`, `checks/gates/pack.mjs`, and `checks/release/artifact-manifest.json`.
- [x] 2.2 Simplify `tools/dev/vendor-build.sh` to invoke upstream `build:artifacts` + manifest entry check, retire legacy `vendor-typert-emit.mjs` and `vendor-host-bundle.config.ts`, and sync `tools/dev/README.md`.
- [x] 2.3 Bump root `package.json` and `packages/bizsim-pack/package.json` to `0.6.0`, `engines.dsh: ">=0.2.2-rc.5 <0.3.0"`, `engines.node: ">=24.9.0"`, `peerDependencies: ">=0.2.2-rc.5"`, `packageManager: "pnpm@11.28.5"`; run `pnpm install` (zero peer mismatch warnings); update `.github/workflows/release-canary.yml` (all 5 jobs to `node-version: 24`, `dsh-page` to `@deepseek-ai/dsh@0.2.2-rc.5`).

## 3. W2 — Pack Runtime, Presets, and Client

- [x] 3.1 Update `packages/bizsim-pack/presets/lead/preset.patch.yml` (remove `tool-subagent-list-agents`, set `tool-subagent-control` `config.interrupt: false`) and `packages/bizsim-pack/cordis.patch.yml` (disable `skill-office`, `ui-agent-team`, `ui-brand-official`, keep `fs-observation-policy` default off).
- [x] 3.2 Upgrade `packages/bizsim-pack/src/client/surfaces/tool-views.mjs` (`extractSubagentRef` + `subagentCatalog` `id || name` UUID resolution) and rebuild `packages/bizsim-pack/client/client.js` via `pnpm build:client`.
- [x] 3.3 Sync `docs/architecture/roles-and-pev.md` and verify Lead skills / `scaffold/templates/run/reference/OPERATIONS.md` align with `0.2.2`.

## 4. W3 — Probes, Tests, and Snapshot Refreshes

- [x] 4.1 Update `checks/release/profile-smoke.mjs`, `probes/eval/run.mjs`, and `probes/session/follow-probe.mjs` for `0.2.2`.
- [x] 4.2 Fix N-1 (`scrollIntoView` polyfill) and N-2 in `tests/contracts/dsh-whole-client.vitest.ts`; update `checks/test/suite-census.json` (`pnpm test:census`).
- [x] 4.3 Re-record `snapshots/surface/assembled.json` (`pnpm run surface:record`), refresh `snapshots/session/lead-short/*` (`BSIM_SNAPSHOT_REFRESH=1`) and `snapshots/session/lead-bsim-init/workspace.expected/` (`0.6.0`); verify all 6 `tests/evidence/*.e2e.mjs` pass keylessly.

## 5. W4 — Docs, Release Export, and Mutant Baseline

- [x] 5.1 Update `tools/release/manual-facts.mjs` and `tools/release/export-dist.mjs` (derive `enginesNode` from manifest, update `agent-team` wording, add `0.2.2` one-way session-store upgrade note); sync `README.md`, `packages/bizsim-pack/{README,CHANGELOG}.md`, `docs/distribution/{contract,release}.md`, and `probes/e2e/README.md` (`docs/reference/spec-trace.md` new row lands together with `openspec:archive` after user review).
- [ ] 5.2 After user review & branch commit: run clean `pnpm export-dist` and `pnpm test:mutants --record-baseline` (pre-commit tarball + manual already exported via `--allow-dirty` and verified).

## 6. W5 — Sighting & Full Verification

- [x] 6.1 Run repo gates & suites: `pnpm typecheck`, `pnpm verify --skip-pack --strict-warnings` (0 errors; only 3 dirty-tree release warnings prior to commit), `pnpm verify` (`pack-artifact` + `pack-install` PASS), `pnpm test:coverage` + `pnpm posttest:coverage` (2410/2414 PASS; only 4 pre-commit/pre-archive settlement assertions remain), `pnpm test:client:whole` (11/11 PASS), `node checks/release/profile-smoke.mjs` (3/3 smokes PASS), and `bash tools/dev/vendor-build.sh`.
- [x] 6.2 Real entry: installed `_dist/dsh-bizsim-pack-0.6.0.tgz` with global `dsh@0.2.2-rc.5` into an isolated temporary `DSH_HOME`, verified `--dump-config`, `bsim doctor`, `bsim init`, Web boot (`bootPayloadProblems === []`), HTTP `GET /bizsim/workspace` + `POST /bizsim/cases` (200, `case-e2e-022`), real Chrome `probes/e2e/dom-replay.mjs` (`ok: true`), and real Chrome + global `dsh@0.2.2-rc.5` `probes/e2e/dsh-page.mjs` (`ok: true`, 11/11 checks PASS); `~/.dsh` and port `3080` untouched and `vendor/dsh` 100% clean.
- [x] 6.3 Falsifier: confirmed red-first controls on `extractSubagentRef`, `tool-subagent-list-agents`, `dsh-bundle-composition`, and `transcript-detail-default` went red before W2 fix and green (52/52 PASS) after fix.

## Delivery Record

- 外部行为: 将 `dsh-bizsim-pack` 升级至 `0.6.0` 并彻底迁移到 DSH `0.2.2-rc.5` + Node `>=24.9.0`（含 pin、构建链化简、Lead 预设、宿主组合净化、`ExpertToolCard` 短名解析、全量快照与 `_dist/` 发布手册）
- 影响面: `.github/workflows/release-canary.yml`, `README.md`, `_backlog/issues/2026-12-06-dsh-0-2-2-migration.md`, `_backlog/research/2026-12-06-dsh-0-2-2-upgrade-assessment/README.md`, `_backlog/research/2026-12-06-dsh-0-2-2-upgrade-assessment/dsh-0-2-2-upgrade-assessment.md`, `_backlog/research/README.md`, `_dist/安装手册.md`, `checks/gates/pack.mjs`, `checks/gates/vendor.mjs`, `checks/release/artifact-manifest.json`, `checks/release/profile-smoke.mjs`, `checks/test/suite-census.json`, `docs/architecture/roles-and-pev.md`, `docs/distribution/contract.md`, `docs/distribution/release.md`, `package.json`, `packages/bizsim-pack/CHANGELOG.md`, `packages/bizsim-pack/README.md`, `packages/bizsim-pack/client/client.js`, `packages/bizsim-pack/cordis.patch.yml`, `packages/bizsim-pack/package.json`, `packages/bizsim-pack/presets/lead/preset.patch.yml`, `packages/bizsim-pack/src/client/surfaces/tool-views.mjs`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `probes/e2e/README.md`, `probes/eval/run.mjs`, `probes/session/follow-probe.mjs`, `snapshots/session/lead-bsim-init/workspace.expected/runs/.bizsim.json`, `snapshots/session/lead-bsim-init/workspace.expected/runs/case-auth-test/RUN_RECORD.md`, `snapshots/session/lead-bsim-init/workspace.expected/runs/case-auth-test/state.json`, `snapshots/session/lead-short/system-prompt.expected.md`, `snapshots/session/lead-short/tool-schemas.expected.json`, `snapshots/surface/assembled.json`, `tests/contracts/cockpit-expert-onboarding.spec.mjs`, `tests/contracts/dsh-bundle-composition.spec.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`, `tests/contracts/presets.spec.mjs`, `tests/contracts/transcript-detail-default.spec.mjs`, `tests/lib/evidence/trajectory-diagnose.spec.mjs`, `tools/dev/README.md`, `tools/dev/vendor-build.sh`, `tools/release/export-dist.mjs`, `tools/release/manual-facts.mjs`, `vendor/MANIFEST.json`, `vendor/README.md`, `vendor/dsh`
- 验收面: L0, L1, L2, L3
- 证据等级: deterministic test, controlled observation
- 失败类: host pin / loader composition / preset schema / client short-name subagent resolution / replay snapshot / release tarball install / real Chrome Web UI boot
- 选层理由: in-process DSH runtime specs (`dsh-bundle-composition`, `dsh-whole-client`, `cockpit-expert-onboarding`), keyless host replay (`recorded-turn-replay`, `snapshot-scenarios`, `eval-self-check`), clean-profile release smoke (`profile-smoke`), global `dsh@0.2.2-rc.5` isolated tarball install + HTTP check, and real Chrome `dom-replay` + `dsh-page` cover every failure class end-to-end without requiring live LLM keys
- 台阶: 1-5
- 实际跑了什么:
  - `node checks/verify/typecheck.mjs` → PASS
  - `node checks/verify/verify.mjs --skip-pack --strict-warnings` → 0 errors (all 21 local gates PASS; only 3 dirty-tree release warnings prior to commit)
  - `node checks/release/profile-smoke.mjs --record-surface` → PASS (`profile smoke` + `shared smoke` + `standalone smoke` all PASS; recorded 5 presets / 208 rows)
  - `pnpm test:coverage` + `pnpm posttest:coverage` → 245 files / 2414 cases executed; 2410 PASS, coverage PASS (host 101 files, client 39 files); only 4 pre-commit/pre-archive settlement failures (`mutants.test.mjs`, `artifact-manifest.test.mjs`, `install-literals.test.mjs`, `engine-range-authority.spec.mjs`)
  - `node checks/test/run-whole-client.mjs` → 11/11 PASS (0 errors, 0 unhandled exceptions)
  - `node --import ./checks/test/preload.mjs --test tests/evidence/*.e2e.mjs` → 6/6 PASS (including 3 negative controls)
  - `node --import ./checks/test/preload.mjs --test tests/checks/eval/eval-runner.test.mjs tests/checks/eval/eval-self-check.test.mjs` → 7/7 PASS (`replay dsh-sdk-replay ok`)
  - Global `dsh@0.2.2-rc.5` isolated tarball E2E smoke → PASS (`--dump-config`, `bsim doctor`, `bsim init`, Web boot `bootPayloadProblems === []`, `GET /bizsim/workspace` 200, `POST /bizsim/cases` 200 with `case-e2e-022`)
  - `node probes/e2e/dom-replay.mjs --out runtime/e2e/dom/replay.png` → `ok: true` (real Chrome 390px + 1280px, 0 exceptions)
  - `node probes/e2e/dsh-page.mjs --dsh-bin /Users/bowhead/.nvm/versions/node/v24.23.0/bin/dsh` → `ok: true` (11/11 live browser checks PASS on global `dsh@0.2.2-rc.5`)
- 证据坐标: `runtime/e2e/dom/report.json`, `runtime/e2e/dsh-page/report.json`, `runtime/reports/verify/2026-12-06T15-02-04-921Z.json`, `_backlog/research/2026-12-06-dsh-0-2-2-upgrade-assessment/dsh-0-2-2-upgrade-assessment.md`
- 先红检查: Stage 1 baseline red on `vendor` pin, `tool-subagent-list-agents` (6 replay e2e), `profile-smoke` (agent-team), `probes/eval` (`ask_user_question`), `transcript-detail-default` (`foldedReplies`), and newly added front-loaded tests (`cockpit-expert-onboarding`, `presets`, `dsh-bundle-composition`) all proven red before W2 and green (52/52 PASS) after W2
- 未执行的检查: `pnpm test:mutants --record-baseline` (requires clean committed git tree — fails fast on dirty tree by design), post-commit `pnpm export-dist` + `pnpm verify --strict-warnings`, and post-review `pnpm openspec:archive dsh-0-2-2-host-migration --issue 2026-12-06-dsh-0-2-2-migration --close --review user` (awaiting human review sign-off for `class: protected`)

## Deviation Register

- none: all scope matches `2026-12-06-dsh-0-2-2-migration` and `openspec/specs/` 2-capability delta budget (`platform/distribution` + `platform/host-boundary`)
