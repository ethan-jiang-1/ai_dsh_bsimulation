# Design

## Context

- Touched plane: repository governance, contract verification, in-memory runtime harnesses, and E2E probes (`tests/`, `checks/types/`, `checks/test/`, `probes/`, `docs/engineering/testing.md`). Zero edits to `packages/bizsim-pack/**` or `vendor/dsh/**`.
- Checked rejected: `R-001` (never edit/import internals of `vendor/dsh` from shipped code; test bridges strictly run dev-side `tsc --noEmit` over `vendor/dsh` built `.d.ts`), `R-003` (zero new packages; reuse DSH `vitest`, `fast-check`, `SlotTestRuntime`, `dsh-llm-replay`), `R-018` / `R-042` (import real state enums and bilingual dictionaries rather than duplicating allowlists), `R-046` (keep browser tests out of `pnpm test`; use `SlotTestRuntime` + `dom-replay`), `R-054` (reuse `vendor/dsh` native replay/testkit primitives).

## Goals / Non-Goals

- Goals:
  - Pin Host TypeScript interfaces (`Context`, `Session`, `PreToolDecision`, `workspace-controller`, `inspector`) at compile time using `checks/types/`.
  - Walk every recursive `SlotMap` slot signature in `dsh-client-contracts.spec.mjs`.
  - Observe native `dsh --profile bizsim --dump-config-schema` in `pack-install.entry.mjs` (verifying JSON validity and absence of BizSim `patch:` warnings even when DSH's own unsupported Standard-Schema carriers exit 1).
  - Run an in-memory real `registerCockpitRoutes` HTTP fetch adapter inside `SlotTestRuntime` with `fast-check` fuzzing in Vitest.
  - Harden CDP port atomic binding (`--remote-debugging-port=0`), `>=400` response tracking, inspector `--with-network`, `dev-incident --with-inspector`, ARIA surface parity assertions, and `dom-replay.mjs` alert/nesting/`anchoredPanels`/dark-coarse media oracles.
  - Enable multi-role `childFiles` + `paceMs` replay in `snapshot-replay.mjs`, add `subagent-replay.e2e.mjs`, connect `summarizeSessionLog`/`diagnoseRun` in `llm-fault-recovery.e2e.mjs`, test cold descriptorless subagents in `trajectory-diagnose.spec.mjs`, and enforce enum + AST hardcoded-English UI literal checks in `cockpit-client.spec.mjs`.
- Non-Goals:
  - Modifying `packages/bizsim-pack/**` runtime code (Change 2).
  - Recording a live key-backed `recording: live` snapshot (`T-027`).

## Decisions

- Use an external `tsc --noEmit` virtual `.d.ts` bridge in `checks/types/` targeting built `vendor/dsh/packages/**/lib/types/*.d.ts` files instead of adding TypeScript compilation to runtime pack files (`packages/bizsim-pack/` stays pure ESM JS + `--checkJs`).
- Keep HTTP in-memory client-host integration (`dsh-slot-runtime.vitest.ts` under `tests/contracts/`) in Vitest's `jsdom` environment via `SlotTestRuntime` and a minimal mock `http.ServerResponse` / `EventEmitter` request adapter calling real `registerCockpitRoutes`.
- Parse CDP port directly from Chrome stdout/stderr (`DevTools listening on ws://127.0.0.1:<port>/...`) when launched with `--remote-debugging-port=0`, eliminating `allocateFreePort()` TOCTOU races.
- Inspect `vendor/dsh` built `.d.ts` and `packages/subagent/tool-subagent/` parameters before authoring fixtures/bridges so every assertion rests on actual repository shapes.

## Alternatives

- Running full Node integration tests via real HTTP server sockets in `.spec.mjs`: rejected because sockets add port contention/cleanup flakiness and `.spec.mjs` lane checks enforce lightweight in-process execution.
- Adding `@playwright/test` or third-party axe-core packages for a11y: rejected per `R-003` / `R-046`; targeted structural ARIA checks and in-process `dom-replay.mjs` heuristics run in milliseconds with zero new dependencies.
- Promote to openspec/rejected/: no (local verification choices already governed by `R-001`, `R-003`, `R-042`, `R-046`, `R-054`)

## Risks / Trade-offs

- Upstream `vendor/dsh` built `.d.ts` paths must exist (created by `pnpm vendor:build`, already required for `pnpm verify`/`pnpm test`). Keep TS bridge paths aligned with existing `tsconfig.client-bridge.json` conventions (`paths` / explicit file list).
- AST hardcoded-English UI string scanning can hit false positives on CSS class names, ARIA roles, or technical tokens if too coarse; scope strictly to JSX/DOM `textContent`/label/placeholder/title string literals in `packages/bizsim-pack/src/client/` while exempting known structural tokens and localized dictionary files.

## Migration Plan

- none (purely additive test, probe, and doc changes).
