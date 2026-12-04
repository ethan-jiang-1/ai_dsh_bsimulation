# Tasks

## 1. Align Cases doc links, superseded filtering, and CaseDocActions path scope

- [x] 1.1 Write 3 failing red tests (`BUG-456`, `BUG-457`, `BUG-459`) in `tests/contracts/cockpit-cases-client.spec.mjs` and `tests/contracts/cockpit-expert-onboarding.spec.mjs`
- [x] 1.2 Implement `isClosedCaseRow`, `CaseDetailPane` `sessionId` forwarding with `preferRunHref`, and `CASE_PATH_RE` fix across `cases.mjs`, `primitives.mjs`, `surfaces/brief.mjs`, `surfaces/cases.mjs`, and `surfaces/doc-actions.mjs`
- [x] 1.3 Rebuild `client.js` and run `cockpit-cases-client.spec.mjs`, `cockpit-expert-onboarding.spec.mjs`, `pnpm test:client:whole`, `pnpm test:census`, and `pnpm verify:fast`

## 2. Sighting

- [x] 2.1 Real entry: `Cases` hub master/detail preview, `Active`/`Closed` filter pills, and `CaseDocActions` toolbar (`dsh-whole-client.vitest.ts` + contract suites)
- [x] 2.2 Falsifier: reverting any of the three hunks fails its named test in `tests/contracts/cockpit-{cases-client,expert-onboarding}.spec.mjs` (`pnpm backlog:prove-red` RED -> GREEN)

## Delivery Record

- 外部行为: `CaseDetailPane` document links receive a live/bound `sessionId` and open side-pane previews; `Active`/`Closed` Cases filter tabs classify `status === 'superseded'` consistently with `All`; `CaseDocActions` mounts on non-`case-` adopted/imported run directories while still excluding `_inbox-*` and dot-directories.
- 影响面: `packages/bizsim-pack/client/client.js`, `packages/bizsim-pack/src/client/cases.mjs`, `packages/bizsim-pack/src/client/primitives.mjs`, `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/surfaces/doc-actions.mjs`, `tests/contracts/cockpit-cases-client.spec.mjs`, `tests/contracts/cockpit-expert-onboarding.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: client slot wiring / filter state drift / path regex drift
- 选层理由: In-process `cockpit-cases-client.spec.mjs` and `cockpit-expert-onboarding.spec.mjs` drive real `Cases`, `CaseDetailPane`, and `CaseDocActions` components directly while `dsh-whole-client.vitest.ts` tests full bundle mounting.
- 台阶: 2
- 实际跑了什么: `pnpm build:client`, `cockpit-cases-client.spec.mjs` + `cockpit-expert-onboarding.spec.mjs`, `pnpm test:client:whole` (`1/1` pass), `pnpm test:census`, `pnpm verify:fast` (`PASS`, 21 gates)
- 证据坐标: `tests/contracts/cockpit-cases-client.spec.mjs`, `tests/contracts/cockpit-expert-onboarding.spec.mjs`
- 先红检查: `node --import ./checks/test/preload.mjs --test --test-name-pattern="CaseDetailPane forwards non-null sessionId|Cases filterTabs classify status=superseded|CaseDocActions matches adopted and imported" tests/contracts/cockpit-cases-client.spec.mjs tests/contracts/cockpit-expert-onboarding.spec.mjs` -> `3/3 fail`
- 未执行的检查: full `pnpm test`, `pnpm test:coverage`, `pnpm export-dist`, and `pnpm test:mutants --record-baseline` deferred to batch settlement

## Deviation Register

- none: scoped to Cases hub detail/filter and `CaseDocActions` (`BUG-456`, `BUG-457`, `BUG-459`)
