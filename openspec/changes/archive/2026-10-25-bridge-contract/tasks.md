# Tasks

## 1. Red tests

- [x] 1.1 Add a state matrix for `pending / 0 / 1 / N / carried / closed` in `tests/checks/openspec-flow.test.mjs`.
- [x] 1.2 Add a source-card mismatch case: pending source, status not ready, count mismatch, change not in `changes`, missing `this_change`.
- [x] 1.3 Add a `carried_by` / `carried_issues` pair and a missing-carrier `已结` case.
- [x] 1.4 Extend `tests/checks/backlog-audit.test.mjs` for pending/carried and the absence of `毕业门` in the report.
- [x] 1.5 Add a `new-change` refusal test for an unready/pending card.

## 2. Implementation

- [x] 2.1 Add `checks/backlog/card.mjs` with header/map parsing, `changeExists`, and a shared placeholder check.
- [x] 2.2 Update `checkCardShape`: map timing, pending/0/1/N, carried_by, all fields, acceptance content, `已结` landing and resolvable changes.
- [x] 2.3 Update `checkChangeShape`: source readiness, map membership, count agreement, `this_change`, `carried_issues`, reverse link.
- [x] 2.4 Update `new-change`: refuse unready/pending, `--carried`, write `source_issue`/`carried_issues`.
- [x] 2.5 Update `move`: refuse a change not in `changes`/`carried_by`; refuse an archive while a named change is missing.
- [x] 2.6 Update `backlog:status`: derive ready/pending/planned/open/carried/landed; warn `change_count > 3`.

## 3. Migration and docs

- [x] 3.1 Migrate `case-artifacts` and `run-gates` to `pending`.
- [x] 3.2 Migrate `cockpit-ask-options` to `carried_by: cockpit-surface` (or `pending` until the carrier opens).
- [x] 3.3 Remove `毕业门`/`可关闭` from the program card and the other live cards; keep their maps.
- [x] 3.4 Update method Steps 1/2.5/3, `_backlog/README.md`, `_backlog/issues/README.md`, `AGENTS.md`, `CONTEXT-MAP.md`, and `docs/guides/60-dev-loop.md`.
- [x] 3.5 Run `pnpm test`, `pnpm verify`, `pnpm openspec:check`; archive with `--skip-specs`; link `bridge-repair`.

## Delivery Record

- 外部行为: live card 现在表达 `pending / 0 / 1 / N / carried_by`；`new-change` 拒绝未就绪或 pending 的 source；`checkChangeShape` 双向校验 source map、count、`this_change` 和 `carried_issues`；`move` 拒绝 map 外的 change 和未齐的多 change archive；`backlog:status` 不再显示 `毕业门`，pending/carried 可读。
- 影响面: `checks/backlog/card.mjs`、`checks/gates/openspec.mjs`、`checks/openspec/new-change.mjs`、`checks/backlog/move.mjs`、`checks/audit/backlog.mjs`、proposal template、method、_backlog README、AGENTS/CONTEXT/dev-loop、五张 live card。
- 实际跑了什么: `node --test tests/checks/openspec-flow.test.mjs`（36/36 pass）；`node --test tests/checks/backlog-move.test.mjs`（14/14 pass）；`node --test tests/checks/backlog-audit.test.mjs`（2/2 pass）；`node --test tests/checks/new-change.test.mjs`（2/2 pass）；`pnpm test` 383/383 pass；`pnpm verify` 9/9 PASS；`pnpm openspec:check` PASS。
- 未执行的检查: 没有真实 product change 使用 `carried_issues` 打开/归档；本次只用 fixture 验证。

## Deviation Register

- deviation: test helper `makeChange` syncs the fixture card map to the change name by default; tests that exercise a mismatch pass `syncCard: false`. Basis: keep negative tests explicit. Landing: `tests/checks/openspec-flow.test.mjs`.
- none: otherwise.
- deviation: the state-matrix tests were written after the first gate implementation; no red run was captured for them. Basis: the live-card ambiguity and pre-change behavior were observed, but this is not a red-first record. Landing: `tests/checks/openspec-flow.test.mjs`; recorded at closeout.
