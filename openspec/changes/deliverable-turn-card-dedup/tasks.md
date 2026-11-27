# Tasks

## 1. DeliverableTurnCard multi-turn deduplication

- [x] 1.1 Add failing regression test in `tests/contracts/cockpit-client.spec.mjs` verifying render-then-effect Turn 1 -> Turn 2 hiding (`BUG-307`)
- [x] 1.2 Remove render-phase `latestTurnBySession` mutation in `packages/bizsim-pack/src/client/surfaces/ambient.mjs` and rebuild `packages/bizsim-pack/src/client/client.js`
- [x] 1.3 Prove red->green via `pnpm backlog:prove-red` and update `docs/reference/spec-trace.md` on archive

## 2. Sighting

- [x] 2.1 Real entry: multi-turn BizSim conversation `conversation.chat.turnTail` shows only the latest turn's `.bsim-turn-card`
- [x] 2.2 Falsifier: restore render-phase `latestTurnBySession[sid] = seq`; `tests/contracts/cockpit-client.spec.mjs` and `prove-red` fail red

## Delivery Record

- 外部行为: 多回合对话同一会话下，新回合渲染交付卡后会通知旧回合 `DeliverableTurnCard` 重渲染隐藏，仅最新回合显示 `.bsim-turn-card`。
- 影响面: `packages/bizsim-pack/src/client/surfaces/ambient.mjs`, `packages/bizsim-pack/src/client/client.js`, `tests/contracts/cockpit-client.spec.mjs`
- 验收面: L0, L1
- 证据等级: deterministic test, accepted-contract consistency
- 实际跑了什么: `pnpm build:client && node --test tests/contracts/cockpit-client.spec.mjs && pnpm typecheck` (59/59 PASS, typecheck PASS)
- 证据坐标: `tests/contracts/cockpit-client.spec.mjs :: DeliverableTurnCard hides earlier turn card when a later turn mounts in React render-then-effect order`
- 先红检查: `node --test tests/contracts/cockpit-client.spec.mjs` failed before fix with `Turn 2 effect must invoke Turn 1 setTick subscriber to schedule hide re-render`
- 未执行的检查: 无

## Deviation Register

- none: scoped client lifecycle fix matching `BUG-307` | no deviation
