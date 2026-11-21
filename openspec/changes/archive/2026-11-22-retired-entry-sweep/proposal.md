# Proposal: retired-entry-sweep

## Why

`new-simulation-entry` retired the `新建推演` page in favor of one entry: a new
session plus a pasted BP. The live code no longer registers the tab, but the
retired entry still lives in the install README, the package README, the client
README, the cockpit design, the install-manual generator, a probe, the client
dictionary, and a dead `NewCaseTab` export; the cockpit spec's tab lists still
name it ([BUG-190](../../../_backlog/bugs/BUG-190-new-simulation-contract-drift.md)).
The no-case hint also names it, and the Chinese hint mixes the English `Cases`
([BUG-188](../../../_backlog/bugs/BUG-188-no-case-hint-retired-entry.md)).

## 可观察断言

- 入口: the real Start/right-sidebar guide and the no-case Brief; `pnpm export-dist`'s manual.
- 看到: the guide has `BizSim Cockpit` / `案件` / `推演过程` / `推演设置`; no `新建推演`; the no-case hint says `从 案件 打开一个，或开始一个新会话并贴 BP`; the install manual names the live entry.
- 反例: restore `新建推演` in the client README/dictionaries; `the retired entry has no live carrier` or `the no-case hint names the live entry` goes red.

## What Changes

- Sweep every live carrier to the one-entry wording; the registered tab set is `BizSim Cockpit`, `Cases`, `Process`, `Run settings`.
- Delete the dead `NewCaseTab`/`NewCaseForm` exports and the dead `NEW_ID`/`NEW_KIND` constants; keep `POST /bizsim/cases/new` for CLI/tests.
- Add the documented-tabs and retired-entry guards; update the no-case hint in zh/en; regenerate the client bundle and install manual.
- 明确不做：no new entry, no tab registration change, no route removal, no client tab behavior change.

## Capabilities

### New Capabilities

- none: `cockpit` owns the entry and tab contract.

### Modified Capabilities

- `cockpit`: the tab lists name the four live tabs; the one-entry rule is the only entry.

## Impact

- Owner files: `README.md`, `packages/bizsim-pack/README.md`, `packages/bizsim-pack/src/client/README.md`, `docs/design/40-cockpit.md`, `docs/decisions.md`, `tools/release/export-dist.mjs`, `_dist/安装手册.md`, `packages/bizsim-pack/src/client/dictionaries-{zh,en}.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/constants.mjs`, `packages/bizsim-pack/src/client/index.mjs`, `packages/bizsim-pack/src/client/client.js`, `probes/e2e/cockpit-shot.mjs`, `probes/e2e/README.md`, `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/readme-facts.spec.mjs`, `checks/test/suite-census.json`.
- Compatibility: the four live tabs, the one-entry route, and `POST /bizsim/cases/new` are unchanged; the install manual is regenerated.
- Acceptance: red guards before the sweep, green after; `prove-red` for BUG-190 and BUG-188; J1/J12 controlled observation.

## Decomposition

- source_issue: `BUG-190-new-simulation-contract-drift`
- change_count: 1
- this_change: none
- carried_issues: `BUG-188-no-case-hint-retired-entry`
- why_this_many: one contract family: the live entry and tab set are one fact; the copy and docs are its carriers.
- not_split_because: the hint, the tab list, and the dead surface are the same retirement fact; splitting them re-creates the drift.
- landing_order: 1/1.

## Change Focus

- primary owner: the client entry set and its documented carriers
- seam: ui
- bounded question: which entry does every live carrier name?
- adjacent contracts: the one-entry requirement; the four registered tabs; the Cases empty-state hint.
- evidence seam: the client registration; the dictionary; the live Markdown carriers.
- not in scope: session binding (BUG-185), read-model attribution (186/187), or a new entry.
- triggered policies: none: the cockpit contract is the change; no cross-cutting policy changes this fix

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `registration.mjs`'s live tab set, with the docs derived from it
- discovery entry: the Start/right-sidebar guide and the install manual
- earliest capture layer: the client registration + dictionary
