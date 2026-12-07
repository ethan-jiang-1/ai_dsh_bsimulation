# Proposal: dsh-022-round2-contracts-oracles-and-replay

## Why

Round 1 established client type bridging, basic `SlotRegistry` verification, single-session `dsh-llm-replay`, and initial CDP/DOM probes, yet 5 high-leverage repo-side DSH `0.2.2-rc.5` capabilities remain disconnected:
1. Host contracts (`Context`, `Session`, `PreToolDecision`, `workspace-controller`, `inspector`) have no TS compiler virtual bridge like the client, `dsh-client-contracts.spec.mjs` only inspects one slot, and `pack-install.entry.mjs` never runs native `--dump-config-schema`.
2. Whole-client tests rely on a static `makeBizSimFetchStub` rather than driving real `registerCockpitRoutes` via an in-memory HTTP bridge alongside `SlotTestRuntime` and multi-property `fast-check` fuzzing.
3. `cdp-harness.mjs` still allocates CDP ports in two steps (`allocateFreePort()` then `--remote-debugging-port`) and only flags HTTP `>= 500`, `inspector-dump.mjs` lacks `--with-network`, `dev-incident.mjs` lacks `--with-inspector`, `cockpit-surface-parity.spec.mjs` lacks ARIA assertions, and `dom-replay.mjs` lacks alert/error visibility, interactive nesting, `anchoredPanels` stress, and dark/coarse-pointer checks.
4. `snapshot-replay.mjs` supports `childFiles` with zero callers and lacks `paceMs`, `llm-fault-recovery.e2e.mjs` does not feed replays through `summarizeSessionLog`/`diagnoseRun`, `trajectory-diagnose.spec.mjs` lacks a cold descriptorless subagent case, and `cockpit-client.spec.mjs` lacks full enum & AST hardcoded-English UI literal guards.

## 可观察断言

- 入口: Maintainers running `pnpm test:spec`, `pnpm test:checks`, `pnpm test:client:whole`, `pnpm test:page`, `pnpm openspec:check`, and `probes/e2e/` / `probes/analyze/` CLIs.
- 看到: TS host bridge fails compile if DSH host signatures drift; `SlotTestRuntime` + in-memory real `registerCockpitRoutes` passes `pnpm test:client:whole` with `fast-check`; `dom-replay.mjs` and `cockpit-surface-parity.spec.mjs` fail on hidden error alerts, nested interactive controls, missing ARIA attributes, or overflowing anchored panels; `subagent-replay.e2e.mjs` drives parent+child multi-role replay via `childFiles`+`paceMs`; `cockpit-client.spec.mjs` catches untranslated English UI strings and missing state-enum keys.
- 反例: Break a signature in `checks/types/` bridge or add an untranslated literal `<span>Loading error</span>` in `packages/bizsim-pack/src/client/` or inject HTTP 400 in in-memory fetch; the corresponding contract/spec fails red before any browser launches.

## What Changes

- Add TS Host Contract Bridge (`tsconfig` + `.d.ts` + `.spec.mjs`), extend `SlotMap` walk across all slots in `tests/contracts/dsh-client-contracts.spec.mjs`, and add `--dump-config-schema` inspection to `tests/entry/pack-install.entry.mjs`.
- Add in-memory `registerCockpitRoutes` HTTP bridge helper and Vitest `SlotTestRuntime` + `fast-check` property test file under `checks/test/whole-client.vitest.config.ts`.
- Upgrade `probes/e2e/cdp-harness.mjs`, `probes/e2e/inspector-dump.mjs`, `probes/analyze/dev-incident.mjs`, `tests/contracts/cockpit-surface-parity.spec.mjs`, and `probes/e2e/dom-replay.mjs` (+ unit checks).
- Upgrade `tests/helpers/snapshot-replay.mjs` (`paceMs` + `childLogs`), add parent+child subagent replay fixture and E2E spec, wire `summarizeSessionLog`/`diagnoseRun` into `tests/evidence/llm-fault-recovery.e2e.mjs`, add cold subagent test in `tests/lib/evidence/trajectory-diagnose.spec.mjs`, and extend `tests/contracts/cockpit-client.spec.mjs` with enum & AST English literal guards.
- Document new test assets in `docs/engineering/testing.md` and relevant test README indexes.
- 明确不做：Zero edits to `packages/bizsim-pack/**` or `vendor/dsh/**`; zero new npm dependencies; zero spec modifications (`--no-spec`, repo-only tooling & verification assets).

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `checks/types/`, `checks/test/whole-client.vitest.config.ts`, `tests/contracts/`, `tests/helpers/snapshot-replay.mjs`, `tests/fixtures/`, `tests/evidence/`, `tests/lib/evidence/`, `tests/entry/pack-install.entry.mjs`, `tests/checks/e2e/`, `probes/e2e/`, `probes/analyze/`, `docs/engineering/testing.md`.
- Compatibility: Zero runtime/tarball surface change (`packages/bizsim-pack/` untouched).
- Acceptance: `pnpm openspec:check`, `pnpm verify:fast`, `pnpm test`, `pnpm test:client:whole`, `pnpm test:page`, and `tests/entry/pack-install.entry.mjs` targeted check pass.

## Decomposition

- source_issue: `2026-12-07-dsh-0-2-2-tooling-round2-hardening`
- change_count: 2
- this_change: 1/2
- carried_issues: none
- why_this_many: Change 1 isolates pure repo-side verification infrastructure (zero `packages/bizsim-pack/**` edits, zero release artifact or mutant baseline impact); Change 2 isolates shipped host edits (`ToolErrorInfo` deny codes, inspector mirror, trajectory `errorCode`) and clean dist/mutant settlement.
- not_split_because: All Change 1 contract bridges, slot-runtime integration, probe hardening, multi-role replay, and AST i18n guards share zero-package-edit verification runs and test docs updates without independent rollback value.
- landing_order: 1/2 before `host-structured-deny-codes-and-inspector-mirror` (2/2).

## Change Focus

- primary owner: `docs/engineering/testing.md` / `tests/` / `probes/`
- seam: gate
- bounded question: Which repo-side DSH `0.2.2-rc.5` type bridges, in-memory runtimes, CDP/DOM/a11y oracles, multi-role replay harnesses, and static i18n guards catch real escape classes without editing `packages/bizsim-pack/` or `vendor/dsh/`?
- adjacent contracts: `checks/test/lanes.mjs`, `docs/engineering/testing.md`, `openspec/policies/agent-eval-and-harness.md`
- evidence seam: `.spec.mjs` (in-process), `.vitest.ts` (`SlotTestRuntime` in jsdom), `.e2e.mjs` (`dsh-llm-replay`), `.entry.mjs` (isolated temp CLI), `probes/e2e/`
- not in scope: Modifying `packages/bizsim-pack/**` (deferred to Change 2), editing `vendor/dsh/**` (`R-001`), adding npm dependencies (`R-003`), or re-recording `recording: live` (`T-027`).
- triggered policies: `openspec/policies/agent-eval-and-harness.md`, `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `docs/engineering/testing.md`
- discovery entry: `docs/engineering/testing.md`
- earliest capture layer: `checks/types/` / `tests/contracts/` / `tests/evidence/` / `probes/e2e/`
