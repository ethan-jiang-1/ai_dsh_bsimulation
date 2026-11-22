# Proposal: case-row-error-visibility

## Why

`readCase` degrades one unreadable run bundle into a row that carries `error`,
and the cases route returns it, but the Cases page drops the field: a run whose
`state.json` is truncated renders as a normal unstarted card (`— / — / 未就绪 /
会话未挂接 / 打开`), and the only failure signal is the Open click, which then
shows a raw absolute path and JSON parser text
([BUG-197](../../../_backlog/bugs/BUG-197-malformed-case-card-hides-error.md)).
The host row contract already says the error is the UI's diagnostic; the client
never consumes it.

## 可观察断言

- 入口: the Cases page (`案件`) on a workspace holding a run whose `state.json`
  is `{`.
- 看到: that row's card carries a readable unreadable state (a localized line, the
  raw diagnostic as a detail), its Open is disabled, and a readable sibling still
  renders phase, readiness, and a working Open.
- 反例: drop the `row.error` branch from `CaseCard`; the card test
  `a malformed case row renders its error and does not offer a failing open` goes
  red and the card renders as a normal unstarted case.

## What Changes

- `CaseCard` renders the row's read error as the card's state (a localized
  `cases.unreadable` tag plus a hint line; the raw message stays a `title`
  detail), and disables Open for that row; the `open` closure is guarded so a
  programmatic click cannot start the failing open.
- Two bilingual dictionary keys (`cases.unreadable`, `cases.unreadableHint`) ship
  in `zh` and `en` in this change.
- `pnpm build:client` regenerates `client.js`.
- 明确不做：no route change, no `readCases` row-shape change, no rewrite of the
  raw parser message, no new case state.

## Capabilities

### New Capabilities

- none: `cockpit` owns the cases home and its card.

### Modified Capabilities

- `cockpit`: a case row whose bundle cannot be read is named on its card, and a
  readable row keeps its current card behavior.

## Impact

- Owner files: `packages/bizsim-pack/src/client/surfaces/cases.mjs`,
  `packages/bizsim-pack/src/client/dictionaries-zh.mjs`,
  `packages/bizsim-pack/src/client/dictionaries-en.mjs`,
  `packages/bizsim-pack/src/client/client.js`,
  `tests/contracts/cockpit-client.spec.mjs`, `docs/spec-trace.md`,
  `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`,
  `_dist/安装手册.md`.
- Compatibility: the host row shape, the route, and every readable card are
  unchanged; only a row that already carries `error` renders differently.
- Acceptance: the named client case red before and green after; readable,
  legacy, and not-ready cards keep their behavior; `prove-red` RED then GREEN.

## Decomposition

- source_issue: `BUG-197-malformed-case-card-hides-error`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one contract family: a row's read error is part of the card's
  visible state.
- not_split_because: the card render, the disabled Open, and the two copy keys
  are one behavior on one owner.
- landing_order: 1/1.

## Change Focus

- primary owner: `client/surfaces/cases.mjs` (`CaseCard` and the `open` closure)
- seam: ui
- bounded question: what does a card show when the row's bundle cannot be read?
- adjacent contracts: the host row shape (`readCases`), the cases home's failed
  refresh, the dictionary key parity rule.
- evidence seam: the real client bundle mounted with the cases route response.
- not in scope: the route/cases read (unchanged), the raw message text, a repair
  action inside the page.
- triggered policies: `CHARTER.md` (client copy is bilingual from the first commit)

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: the `CaseCard` error branch
- discovery entry: the Cases page
- earliest capture layer: the client card
