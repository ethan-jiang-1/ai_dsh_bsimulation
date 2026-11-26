# Tasks

## 1. Reactive passive cache subscription for sidebar row slots

- [x] 1.1 Write red test `SessionRowMark re-renders reactively when passive cache populates after mount` in `tests/contracts/cockpit-surface.spec.mjs`
- [x] 1.2 Add `usePassiveProjection` / `notifyPassive` in `packages/bizsim-pack/src/client/store.mjs`, wire `SessionRowMark` and `SessionRowHover` in `packages/bizsim-pack/src/client/surfaces/ambient.mjs`, and rebuild `packages/bizsim-pack/src/client/client.js`
- [x] 1.3 Update `checks/test/suite-census.json` (`pnpm test:census`) and record requirement row in `docs/spec-trace.md`

## 2. Sighting

- [x] 2.1 Real entry: mounted `SessionRowMark` and `SessionRowHover` render the compass mark and summary tag as soon as `passiveBySession` populates for that session, without remounting or extra HTTP fetches
- [x] 2.2 Falsifier: revert via `pnpm backlog:prove-red BUG-283-sidebar-session-row-mark-missing-reactive-subscription` and verify RED then GREEN

## Delivery Record

- 外部行为: 左栏 `SessionRowMark` 与 `SessionRowHover` 挂载后响应 `passiveBySession` 被动缓存写入而即时重绘，不触发额外网络请求且非 BizSim 会话保持静默。
- 影响面: `packages/bizsim-pack/src/client/store.mjs`, `packages/bizsim-pack/src/client/surfaces/ambient.mjs`, `packages/bizsim-pack/src/client/client.js`, `checks/test/suite-census.json`, `tests/contracts/cockpit-surface.spec.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `pnpm build:client && pnpm test:census && pnpm typecheck && node --test tests/contracts/cockpit-surface.spec.mjs tests/contracts/cockpit-client.spec.mjs tests/contracts/client-modules.spec.mjs`
- 证据坐标: `tests/contracts/cockpit-surface.spec.mjs` (`SessionRowMark re-renders reactively when passive cache populates after mount`)
- 先红检查: RED observed (`false !== true` on `runtime.dirty()`) and verified via `pnpm backlog:prove-red BUG-283-sidebar-session-row-mark-missing-reactive-subscription`
- 未执行的检查: none (L0 reactive cache contract scope)

## Deviation Register

- none: minimal keyed subscription on existing `passiveBySession` cache avoids extra network requests.
