# Tasks

## 1. Cordis sub-service inject fix and guards

- [x] 1.1 Add zero-`SlotErrorBoundary` / zero-`without inject` assertion in `tests/contracts/dsh-whole-client.vitest.ts` and `guardCordisCtx` + guarded regression in `tests/helpers/client-hooks.mjs` and `tests/contracts/cockpit-expert-onboarding.spec.mjs` (confirmed RED on unfixed tree).
- [x] 1.2 Fix `packages/bizsim-pack/src/client/registration.mjs` and `packages/bizsim-pack/src/client/enhancements.mjs` to resolve `remote.agentPresets` and `remote.workspaceFiles` cleanly via Cordis sub-service lookup/inject, and rebuild `packages/bizsim-pack/client/client.js`.
- [x] 1.3 Update `checks/test/suite-census.json`, `openspec/changes/quickstart-remote-agent-presets-inject/specs/cockpit/spec.md`, and `_backlog/bugs/BUG-321-quickstart-remote-agent-presets-without-inject.md`.

## 2. Sighting

- [x] 2.1 Real entry: 66-plugin DSH Web + BizSim assembly (`pnpm test:client:whole`) mounts and remounts with zero `SlotErrorBoundary` or `without inject` errors.
- [x] 2.2 Falsifier: reversing `registration.mjs` + `enhancements.mjs` via `pnpm backlog:prove-red BUG-321-quickstart-remote-agent-presets-without-inject` fails RED with `cannot get property "remote.agentPresets" without inject` and passes GREEN on clean HEAD.

## Delivery Record

- 外部行为: `<QuickstartDock>` 与可选 `remote.workspaceFiles` 监听器在真实 66 插件 DSH Web 宿主中按 Cordis 子服务 `inject` 语义安全挂载，零 `SlotErrorBoundary` / `without inject` 崩溃，最小宿主继续静默降级。
- 影响面: `packages/bizsim-pack/src/client/registration.mjs`, `packages/bizsim-pack/src/client/enhancements.mjs`, `packages/bizsim-pack/client/client.js`, `tests/helpers/client-hooks.mjs`, `tests/contracts/cockpit-expert-onboarding.spec.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `pnpm build:client`, `pnpm test:client:whole`, `node --import ./checks/test/preload.mjs --test tests/contracts/cockpit-expert-onboarding.spec.mjs tests/contracts/cockpit-client.spec.mjs tests/contracts/client-modules.spec.mjs tests/contracts/dsh-plugin-lifecycle.spec.mjs`, `pnpm backlog:prove-red BUG-321-quickstart-remote-agent-presets-without-inject`, `pnpm verify:fast`
- 证据坐标: `tests/contracts/dsh-whole-client.vitest.ts` (66-plugin mount + remount zero `slotCrashes`), `tests/contracts/cockpit-expert-onboarding.spec.mjs :: QuickstartDock and mountEnhancements respect Cordis inject proxy guards for remote.agentPresets and remote.workspaceFiles`
- 先红检查: `pnpm test:client:whole` failed at `expect(slotCrashes).toEqual([])` with `slot entry crashed in 'conversation.input.dock': cannot get property "remote.agentPresets" without inject`; `cockpit-expert-onboarding.spec.mjs` failed with `Got unwanted exception. Actual message: "cannot get property "remote.agentPresets" without inject"`.
- 未执行的检查: full `pnpm verify` (with `pack-install`) and `pnpm test:coverage` deferred to Phase 5 final gate run after remaining repo-health fixes land.

## Deviation Register

- none: all tasks followed `openspec/methods/bug-fix.md` and landed within the single `remote.*` sub-service inject contract.
