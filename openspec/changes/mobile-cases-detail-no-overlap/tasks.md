# Tasks

## 1. Implementation

- [x] 1.1 Write failing RED test `Cases responsive 820px rule avoids fixed overlapping two-row compression` in `tests/contracts/cockpit-surface.spec.mjs`.
- [x] 1.2 Update `@media (max-width: 820px)` in `packages/bizsim-pack/src/client/shell.mjs` and rebuild `client.js` via `pnpm build:client`.
- [x] 1.3 Verify GREEN across `cockpit-surface.spec.mjs` + `pnpm typecheck`, run `pnpm backlog:prove-red`, update `docs/spec-trace.md` if needed, and archive cleanly.

## 2. Sighting

- [x] 2.1 Real entry: selecting a case on `390×844` displays `.bsim-cases-detail` cleanly without `.bsim-cases-master` button overlap.
- [x] 2.2 Falsifier: revert `shell.mjs` + `client.js` and re-run `cockpit-surface.spec.mjs`; test fails RED.

## Delivery Record

- 外部行为: `@media (max-width: 820px)` switches `Cases` to non-overlapping flex column layout and hides `.bsim-cases-master` while `.bsim-cases-page--detail` is active.
- 影响面: `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/src/client/client.js`, `tests/contracts/cockpit-surface.spec.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `pnpm build:client`, `pnpm typecheck`, `node --test tests/contracts/cockpit-surface.spec.mjs` (9/9 pass)
- 证据坐标: `tests/contracts/cockpit-surface.spec.mjs` (`Cases responsive 820px rule avoids fixed overlapping two-row compression`)
- 先红检查: confirmed RED (`AssertionError`: `mobile .bsim-cases-page switches to flex layout`)
- 未执行的检查: none

## Deviation Register

- none: matches Step 5 plan
