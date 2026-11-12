# Tasks

## 1. Surface

- [x] 1.1 Red test: no `bizsim-new` page registration, no inline form in Cases;
      Cases empty state names "new session + BP" in zh and en.
- [x] 1.2 Remove the `NEW_ID` tab type/body/title registrations.
- [x] 1.3 Remove the Cases `creating` state, `new.open` CTA and inline form;
      add the empty-state sentence (zh + en).
- [x] 1.4 Update client contract tests (tab count, chips, registrations, keys).
- [x] 1.5 Keep the route; add/keep a route smoke test.

## 2. Verification

- [x] 2.1 `pnpm test`.
- [x] 2.2 `pnpm verify:fast`.
- [x] 2.3 `pnpm openspec:check`.
- [x] 2.4 Contract-level: the empty-state copy is pinned in both dictionaries and
      no `新建推演` tab is registered. A live Cases empty state was not reachable in
      the current dev workspace (it has cases); named as unrun.

## Delivery Record

- 外部行为: the `新建推演` page and the Cases inline form are gone; Cases empty
  state says new session + paste BP (zh + en); the route remains.
- 影响面: cockpit client entry; route retained.
- 验收面: L1
- 证据等级: deterministic test
- 实际跑了什么: `pnpm test` (0 fail); client contract suites; `pnpm verify:fast`;
  `pnpm openspec:check`.
- 未执行的检查: live Cases empty state (workspace had cases); full `pnpm verify`.

## Deviation Register

- none: no deviation.
