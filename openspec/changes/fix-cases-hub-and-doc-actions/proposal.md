# Proposal: fix-cases-hub-and-doc-actions

## Why

Three defects across `Cases` preview/filtering and `CaseDocActions` broke `cockpit/ui` invariants:
1. `CaseDetailPane` (`packages/bizsim-pack/src/client/surfaces/cases.mjs`) hardcoded `sessionId: null` into `FinalLink`, `briefNotReady`, and `briefDocument`, causing `openCaseDocument` to abort silently on every document link click inside the preview pane (`BUG-456`).
2. `filterItems` checked only `item.row.phase === 'closed'` instead of sharing `groupCases`'s `phase === 'closed' || status === 'superseded'` terminal predicate, misclassifying superseded non-closed cases under `Active` instead of `Closed` (`BUG-457`).
3. `CASE_PATH_RE` in `packages/bizsim-pack/src/client/surfaces/doc-actions.mjs` required `runs/case-*`, hiding the `CaseDocActions` toolbar on valid non-`case-` run directories produced by `bsim adopt` or `bsim import` (`BUG-459`).

## 可观察断言

- 入口: Cases hub (`Cases` filters & `CaseDetailPane` doc links) and right-sidebar document preview (`CaseDocActions`)
- 看到: `CaseDetailPane` passes a non-null `sessionId` (`selected.row.sessionId || props.sessionId`) so `FINAL` and evidence doc links invoke `openDocument`; `Active`/`Closed` filter tabs classify `status === 'superseded'` consistently with `All` (`groupCases`); `CaseDocActions` renders on `runs/<slug>/...` for any non-dot/non-underscore directory while keeping `runs/_inbox-*` and `runs/.archive` hidden.
- 反例: reverting any of the three fixes breaks the regression tests in `tests/contracts/cockpit-cases-client.spec.mjs` or `tests/contracts/cockpit-expert-onboarding.spec.mjs`.

## What Changes

- Extract shared `isClosedCaseRow(row)` helper in `packages/bizsim-pack/src/client/cases.mjs` and reuse it across `groupCases` and `filterItems` (`surfaces/cases.mjs`).
- Pass `selected.row.sessionId || resolvedSessionId || fallbackSessionId || null` from `Cases` into `CaseDetailPane` and forward it with `preferRunHref: true` into `FinalLink`, `briefNotReady`, and `briefDocument` (`primitives.mjs`, `surfaces/brief.mjs`), so `<a href>` still targets `/bizsim/final?run=...` during Cases run-path previews while `onClick` / `EvidenceFooter` open documents in the sidebar session.
- Broaden `CASE_PATH_RE` in `packages/bizsim-pack/src/client/surfaces/doc-actions.mjs` from `case-[^/\\]+` to `(?![._])[^/\\]+` (matching `cockpit/cases.mjs`).
- Rebuild `packages/bizsim-pack/client/client.js` and add permanent regressions in `tests/contracts/cockpit-cases-client.spec.mjs` and `tests/contracts/cockpit-expert-onboarding.spec.mjs`.
- 明确不做：不改变 DSH `dsh-resource://file/session/<id>/<path>` 资源协议或 `openCaseDocument` 签名。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/client/cases.mjs`, `packages/bizsim-pack/src/client/primitives.mjs`, `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/surfaces/doc-actions.mjs`, `packages/bizsim-pack/client/client.js`
- Compatibility: backward-compatible across linked/unlinked cases and existing `runs/case-*` paths.
- Acceptance: `tests/contracts/cockpit-cases-client.spec.mjs`, `tests/contracts/cockpit-expert-onboarding.spec.mjs`, `pnpm test:client:whole`, `pnpm verify:fast`.

## Decomposition

- source_issue: `BUG-456-cases-detail-pane-doc-links-dead-null-session`
- change_count: 1
- this_change: none
- carried_issues: `BUG-457-cases-filter-misclassifies-superseded-as-active`, `BUG-459-case-doc-actions-misses-non-case-prefix-runs`
- why_this_many: All three bugs belong to Cases hub list/preview navigation and case-scoped document actions under `cockpit/ui`.
- not_split_because: One Cases/document navigation cluster sharing run-directory identity and terminal-status rules.
- landing_order: 1

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/cases.mjs`, `packages/bizsim-pack/src/client/primitives.mjs`, `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/surfaces/doc-actions.mjs`
- seam: ui
- bounded question: Do Cases filters, detail-pane document links, and `CaseDocActions` agree with host run lifecycle and run-directory identity rules?
- adjacent contracts: `packages/bizsim-pack/src/cockpit/cases.mjs`, `packages/bizsim-pack/src/client/dsh-primitives.mjs`
- evidence seam: `tests/contracts/cockpit-cases-client.spec.mjs`, `tests/contracts/cockpit-expert-onboarding.spec.mjs`
- not in scope: ExpertToolCard icons, Composer bar, What-If sliders
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/surfaces/doc-actions.mjs`
- discovery entry: Cases main panel & right-sidebar document preview
- earliest capture layer: `tests/contracts/cockpit-cases-client.spec.mjs`, `tests/contracts/cockpit-expert-onboarding.spec.mjs`
