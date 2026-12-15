# Proposal: dsh-0-3-0-host-adaptation

## Why

DSH 0.3.0 removes the APIs this pack's host half relies on: `ctx.tools.register(tool, { when })` is gone
(the second argument is ignored, which would make `bizsim_calc`/`bizsim_state`/`bizsim_check` visible to
every Agent), `WebRoute.auth` defaults to `required`, and `ctx.connection.requestRejection` is replaced by
`connection.admit(request): PeerAdmission`. Left unadapted, read routes fall to 401/503 on the new host
and every `POST /bizsim/*` write route fails closed with 401. The client contract tests and surface/page
fixtures also still name deleted host packages or 0.2.2 paths. This change lands the host and cockpit
runtime adaptation on the 0.3.0 pin from `dsh-0-3-0-upgrade-adaptation`.

## 可观察断言

- 入口: `dsh` 0.3.0-rc.2 with the pack rows mounted: a Lead session with an active case, a worker preset
  session, and HTTP callers against `/bizsim/*` plus `pnpm verify --strict-warnings` and `pnpm test`.
- 看到: only the active-case Lead Agent's tool set includes the three BizSim typed tools while the
  monotonic guard still denies others with `BIZSIM_TOOL_ROLE_DENIED`; read routes stay anonymous and
  write routes answer the host's `admit` decision; client contract tests, composition tests, and
  surface/page fixtures match 0.3.0.
- 反例: return `{ when }` registration or drop the per-Agent visibility recomputation, remove
  `auth: 'anonymous'` from a read route, or restore `requestRejection`; tool-parity/host tests, route
  adversarial tests, and whole-client/surface specs go red.

## What Changes

- Replace `ctx.tools.register(tool, { when })` with a structural `AgentToolRegistry` equivalent included
  via `ctx.tools.include(registry)`: definitions live in the included registry, visibility is recomputed
  with `set(agent, names)` from `isLeadActiveCase` on `agent/created`, `session/event`
  (`working-directory/change`, `turn/start`, `turn/end`, `tool/result`, `agent-preset/selected`) and the
  agents present at load; keep `ctx.tools.guard()` as the fail-closed second fence.
- Move `/bizsim/*` write-route admission from `ctx.connection.requestRejection` to
  `ctx.connection.admit(req)` (`{ peer }` allow / `{ rejection }` status), keep fail-closed 401 when the
  service or method is absent, and declare `auth: 'anonymous'` on the read routes (with a method selector
  on the shared `/bizsim/run-settings` route).
- Replace the host's removed model `working_directory` tool with a bounded `bizsim_enter_case` host tool:
  a Lead session on a project workspace with a case can move into a case inside that workspace; read-only
  viewers, workers, and subagents cannot; the start skill now calls this host operation before binding.
- Adapt client/contract tests and fixtures to the 0.3.0 host: `ui-primitives` source path
  `src/client/index.ts`, removed disabled rows, React 19 types, whole-client composition, surface
  snapshot, page fixture, and the docs that name `requestRejection`/host versions.
- 明确不做：no new runtime or peer package (no `@deepseek-ai/dsh-tools` peer), no client-side file writes,
  no replacement server, no vendor edits, no work-queue visibility guarantees beyond one-step recompute,
  no deferred trigger activation.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `platform/host-boundary`: typed tools become per-Agent registry visibility with the monotonic guard, the removed `working_directory` model tool is replaced by the bounded `bizsim_enter_case` host tool, and the host generation text moves to DSH 0.3.0.
- `cockpit/projection`: write routes use the host caller admission decision; read routes stay explicitly anonymous in the localhost deployment.

## Impact

- Owner files: `packages/bizsim-pack/src/host/typed-tools.ts`, `packages/bizsim-pack/src/host/workspace.ts`, `packages/bizsim-pack/src/cockpit/routes.ts`, `packages/bizsim-pack/src/index.ts`, `packages/bizsim-pack/presets/lead/skills/start/SKILL.md`, `packages/bizsim-pack/src/client/contract/dsh-primitives.tsx`, `tests/lib/host/**`, `tests/lib/cockpit/**`, `tests/contracts/**`, `tests/helpers/**`, `snapshots/surface/assembled.json`, `tests/fixtures/page/**`, `docs/architecture/cockpit.md`, `docs/reference/spec-trace.md` if requirement rows move
- Compatibility: behavior of visible tools (Lead + active case) and route access statuses stays the same as on 0.2.2; visibility now updates on the listed lifecycle/event inputs, and the guard remains the final denial.
- Acceptance: `pnpm openspec:check`, `pnpm verify --strict-warnings`, `pnpm test`, whole-client/client suites, and real 0.3.0 host/profile smoke.

## Decomposition

- source_issue: `2026-12-15-dsh-0-3-0-upgrade-adaptation`
- change_count: 3
- this_change: 2/3
- carried_issues: none
- why_this_many: the host/route adaptation changes `platform/host-boundary` and `cockpit/projection` and depends on the 0.3.0 vendor pin landed by `dsh-0-3-0-upgrade-adaptation`; the change envelope allows at most two capabilities; the implementation-window `run/gates` event rename follows as the third change.
- not_split_because: both capabilities are part of the same host-generation boundary and close the source issue after the pin change; they are not independent release batches.
- landing_order: dsh-0-3-0-upgrade-adaptation -> dsh-0-3-0-host-adaptation -> dsh-0-3-0-session-event-adaptation

## Change Focus

- primary owner: `packages/bizsim-pack/src/host/typed-tools.ts`, `packages/bizsim-pack/src/cockpit/routes.ts`
- seam: protocol
- bounded question: How does the host half preserve Lead-only case-scoped tool visibility and the host caller decision for `/bizsim/*` on DSH 0.3.0 without adding dependencies or vendor edits?
- adjacent contracts: `platform/host-boundary`, `cockpit/projection`, `agent/orchestration`, `platform/distribution`
- evidence seam: `tests/lib/host/host-typed-tools.spec.ts`, `tests/lib/cockpit/routes-adversarial.spec.ts`, `tests/contracts/dsh-loader-composition.spec.ts`, `tests/contracts/dsh-whole-client-assembly.vitest.ts`, `tests/contracts/dsh-client-contracts.spec.ts`, `pnpm test`
- not in scope: new DSH peers, vendor changes, client behavior changes, server replacement, 0.2.2 compatibility
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/simple-reliable-control.md`, `openspec/policies/human-decision-boundaries.md`

## Approval

- approver: human: bowhead
- date: 2026-12-15
- decision: approved
- conditions: explicit user instruction to adapt the pack to `dsh-v0.3.0-rc.2`; `vendor/dsh` remains read-only; host behavior preserves the active-case Lead visibility and fail-closed route/write fences; real gates and tests before archive.
- rejected_impact: R-001, R-003, R-004, R-008, R-011, R-014, R-019, R-059

## Routing

- class: protected
- single home: `packages/bizsim-pack/src/host/typed-tools.ts` + `packages/bizsim-pack/src/cockpit/routes.ts`
- discovery entry: `packages/bizsim-pack/src/README.md` / `docs/architecture/cockpit.md`
- earliest capture layer: in-process host/route specs and real Cordis composition tests
