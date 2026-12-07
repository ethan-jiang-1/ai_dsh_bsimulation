# Tasks

## 1. Host & Client Type/Schema Bridges

- [ ] 1.1 Create TS Host Contract Bridge (`tsconfig`, `.d.ts`, and `dsh-host-contracts.spec.mjs`) pinned against built `vendor/dsh` types (`Session`, `tools`, `agent`, `working-directory`, `workspace-controller`, `inspector`) and confirm failure when a signature breaks.
- [ ] 1.2 Extend `tests/contracts/dsh-client-contracts.spec.mjs` to recursively inspect all `SlotMap` slot registrations.
- [ ] 1.3 Extend `tests/entry/pack-install.entry.mjs` to invoke `dsh --profile bizsim --dump-config-schema` and assert valid Draft 2020-12 JSON with zero BizSim `patch:` warnings.

## 2. In-Memory Client–Host Integration & Property Tests

- [ ] 2.1 Create an in-memory HTTP adapter calling real `registerCockpitRoutes` (`tests/helpers/`).
- [ ] 2.2 Add a `SlotTestRuntime` + `fast-check` property test file under `tests/contracts/` and register it in `checks/test/whole-client.vitest.config.ts`.

## 3. Probes & DOM/a11y Oracles

- [ ] 3.1 Upgrade `probes/e2e/cdp-harness.mjs` (`--remote-debugging-port=0` stdout port parsing; capture HTTP `status >= 400` in `failedRequests`).
- [ ] 3.2 Add `--with-network` to `probes/e2e/inspector-dump.mjs` and `--with-inspector` to `probes/analyze/dev-incident.mjs`.
- [ ] 3.3 Add `assertAccessibleMarkup` ARIA assertions to `tests/contracts/cockpit-surface-parity.spec.mjs`.
- [ ] 3.4 Add `evaluateErrorVisibility`, `evaluateInteractiveNesting`, `anchoredPanelsStressReplay`, and dark + coarse-pointer media replay checks to `probes/e2e/dom-replay.mjs` and unit-test them under `tests/checks/e2e/`.

## 4. Multi-Role Replay, Fault–Trajectory Closure & AST i18n Guard

- [ ] 4.1 Add `paceMs` & `childLogs` support to `tests/helpers/snapshot-replay.mjs` plus a parent+child fixture and multi-role `.e2e.mjs` under `tests/evidence/`.
- [ ] 4.2 Wire `summarizeSessionLog`/`diagnoseRun` into `tests/evidence/llm-fault-recovery.e2e.mjs` and add a cold descriptorless subagent case to `tests/lib/evidence/trajectory-diagnose.spec.mjs`.
- [ ] 4.3 Add state-enum dictionary completeness and AST English UI literal guard to `tests/contracts/cockpit-client.spec.mjs`.

## 5. Documentation & Sighting

- [ ] 5.1 Update `docs/engineering/testing.md` and affected `tests/**/README.md` indexes; reconcile `openspec:check` and run targeted & full verification.
- [ ] 5.2 Real entry & falsifier verification recorded in Delivery Record.

## Delivery Record

- 外部行为: Change 1 opened (implementing Round 2 repo-side contract bridges, in-memory SlotTestRuntime integration, probe/DOM/a11y oracles, multi-role replay, and AST i18n guards)
- 影响面: - delivery: docs (change opened; implementation follows in `checks/types/`, `checks/test/`, `tests/`, `probes/`, and `docs/engineering/testing.md`)
- 验收面: L0
- 证据等级: deterministic test
- 失败类: host/client API drift, HTTP route wiring mismatch, CDP port race & missed 4xx, hidden/nested/overlapping DOM regressions, multi-role replay timing bugs, untranslated English UI literals
- 选层理由: Each check sits at the lowest deterministic seam (`tsc --noEmit`, `.spec.mjs` in-process, Vitest `SlotTestRuntime` in jsdom, `dsh-llm-replay` `.e2e.mjs`, and DOM replay harness) without launching live Chrome or calling external LLMs inside `pnpm test`.
- 台阶: Step 1-4 (exports, behavior specs, SlotTestRuntime composition, multi-role assembled transcript)
- 实际跑了什么: `pnpm openspec:check` at change open (full verification runs on landing)
- 证据坐标: `_backlog/issues/2026-12-07-dsh-0-2-2-tooling-round2-hardening.md`
- 先红检查: Planned at landing (TS host bridge compile error, in-memory 400 assertion, DOM oracle failure injection, AST i18n literal failure)
- 未执行的检查: `pnpm test`, `pnpm verify:fast`, `pnpm test:client:whole`, `pnpm test:page` (awaiting implementation landing)

## Deviation Register

- none: aligned with issue `2026-12-07-dsh-0-2-2-tooling-round2-hardening` plan
