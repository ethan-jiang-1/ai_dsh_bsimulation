# Proposal: quickstart-remote-agent-presets-inject

## Why

In the composed 66-plugin DSH Web + BizSim host (`pnpm test:client:whole`), `registration.mjs` passed `ctx.get('remote')` (a Cordis traceable proxy) into `<QuickstartDock>` and `enhancements.mjs` passed `remote` from `ctx.inject(['remote'])` to `setOptionalRemote` and `watchWorkspaceFiles` without injecting the Cordis sub-services `remote.agentPresets` and `remote.workspaceFiles`. Reading `remote.agentPresets` on the uninjected proxy threw `Error: cannot get property "remote.agentPresets" without inject` on first render, crashing `<QuickstartDock>` into `SlotErrorBoundary` (`BUG-321`). Meanwhile `tests/contracts/dsh-whole-client.vitest.ts` did not fail on `SlotErrorBoundary` console errors and `tests/helpers/client-hooks.mjs` lacked a Cordis `inject` proxy guard.

## 可观察断言

- 入口: 在 66 插件 DSH Web + BizSim 整机装配（`pnpm test:client:whole`）与 Cordis `inject` 守卫的客户端契约测试（`tests/contracts/cockpit-expert-onboarding.spec.mjs`）中挂载客户端并渲染 `conversation.input.dock` 槽位的 `<QuickstartDock>`。
- 看到: 挂载与重挂载全程零 `SlotErrorBoundary` / 零 `without inject` 异常；当宿主提供 `remote.agentPresets` 且默认 preset 为 `'lead'` 时 `<QuickstartDock>` 正常渲染 3 个仅写草稿的场景按钮；缺失该可选子服务时静默返回 `null`。
- 反例: 若回退 `registration.mjs` 为 `ctx.get('remote')` 且 `enhancements.mjs` 回退为单 `ctx.inject(['remote'])`，`tests/contracts/cockpit-expert-onboarding.spec.mjs :: QuickstartDock and mountEnhancements respect Cordis inject proxy guards for remote.agentPresets and remote.workspaceFiles` 与 `pnpm test:client:whole` 均立即报红。

## What Changes

- Resolve optional `remote.agentPresets` via `ctx.get('remote.agentPresets')` in `packages/bizsim-pack/src/client/registration.mjs` (never forwarding the uninjected `remote` proxy) and inject `['remote.agentPresets']` and `['remote', 'remote.workspaceFiles']` separately in `packages/bizsim-pack/src/client/enhancements.mjs`, rebuilding `packages/bizsim-pack/client/client.js`.
- Add zero-`SlotErrorBoundary` / zero-`without inject` failure assertions in `tests/contracts/dsh-whole-client.vitest.ts`.
- Add `guardCordisCtx` in `tests/helpers/client-hooks.mjs` enforcing Cordis's `cannot get property "<name>" without inject` semantics and add a permanent regression in `tests/contracts/cockpit-expert-onboarding.spec.mjs`.
- 明确不做：不将 `remote.agentPresets` 或 `remote.workspaceFiles` 升格为顶层必填 `inject`（保留最小宿主降级能力），不改动 `vendor/dsh/`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit`: `QuickstartDock` and optional remote watchers access Cordis `remote.*` sub-services only through explicit `remote.<subservice>` lookup or `ctx.inject`, with zero `SlotErrorBoundary` crashes on real 66-plugin assembly.

## Impact

- Owner files: `packages/bizsim-pack/src/client/registration.mjs`, `packages/bizsim-pack/src/client/enhancements.mjs`, `packages/bizsim-pack/client/client.js`, `tests/helpers/client-hooks.mjs`, `tests/contracts/cockpit-expert-onboarding.spec.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`, `checks/test/suite-census.json`
- Compatibility: Minimal hosts without `remote`, `remote.agentPresets`, or `remote.workspaceFiles` continue to activate and degrade cleanly.
- Acceptance: `pnpm test:client:whole`, `tests/contracts/cockpit-expert-onboarding.spec.mjs`, `tests/contracts/cockpit-client.spec.mjs`, `pnpm backlog:prove-red BUG-321-quickstart-remote-agent-presets-without-inject`.

## Decomposition

- source_issue: `BUG-321-quickstart-remote-agent-presets-without-inject`
- change_count: 1
- this_change: quickstart-remote-agent-presets-inject
- carried_issues: none
- why_this_many: One Cordis associated sub-service (`remote.*`) inject contract across `registration.mjs` and `enhancements.mjs`.
- not_split_because: Both `remote.agentPresets` and sibling `remote.workspaceFiles` share the exact same Cordis traceable-proxy `without inject` mechanism.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/registration.mjs`
- seam: ui
- bounded question: How should optional `remote.*` Cordis sub-services be resolved in the BizSim Web client without throwing `without inject` or blocking minimal hosts?
- adjacent contracts: `mountEnhancements` (`src/client/enhancements.mjs`), `QuickstartDock` (`src/client/surfaces/quickstart.mjs`), whole-client Vitest harness (`tests/contracts/dsh-whole-client.vitest.ts`)
- evidence seam: `tests/contracts/cockpit-expert-onboarding.spec.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`
- not in scope: Changing top-level `inject` in `registration.mjs` or editing `vendor/dsh/`
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/registration.mjs`
- discovery entry: `conversation.input.dock` (`QuickstartDock`) on 66-plugin DSH Web mount
- earliest capture layer: `tests/contracts/cockpit-expert-onboarding.spec.mjs` (`guardCordisCtx`) and `tests/contracts/dsh-whole-client.vitest.ts`
