# Proposal: lead-engine-discovery-and-pocket-elicitation

## Why

Issue 01 landed the open-closed 5-engine deterministic kernel (`what-if`, `multi-period-cashflow`, `funnel-cohort`, `inventory-working-capital`, `pricing-channel-mix`), `ENGINE.md` generated manifests/guides, and auth-locked `bsim method set`. However, the live host runtime and Lead skills still expose only the old 7 tools and a hardcoded `multi-period-cashflow` skill: Lead cannot discover all 5 engines pre-case or in-case without reading source, cannot call `method_set` via typed tools, loses `method=<id>` under long slugs in `case-anchor`, and lacks a structured ≤3-question pocket-ledger Pre-Case Triage (with non-input `QuestionComposer` radio options and green/yellow/red degradation) for low-data SMB bosses.

## 可观察断言

- 入口: Host `ctx.bizsim` + Lead tools `bizsim_methods` & `bizsim_case({ action: 'method_set' })`, `bizsim:case-anchor`, and Lead skills (`sim-engines`, `start`, `basis`, `simulate`).
- 看到: Lead discovers all 5 engines pre-case and in-case via `bizsim_methods(list|describe)` (getting bilingual metadata, SOP guides, and minimal JSON skeletons) while workers/subagents/viewers are hidden and denied with `BIZSIM_TOOL_ROLE_DENIED`; `bizsim_case(method_set)` delegates to `bsim method set`; long-slug `case-anchor` preserves `method=<id>` within `<= 250 B`; static `sim-engines` replaces `multi-period-cashflow` with drift checking under `R-015` byte ceilings; and `start`/`basis`/`simulate` guide ≤3-question pocket-ledger triage, non-input `QuestionComposer` options, `basis_authorize` switch disclosure, and green/yellow/red degradation.
- 反例: A worker, subagent, or read-only viewer sees or invokes `bizsim_methods`; `sim-engines/SKILL.md` drifts from `ENGINE.md` manifests without `pack` gate going red; resident surface exceeds `R-015` ceilings (`lead <= 6200`, `totals <= 16500`, `skillCatalog <= 2200`); or a long slug truncates `method=inventory-working-capital` out of `renderCaseAnchor`.

## What Changes

- Extend `ctx.bizsim` (`src/host/bizsim-service.ts`) with `listMethodManifests`, `getMethodManifest`, `getMethodGuide`, and `describeMethod` backed by generated manifests/guides and `minimalExampleJson()`.
- Register the 8th Lead-only read-only host tool `bizsim_methods({ action: 'list' | 'describe', method? })` (`BIZSIM_METHODS_TOOL_NAME`, separate from client `BIZSIM_TYPED_TOOL_NAMES`), exposed to non-viewer Lead sessions both pre-case and in-case and denied fail-closed with `BIZSIM_TOOL_ROLE_DENIED` for workers, subagents, and read-only viewers.
- Add `action: 'method_set'` to `bizsim_case` (`src/host/deep-tools.ts`) delegating via `execFile(..., { shell: false })` to `bsim method set <run> --method <id> [--reason <text>] --json`.
- Update `renderCaseAnchor` (`src/host/case-anchor.ts`) so `method=<id>` is retained ahead of full long `run=` slugs while staying `<= 250 B` (`methodId` forwarding to `deriveGateHints` in `typed-tools.ts` and `commands/check.ts` is already live and covered by regression tests).
- Retire the single-engine `multi-period-cashflow` Lead skill, add drift-checked static `presets/lead/skills/sim-engines/SKILL.md` (validated by `tools/build/method-manifests.ts --check`), update `lead/preset.patch.yml`, `start`/`basis`/`simulate` skills, `reference/method-library.md`, `scaffold/AGENTS.md`, `docs/architecture/roles-and-pev.md`, and refresh `snapshots/surface/assembled.json`.
- 明确不做：No edits to `vendor/dsh/`; no global `ctx.skills.registerProvider` (would violate `R-014`/`R-015`); no Cockpit HTTP routes, specimens, or client UI / `tool.call.toolview` changes (Issues 03–04); no `artifacts/basis` gate or schema changes.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `platform/host-runtime`: Expose 5-engine manifest/guide queries on `ctx.bizsim`, register the 8th Lead-only read-only tool `bizsim_methods`, add `bizsim_case({ action: 'method_set' })`, and prioritize `method=<id>` in bounded `case-anchor`.
- `agent/orchestration`: Replace `multi-period-cashflow` with drift-checked Lead `sim-engines` skill within `R-015` byte ceilings, guide the 8-tool Lead set, and add Pre-Case ≤3-question pocket-ledger triage and degradation guidance across `start`/`basis`/`simulate`.

## Impact

- Owner files: `packages/bizsim-pack/src/host/{bizsim-service,typed-tools,deep-tools,case-anchor,retry-breaker}.ts`, `packages/bizsim-pack/presets/lead/{preset.patch.yml,skills/sim-engines/SKILL.md,skills/start/SKILL.md,skills/basis/SKILL.md,skills/simulate/SKILL.md}`, `packages/bizsim-pack/scaffold/{AGENTS.md,templates/run/reference/method-library.md}`, `tools/build/method-manifests.ts`, `docs/architecture/roles-and-pev.md`, `snapshots/surface/assembled.json`.
- Compatibility: Zero breaking changes to client `BIZSIM_TYPED_TOOL_NAMES`, `RUN_SCHEMA_VERSION = 14`, or worker isolation; existing v11–v14 cases work read-only and cleanly.
- Acceptance: `host-typed-tools`, `host-reanchor-and-breaker`, `tool-parity`, `carrier-consistency`, `preset-instruction-truth`, `presets`, `kickoff-briefing`, `method-manifests`, `doc-contract`, and `pnpm verify:closeout` all green.

## Decomposition

- source_issue: `2026-12-29-02-lead-discovery-and-pocket-elicitation`
- change_count: 1
- this_change: `lead-engine-discovery-and-pocket-elicitation`
- carried_issues: none
- why_this_many: Owns exactly `platform/host-runtime` and `agent/orchestration` (2 capabilities, 4 `MODIFIED` requirements), landing the host discovery tool and the Lead skills that consume it together in one atomic change.
- not_split_because: Shipping `bizsim_methods` without the Lead `sim-engines`/`start`/`basis`/`simulate` carriers would fail `carrier-consistency`, and splitting would double skill-surface re-recording and `verify:closeout` overhead.
- landing_order: 2/4 (after `engine-spine-and-five-engines-core`; unlocks `ux-v10-engine-projection-and-showcase`).

## Change Focus

- primary owner: `packages/bizsim-pack/src/host/` + `packages/bizsim-pack/presets/lead/`
- seam: protocol
- bounded question: How does Lead discover all 5 deterministic engines, switch methods safely pre-authorization, preserve long method IDs in the 250 B anchor, and elicit pocket-ledger figures from low-data bosses without violating `R-014`/`R-015`/`R-017`?
- adjacent contracts: `docs/architecture/roles-and-pev.md`, `snapshots/surface/assembled.json`, `tools/build/method-manifests.ts`, `tests/contracts/carrier-consistency.spec.ts`
- evidence seam: `tests/lib/host/host-typed-tools.spec.ts`, `tests/lib/host/host-reanchor-and-breaker.spec.ts`, `tests/checks/gates/method-manifests.test.ts`, `tests/contracts/{carrier-consistency,preset-instruction-truth,presets,tool-parity,kickoff-briefing,doc-contract}.spec.ts`
- not in scope: `vendor/dsh/`, Cockpit routes/specimens/React labs/toolviews (Issues 03–04), `artifacts/basis` gates
- triggered policies: `R-014`, `R-015`, `R-016`, `R-017`, `R-018`, `R-032`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/platform/host-runtime/spec.md` + `openspec/specs/agent/orchestration/spec.md`
- discovery entry: `ctx.bizsim` + `bizsim_methods` + `presets/lead/skills/sim-engines/SKILL.md`
- earliest capture layer: `tests/lib/host/host-typed-tools.spec.ts` + `tests/checks/gates/method-manifests.test.ts` + `tests/contracts/carrier-consistency.spec.ts`
