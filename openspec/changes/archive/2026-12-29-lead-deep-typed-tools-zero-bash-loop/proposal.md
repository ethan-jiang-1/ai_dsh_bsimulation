# Proposal: lead-deep-typed-tools-zero-bash-loop

## Why

Only `presets/lead/preset.patch.yml` mounts `@deepseek-ai/dsh-tool-bash` (all 4 worker presets are zero-`tool-bash` per `R-014`). Round-2 live transcripts (21 sessions) showed 73/119 `bash` calls (61.3%) were non-`bsim` shell abuse and 15/22 (68.2%) of containment escapes ran through `bash`, while `src/lib/shell.ts` (2,809L) and `src/hitl/egress.ts` bash fences (~1,025L) form the repository's #1 defect factory. Before Track 3b (`T-037`) can unmount `tool-bash` behind credentialed live eval evidence (`R-054`), Lead needs deep typed host tools covering every governed `bsim` verb through `shell: false` delegation to the canonical `bsim` CLI (`R-019`).

## 可观察断言

- 入口: Host-registered Lead typed tools `bizsim_case`, `bizsim_project`, and `bizsim_transition` (alongside `bizsim_calc`, `bizsim_state`, `bizsim_check`, and `bizsim_enter_case`) in `packages/bizsim-pack/src/host/{deep-tools,typed-tools}.ts`
- 看到: A Lead session drives the full governed lifecycle from `init` through `publish` (`status: accepted_working_view`, `phase: closed`) using only the 7 typed tools and file tools with `0` `bash` calls; workers, subagents, and read-only viewers see `0` `bizsim_*` tools and get `BIZSIM_TOOL_ROLE_DENIED` on direct invocation; `research approve` and `decide --type research_approve` fail closed; `retry-breaker`, `tool-trace-rules`, `trajectory-diagnose`, and `probes/eval/oracle.ts` recognize the new tools; `openspec/triggers.md` registers `T-037`.
- 反例: Invoking a deep tool as a worker, subagent, or read-only viewer returns `BIZSIM_TOOL_ROLE_DENIED`; passing `research approve`, `decide --type research_approve`, an unknown action, or an escaping/symlinked path fails closed without mutating `state.json`; removing any deep tool or switching to `shell: true` fails the offline zero-`bash` lifecycle test.

## What Changes

- Add `packages/bizsim-pack/src/host/deep-tools.ts` implementing 3 domain-aggregated deep typed host tools (`bizsim_case`, `bizsim_project`, `bizsim_transition`) delegating via `execFile(process.execPath, [bsimCliPath, ...argv], { shell: false })` so `bsim` remains the sole atomic writer of `state.json` (`R-019`, zero new runtime npm deps `R-003`).
- Wire the 3 deep tools into `packages/bizsim-pack/src/host/typed-tools.ts` (`BIZSIM_DEEP_TOOL_NAMES`, `BIZSIM_ALL_HOST_TOOL_NAMES`, exhaustive `BIZSIM_HOST_TOOL_READONLY`, `isLeadWorkspaceReady`, per-Agent visibility, and monotonic `ctx.tools.guard()`), keeping `BIZSIM_TYPED_TOOL_NAMES` pinned to the 3 inner-loop client-card tools.
- Extend `packages/bizsim-pack/src/hitl/role-guard.ts` viewer deferral to `BIZSIM_ALL_HOST_TOOL_NAMES` so read-only viewers receive `BIZSIM_TOOL_ROLE_DENIED` on all 7 tools.
- Update `packages/bizsim-pack/src/lib/tool-trace-rules.ts`, `packages/bizsim-pack/src/lib/trajectory-diagnose.ts`, and `probes/eval/oracle.ts` to inspect deep-tool path arguments, `bizsim_transition(publish)`, and `bizsim_check` calls.
- Update `packages/bizsim-pack/presets/lead/preset.patch.yml` concisely (within `totals.patchBytes <= 16500` B), `docs/architecture/roles-and-pev.md`, `packages/bizsim-pack/src/README.md`, contract tests (`carrier-consistency.spec.ts`, `doc-contract.spec.ts`), and regenerate `snapshots/surface/assembled.json` + `docs/reference/extension-catalog.generated.md`.
- Register `T-037` in `openspec/triggers.md` gating Track 3b (`tool-bash` removal and ~3,834L bash-simulator retirement) on credentialed `repeat >= 3` live eval evidence (`R-054`).
- 明确不做：不从 `presets/lead/preset.patch.yml` 卸载 `@deepseek-ai/dsh-tool-bash`、不删改 `src/lib/shell.ts` 或 `src/hitl/egress.ts` bash 围栏（留待 `T-037`）；不新增第三方运行时依赖（`R-003`）；不绕开 `bsim` 直写 `state.json`（`R-019`）；不开放 `research approve` / `decide --type research_approve`（守死 `BUG-771`）；不宣称真模型提分（无 API Key 显式记 `BLOCKED`，守死 `R-054`）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `platform/host-runtime`: Add Lead-only deep typed tools (`bizsim_case`, `bizsim_project`, `bizsim_transition`) delegating to the canonical `bsim` CLI with `shell: false`, workspace- vs case-scoped guards, and `BUG-771` human-approval refusal.
- `agent/orchestration`: Extend the Lead typed-tool orchestration requirement to the 7-tool closed set, offline zero-`bash` full-lifecycle proof, resident byte ceilings, and `T-037` gate before removing `tool-bash`.

## Impact

- Owner files: `packages/bizsim-pack/src/host/deep-tools.ts`, `packages/bizsim-pack/src/host/typed-tools.ts`, `packages/bizsim-pack/src/hitl/role-guard.ts`, `packages/bizsim-pack/src/lib/tool-trace-rules.ts`, `packages/bizsim-pack/src/lib/trajectory-diagnose.ts`, `probes/eval/oracle.ts`, `packages/bizsim-pack/presets/lead/preset.patch.yml`, `docs/architecture/roles-and-pev.md`, `openspec/triggers.md`
- Compatibility: `BIZSIM_TYPED_TOOL_NAMES` stays `['bizsim_calc', 'bizsim_state', 'bizsim_check']` for client card rendering and `tool-parity.spec.ts`. `@deepseek-ai/dsh-tool-bash` stays mounted until `T-037`.
- Acceptance: Issue 3 AC2–AC6 (AC1 completed in `eval-plain-summary-fixture-truth`).

## Decomposition

- source_issue: `2026-12-29-round4-lead-deep-typed-tools`
- change_count: 2
- this_change: 2/2
- carried_issues: none
- why_this_many: Change 1 fixed the Disease-A organic fixture (`skip_specs: true`); Change 2 carries the dual-capability host typed tools architecture and offline zero-`bash` lifecycle proof.
- not_split_because: The 3 deep tools, role/viewer guards, observability/oracle recognition, carrier guidance, `T-037`, and offline zero-`bash` lifecycle proof form one indivisible closed loop.
- landing_order: 1) `eval-plain-summary-fixture-truth` (archived) → 2) `lead-deep-typed-tools-zero-bash-loop`

## Change Focus

- primary owner: `packages/bizsim-pack/src/host/deep-tools.ts`
- seam: protocol
- bounded question: Can Lead execute every governed `bsim` lifecycle verb through 7 typed host tools (`shell: false` delegation to `bsim` CLI) while keeping workers, subagents, viewers, and human-only approvals strictly denied fail-closed?
- adjacent contracts: `R-003` (zero deps), `R-014` (worker isolation), `R-019` (`bsim` sole writer), `R-054` (keyless `BLOCKED`), `CHARTER.md` §17 (zero approval cards), `BUG-771` (single door for `research_approve`), `totals.patchBytes <= 16500` B
- evidence seam: `tests/lib/host/host-typed-tools.spec.ts`, `tests/lib/evidence/trajectory-diagnose.spec.ts`, `tests/checks/eval/eval-oracle.test.ts`, `tests/contracts/{carrier-consistency,doc-contract,presets,tool-parity,extension-catalog}.spec.ts`
- not in scope: unmounting `tool-bash`, deleting `src/lib/shell.ts` / `src/hitl/egress.ts` bash simulator, live model eval (`BLOCKED` per `R-054`)
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/host/deep-tools.ts`
- discovery entry: `docs/architecture/roles-and-pev.md`
- earliest capture layer: `tests/lib/host/host-typed-tools.spec.ts`
