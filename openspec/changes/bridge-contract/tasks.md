# Tasks

## 1. Red tests

- [ ] 1.1 Add a state matrix for `pending / 0 / 1 / N / carried / closed` in `tests/checks/openspec-flow.test.mjs`.
- [ ] 1.2 Add a source-card mismatch case: pending source, status not ready, count mismatch, change not in `changes`, missing `this_change`.
- [ ] 1.3 Add a `carried_by` / `carried_issues` pair and a missing-carrier `已结` case.
- [ ] 1.4 Extend `tests/checks/backlog-audit.test.mjs` for pending/carried and the absence of `毕业门` in the report.
- [ ] 1.5 Add a `new-change` refusal test for an unready/pending card.

## 2. Implementation

- [ ] 2.1 Add `checks/backlog/card.mjs` with header/map parsing, `changeExists`, and a shared placeholder check.
- [ ] 2.2 Update `checkCardShape`: map timing, pending/0/1/N, carried_by, all fields, acceptance content, `已结` landing and resolvable changes.
- [ ] 2.3 Update `checkChangeShape`: source readiness, map membership, count agreement, `this_change`, `carried_issues`, reverse link.
- [ ] 2.4 Update `new-change`: refuse unready/pending, `--carried`, write `source_issue`/`carried_issues`.
- [ ] 2.5 Update `move`: refuse a change not in `changes`/`carried_by`; refuse an archive while a named change is missing.
- [ ] 2.6 Update `backlog:status`: derive ready/pending/planned/open/carried/landed; warn `change_count > 3`.

## 3. Migration and docs

- [ ] 3.1 Migrate `case-artifacts` and `run-gates` to `pending`.
- [ ] 3.2 Migrate `cockpit-ask-options` to `carried_by: cockpit-surface` (or `pending` until the carrier opens).
- [ ] 3.3 Remove `毕业门`/`可关闭` from the program card and the other live cards; keep their maps.
- [ ] 3.4 Update method Steps 1/2.5/3, `_backlog/README.md`, `_backlog/issues/README.md`, `AGENTS.md`, `CONTEXT-MAP.md`, and `docs/guides/60-dev-loop.md`.
- [ ] 3.5 Run `pnpm test`, `pnpm verify`, `pnpm openspec:check`; archive with `--skip-specs`; link `bridge-repair`.

## Delivery Record

- 外部行为: 尚未执行；Open commit 只落 shape 与测试计划。
- 影响面: card gate、change gate、new-change、move、backlog:status、live card 五张。
- 实际跑了什么: 尚未运行；Land commit 更新。
- 未执行的检查: `pnpm test`、`pnpm verify`、`pnpm openspec:check`（Land commit 执行）。

## Deviation Register

- none: no deviation at open; update at land.
