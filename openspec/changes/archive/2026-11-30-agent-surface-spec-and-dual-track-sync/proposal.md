# Proposal: agent-surface-spec-and-dual-track-sync

## Why

After the Controlled Rebaseline (`D150`), `agent/orchestration` consolidates 8 requirements for BizSim's shipped model-visible agent plane, but two gaps remain:

1. Critical already-shipped multi-agent and scaffold boundaries — one-way Lead-only `send_message`, banning `bash sleep` polling, worker presets having no shell/web/HITL/delegation tools, `validator` owning `VALIDATE.md` without reading `EXECUTE.md`, and case-manual/skill self-containment with exact CLI/gate alignment — have no formal `openspec/specs/agent/orchestration/spec.md` requirements yet.
2. `tests/contracts/carrier-consistency.spec.mjs` does not yet cross-check all 5 presets, all 11 skills, and all 40 scaffold docs against the real `COMMANDS` and `GATES` exports with negative falsifier controls, and 2 `agent/orchestration` rows in `docs/reference/spec-trace.md` still rely on legacy static `human:` remarks instead of graded L1/L2 deterministic proofs.

Source card: [`2026-11-30-agent-surface-spec-and-dual-track-sync`](../../../_backlog/issues/2026-11-30-agent-surface-spec-and-dual-track-sync.md).

## 可观察断言

- 入口: `openspec show agent/orchestration --type spec --json --no-scenarios`, `npx openspec validate --all --strict`, `pnpm test:spec`, `node --test tests/contracts/carrier-consistency.spec.mjs`, and `pnpm verify:fast`
- 看到: `agent/orchestration` carries 10 strict-valid requirements; `carrier-consistency.spec.mjs` verifies all 5 presets, all 11 skills, and all 40 scaffold docs against real `COMMANDS`/`GATES` exports and pinned L2 `lead-short` tool schemas; `spec-trace.md` has 0 legacy `human:` remarks across `agent/orchestration` (140/140 deterministic proofs post-archive)
- 反例: injecting an unknown `--gate bogus_gate`, unknown `bsim bogus-cmd`, repo-checkout leak (`openspec/specs/...`), or `dsh-tool-bash` on a worker preset causes `carrier-consistency.spec.mjs` to fail immediately

## What Changes

- Add 2 normative requirements to `agent/orchestration`:
  1. `Subagent collaboration enforces one-way messaging and role write boundaries`
  2. `Case manual and shipped skills stay self-contained and machine-aligned with CLI and gates`
- Extend `tests/contracts/carrier-consistency.spec.mjs` to cross-verify all 5 shipped presets, all 11 shipped skills, all shipped scaffold docs against real `COMMANDS` and `GATES` exports, plus the 5-line phase brief / single-card HITL / durable run-goal contract anchored to the pinned L2 `lead-short` replay schemas, including negative falsifier assertions.
- Upgrade `docs/reference/spec-trace.md` `agent/orchestration` proofs (replacing the 2 static `human:` remarks with deterministic carrier + L2 replay schema proofs, and registering the 2 new requirements upon archive) and refresh `checks/test/suite-census.json`.
- 明确不做：不修改 `packages/bizsim-pack/` 运行时代码、Preset 或 Skill 文本；不引入需要 API key 的在线模型调用进入无 key 门禁（L3.5 在线评测继续由 `pnpm probe:eval` 独立承担）。

## Capabilities

### New Capabilities

- none: all requirements belong to existing `agent/orchestration`

### Modified Capabilities

- `agent/orchestration`: add `Subagent collaboration enforces one-way messaging and role write boundaries` and `Case manual and shipped skills stay self-contained and machine-aligned with CLI and gates`

## Impact

- Owner files: `openspec/specs/agent/orchestration/spec.md`, `tests/contracts/carrier-consistency.spec.mjs`, `docs/reference/spec-trace.md`, `checks/test/suite-census.json`
- Compatibility: zero product runtime or CLI compatibility impact; strictly additive contract & test coverage for existing shipped presets, skills, and scaffold manuals.
- Acceptance: `npx openspec validate --all --strict`, `node --test tests/contracts/carrier-consistency.spec.mjs`, `pnpm test:spec`, `pnpm test:checks`, `pnpm verify:fast`.

## Decomposition

- source_issue: `2026-11-30-agent-surface-spec-and-dual-track-sync`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: single capability (`agent/orchestration`), 2 added requirements, and their dual-track verification tests stay cleanly within the healthy delta envelope
- not_split_because: adding requirements and their machine-derived carrier/falsifier proofs must land together so `spec-trace.md` stays 100% honest
- landing_order: 1/1

## Change Focus

- primary owner: `tests/contracts/carrier-consistency.spec.mjs`
- seam: skill
- bounded question: how to codify shipped multi-role subagent boundaries and CLI/gate/scaffold self-containment in `agent/orchestration` and verify all 5 presets, 11 skills, and scaffold manuals against real code exports without shadow lists?
- adjacent contracts: `openspec/specs/agent/orchestration/spec.md`, `tests/contracts/presets.spec.mjs`, `tests/evidence/recorded-turn-replay.e2e.mjs`, `docs/reference/spec-trace.md`
- evidence seam: `tests/contracts/carrier-consistency.spec.mjs` (L1 machine-derived cross-carrier + L2 pinned `lead-short` replay schema parity)
- not in scope: modifying `packages/bizsim-pack/` runtime/prompt assets; adding with-key L3.5 live evals to keyless PR gates
- triggered policies: `openspec/policies/agent-eval-and-harness.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/agent/orchestration/spec.md`
- discovery entry: `openspec list --specs --json` -> `openspec show agent/orchestration --type spec --json --no-scenarios`
- earliest capture layer: `tests/contracts/carrier-consistency.spec.mjs` (`pnpm test:spec`)
