# Proposal: round8-defect-class-truth

## Why

Round 8 hunting (`BUG-1138..BUG-1144`) found seven verified defects in the defect-class recurrence ledger: the backfill omitted dates only retained in `escape-stats` (a class with seven archived bugs reads round 0), class-asset containment is lexical (symlink target and `[.][.]` glob escapes), a null/non-string family row crashes the openspec gate, a live card can backdate its `opened` to lower its round, a prototype-key slug is treated as a registered class, and `编组` accepts any non-empty value.

## 可观察断言

- 入口: `pnpm probe:defect-class --card <id>`, `classGateErrors` / `summarizeClasses` / `classAssetProblems` in `tools/backlog/defect-class.ts`, and `pnpm verify:fast` (openspec gate).
- 看到: a class's round counts every seeded/archived/on-disk date, asset containment rejects paths whose resolved target leaves the repo, malformed ledger rows become named errors, and the `solo|cluster` grouping contract is enforced.
- 反例: reverting any single fix turns its named test in `tests/checks/analyze/round8-defect-class-truth.test.ts` red.

## What Changes

- `tools/backlog/defect-class.ts`: validate family row shape as data, `Object.hasOwn` class lookups, `roundOrdinal` counts every live date, realpath containment for class assets, per-match glob containment, reject unknown `编组` values.
- `probes/analyze/defect-families.json`: backfill the 11 dates present in `escape-stats` daily buckets but missing from `roundDates` (10 classes).
- `tests/checks/analyze/round8-defect-class-truth.test.ts` + `tests/checks/README.md` map row.
- 明确不做：不改 `vendor/dsh/`，不改 `_backlog/_archive/escape-stats.json`，不重建已剪枝的 archived card bodies。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `tools/backlog/defect-class.ts`, `probes/analyze/defect-families.json`, `tests/checks/analyze/round8-defect-class-truth.test.ts`, `tests/checks/README.md`
- Compatibility: classes with restored `roundDates` now count their real rounds; a newly opened card for them must satisfy the recurrence escalation at round ≥2. No shipped pack source changes.
- Acceptance: `tests/checks/analyze/round8-defect-class-truth.test.ts`, `tests/checks/analyze/defect-class.test.ts`, `pnpm verify:fast`, per-card `pnpm backlog:prove-red`.

## Decomposition

- source_issue: `BUG-1138-defect-class-history-round-undercount`
- change_count: 1
- this_change: none
- carried_issues: `BUG-1139-defect-class-asset-symlink-escape`, `BUG-1140-defect-class-asset-glob-escape`, `BUG-1141-defect-class-ledger-null-row-crash`, `BUG-1142-defect-class-opened-backdate-round-reset`, `BUG-1143-defect-class-proto-key-lookup`, `BUG-1144-defect-class-grouping-value-unchecked`
- why_this_many: All seven cards are one contract family — the defect-class ledger and its gate (`tools/backlog/defect-class.ts` + registry data) must count rounds, contain assets, and read malformed rows fail-closed.
- not_split_because: One reader/gate module and its registry; splitting would duplicate the same reads without a separate contract.
- landing_order: 2 of 9 in the Round 8 bug-fix wave.

## Change Focus

- primary owner: `tools/backlog/defect-class.ts`
- seam: tooling
- bounded question: Does the defect-class ledger count every historical round, contain its asset paths, treat malformed rows as data, and enforce its grouping contract?
- adjacent contracts: `openspec/methods/bug-fix.md` §4b, `_backlog/AGENTS.md` family guard
- evidence seam: `tests/checks/analyze/round8-defect-class-truth.test.ts`
- not in scope: `vendor/dsh/`, archived card bodies, `escape-stats.json`
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/changes/round8-defect-class-truth/`
- discovery entry: `_backlog/bugs/BUG-1138..1144`
- earliest capture layer: in-process defect-class suite (`tests/checks/analyze/`)
