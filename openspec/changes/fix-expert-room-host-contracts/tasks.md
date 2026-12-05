# Tasks

## 1. Live Expert Room DSH Host Contract Alignment

- [x] 1.1 Write 4 RED regression tests in `tests/contracts/cockpit-expert-onboarding.spec.mjs` covering `PartialArguments` (`BUG-551`), `useSessionStatus` (`BUG-552`), `ToolResultNode.callTime` (`BUG-554`), and path/word-boundary verdict + `continuable` mode + `call: null` truncation (`BUG-567`).
- [x] 1.2 Fix `packages/bizsim-pack/src/client/surfaces/tool-views.mjs` and rebuild `packages/bizsim-pack/client/client.js` via `pnpm build:client`.
- [x] 1.3 Update `checks/test/suite-census.json` via `pnpm test:census` and verify `cockpit-expert-onboarding.spec.mjs`, `defensive-coverage.spec.mjs`, `dsh-client-contracts.spec.mjs`, `client-modules.spec.mjs`, `cockpit-client.spec.mjs`, and `pnpm test:client:whole`.

## 2. Sighting

- [x] 2.1 Real entry: `ExpertToolCard` rendered with real `vendor/dsh` `PartialArguments.fromText`, `useSessionStatus` Map, `ToolResultNode.callTime`, and `subagentCatalog` (`tests/contracts/cockpit-expert-onboarding.spec.mjs`, 14/14 pass) plus 66-plugin `pnpm test:client:whole` (2/2 pass).
- [x] 2.2 Falsifier: Reversing each hunk via `pnpm backlog:prove-red` for `BUG-551`, `BUG-552`, `BUG-554`, `BUG-567` drives its named regression test RED, and restoring returns GREEN.

## Delivery Record

- 外部行为: `ExpertToolCard` now displays streaming `PartialArguments` descriptions/artifacts during `start`, stays in active shimmer state while unopened background subagents run via `useSessionStatus`, displays elapsed duration from `ToolResultNode.callTime`, accurately attributes panelist verdicts without substring collisions, preserves `continuable` subagent navigation, and omits `tool.preparing` on truncated `call: null` results.
- 影响面: `packages/bizsim-pack/src/client/surfaces/tool-views.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/cockpit-expert-onboarding.spec.mjs`, `checks/test/suite-census.json`, `_backlog/bugs/BUG-551-expert-card-partial-args-during-start.md`, `_backlog/bugs/BUG-552-expert-card-running-status-flips-done-immediately.md`, `_backlog/bugs/BUG-554-expert-card-elapsed-reads-wrong-field-never-renders.md`, `_backlog/bugs/BUG-567-expert-card-verdict-substring-misattribution-and-readonly-lock.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: host client contract drift (`PartialArguments`, `useSessionStatus`, `ToolResultNode.callTime`, `subagentCatalog` mode, panelist lens matching)
- 选层理由: `tests/contracts/cockpit-expert-onboarding.spec.mjs` imports real `vendor/dsh` `PartialArguments` and drives `ExpertToolCard` in milliseconds (`R-046`), paired with 66-plugin `dsh-whole-client.vitest.ts`; static AST checks alone could not see runtime `PartialArguments` or Map `useSessionStatus` behavior.
- 台阶: 2
- 实际跑了什么: `pnpm build:client`, `node --import ./checks/test/preload.mjs --test tests/contracts/cockpit-expert-onboarding.spec.mjs` (14/14), `node --import ./checks/test/preload.mjs --test tests/contracts/defensive-coverage.spec.mjs tests/contracts/dsh-client-contracts.spec.mjs tests/contracts/client-modules.spec.mjs tests/contracts/cockpit-client.spec.mjs` (81/81), `pnpm test:client:whole` (2/2), `pnpm test:census`, `pnpm verify:fast`.
- 证据坐标: `tests/contracts/cockpit-expert-onboarding.spec.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`
- 先红检查: `cockpit-expert-onboarding.spec.mjs` failed all 4 new cases before fix (`actual: undefined` vs `'Verify cash runway'`; `tool.status.done` vs `/tool\.status\.running/`; missing `tool.elapsed 13s`; `verdict.oppose` vs `/verdict\.support/`).
- 未执行的检查: `pnpm test`, `pnpm test:coverage`, `pnpm test:page`, `pnpm test:mutants` (deferred to final 26-bug closeout settlement).

## Deviation Register

- none: all 4 cluster bugs verified through real `vendor/dsh` runtime contracts and `prove-red`.
