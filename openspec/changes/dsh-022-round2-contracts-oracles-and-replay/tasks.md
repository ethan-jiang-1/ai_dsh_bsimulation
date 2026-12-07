# Tasks

## 1. Host & Client Type/Schema Bridges

- [x] 1.1 Create TS Host Contract Bridge (`tsconfig`, `.d.ts`, and `dsh-host-contracts.spec.mjs`) pinned against built `vendor/dsh` types (`Session`, `tools`, `agent`, `working-directory`, `workspace-controller`, `inspector`) and confirm failure when a signature breaks.
- [x] 1.2 Extend `tests/contracts/dsh-client-contracts.spec.mjs` to recursively inspect all `SlotMap` slot registrations.
- [x] 1.3 Extend `tests/entry/pack-install.entry.mjs` to invoke `dsh --profile bizsim --dump-config-schema` and assert valid Draft 2020-12 JSON with zero BizSim `patch:` warnings.

## 2. In-Memory Client–Host Integration & Property Tests

- [x] 2.1 Create an in-memory HTTP adapter calling real `registerCockpitRoutes` (`tests/helpers/`).
- [x] 2.2 Add a `SlotTestRuntime` + `fast-check` property test file under `tests/contracts/` and register it in `checks/test/whole-client.vitest.config.ts`.

## 3. Probes & DOM/a11y Oracles

- [x] 3.1 Upgrade `probes/e2e/cdp-harness.mjs` (`--remote-debugging-port=0` stdout port parsing; capture HTTP `status >= 400` in `failedRequests`).
- [x] 3.2 Add `--with-network` to `probes/e2e/inspector-dump.mjs` and `--with-inspector` to `probes/analyze/dev-incident.mjs`.
- [x] 3.3 Add `assertAccessibleMarkup` ARIA assertions to `tests/contracts/cockpit-surface-parity.spec.mjs`.
- [x] 3.4 Add `evaluateErrorVisibility`, `evaluateInteractiveNesting`, `anchoredPanelsStressReplay`, and dark + coarse-pointer media replay checks to `probes/e2e/dom-replay.mjs` and unit-test them under `tests/checks/e2e/`.

## 4. Multi-Role Replay, Fault–Trajectory Closure & AST i18n Guard

- [x] 4.1 Add `paceMs` & `childLogs` support to `tests/helpers/snapshot-replay.mjs` plus a parent+child fixture and multi-role `.e2e.mjs` under `tests/evidence/`.
- [x] 4.2 Wire `summarizeSessionLog`/`diagnoseRun` into `tests/evidence/llm-fault-recovery.e2e.mjs` and add a cold descriptorless subagent case to `tests/lib/evidence/trajectory-diagnose.spec.mjs`.
- [x] 4.3 Add state-enum dictionary completeness and AST English UI literal guard to `tests/contracts/cockpit-client.spec.mjs`.

## 5. Documentation & Sighting

- [x] 5.1 Update `docs/engineering/testing.md` and affected `tests/**/README.md` indexes; reconcile `openspec:check` and run targeted & full verification.
- [x] 5.2 Real entry & falsifier verification recorded in Delivery Record.

## Delivery Record

- 外部行为: Repo-side tooling, type/slot/schema contract bridges, in-memory client-host integration (`SlotTestRuntime` + `fast-check`), atomic CDP/Inspector/dev-incident probes, DOM/ARIA/media oracles, multi-role `childFiles` + `paceMs` replay, fault->trajectory closure, and state-enum + AST i18n guards landed with zero edits to `packages/bizsim-pack/`.
- 影响面: - delivery: checks (`checks/types/dsh-host-bridge.d.ts`, `checks/types/tsconfig.host-bridge.json`, `checks/test/whole-client.vitest.config.ts`, `checks/test/suite-census.json`)
  - delivery: tests (`tests/contracts/dsh-host-contracts.spec.mjs`, `tests/contracts/dsh-client-contracts.spec.mjs`, `tests/contracts/dsh-slot-runtime.vitest.ts`, `tests/contracts/cockpit-surface-parity.spec.mjs`, `tests/contracts/cockpit-client.spec.mjs`, `tests/entry/pack-install.entry.mjs`, `tests/helpers/in-memory-host-fetch.mjs`, `tests/helpers/snapshot-replay.mjs`, `tests/evidence/subagent-replay.e2e.mjs`, `tests/evidence/llm-fault-recovery.e2e.mjs`, `tests/fixtures/session/lead-subagent-delegate/`, `tests/lib/evidence/trajectory-diagnose.spec.mjs`, `tests/checks/analyze/dev-incident.test.mjs`, `tests/checks/e2e/cdp-harness.test.mjs`, `tests/checks/e2e/dom-replay-geometry.test.mjs`, `tests/checks/e2e/inspector-dump.test.mjs`)
  - delivery: probes (`probes/e2e/cdp-harness.mjs`, `probes/e2e/inspector-dump.mjs`, `probes/e2e/dom-replay.mjs`, `probes/analyze/dev-incident.mjs`)
  - delivery: docs (`docs/engineering/testing.md`, `tests/contracts/README.md`, `tests/helpers/README.md`, `probes/e2e/README.md`, `probes/analyze/README.md`)
- 验收面: L0, L1, L2
- 证据等级: deterministic test, accepted-contract consistency, controlled observation
- 失败类: host/client API drift, HTTP route wiring mismatch, CDP port race & missed 4xx, hidden/nested/overlapping DOM regressions, dark/coarse contrast regressions, multi-role replay timing bugs, untranslated English UI literals
- 选层理由: Each check sits at the lowest deterministic seam (`tsc --noEmit` in-process, `.spec.mjs` in-process, Vitest `SlotTestRuntime` in jsdom, `dsh-llm-replay` `.e2e.mjs`, `dsh --dump-config-schema` `.entry.mjs`, and DOM replay) without touching `vendor/dsh/` or calling live external LLMs.
- 台阶: Step 1-4 (exports, behavior specs, `SlotTestRuntime` composition, multi-role assembled transcript)
- 实际跑了什么: `pnpm test` (`257` suites / `2482` cases PASS), `pnpm test:client:whole` (`2` files / `41` tests PASS), `pnpm test:page` (`8` views PASS), `node --test tests/entry/pack-install.entry.mjs` (`1/1` PASS), `pnpm verify:fast`, `pnpm openspec:check`
- 证据坐标: `_backlog/issues/2026-12-07-dsh-0-2-2-tooling-round2-hardening.md`, `runtime/e2e/dom/report.json`
- 先红检查: Verified red via TS host bridge virtual negative probes (`code: 123`, invalid `WebRoute.kind`, non-string `inspector.publish`), `SlotMap` invalid-slot controls, `assertAccessibleMarkup` 4 negative HTML controls, `findHardcodedEnglishUiLiterals` TS AST negative falsifiers, `portable-paths` + `doc-structure` pre-fix catches, and `dom-replay` synthetic hidden-error / nested-button unit failures.
- 未执行的检查: none

## Deviation Register

- none: aligned with issue `2026-12-07-dsh-0-2-2-tooling-round2-hardening` plan
