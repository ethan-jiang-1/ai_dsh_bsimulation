# Tasks

## 1. Attribute unreadable DECISIONS.md accurately in CaseCard

- [x] 1.1 Add failing regression test in `tests/lib/cockpit/reachability.spec.mjs` (`BUG-308`)
- [x] 1.2 Add `cases.unreadableDecisionsHint` in `dictionaries-{zh,en}.mjs`, update `CaseCard` in `surfaces/cases.mjs`, and rebuild `client.js`
- [x] 1.3 Prove red->green via `pnpm backlog:prove-red` and update `docs/reference/spec-trace.md` on archive

## 2. Sighting

- [x] 2.1 Real entry: `Cases` card for a bundle with valid `state.json` and corrupt `decisions/DECISIONS.md` names `decisions/DECISIONS.md`
- [x] 2.2 Falsifier: revert `CaseCard` error branch; `tests/lib/cockpit/reachability.spec.mjs` and `prove-red` fail red

## Delivery Record

- 外部行为: `state.json` 正常而 `decisions/DECISIONS.md` 无法读取时，`CaseCard` 明确提示 `decisions/DECISIONS.md` 无法读取，不再误报 `state.json`。
- 影响面: `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/client.js`, `tests/lib/cockpit/reachability.spec.mjs`
- 验收面: L0, L1, L2
- 证据等级: deterministic test, accepted-contract consistency
- 实际跑了什么: `pnpm build:client && node --test tests/lib/cockpit/reachability.spec.mjs tests/contracts/cockpit-client.spec.mjs tests/contracts/cockpit-cases-client.spec.mjs && pnpm typecheck`
- 证据坐标: `tests/lib/cockpit/reachability.spec.mjs :: CaseCard distinguishes unreadable decisions/DECISIONS.md from state.json`
- 先红检查: `node --test tests/lib/cockpit/reachability.spec.mjs` failed before fix (`en defines cases.unreadableDecisionsHint`)
- 未执行的检查: 无

## Deviation Register

- none: scoped `CaseCard` dictionary & attribution fix | no deviation
