# Proposal: round8-rule-enforcement-truth

## Why

Round 8 hunting (`BUG-1185..1192`) found eight verified rule-enforcement defects: a non-string exemption owner/expiry crashes three gates; a level-3 numbered invariant is merged into the previous one and last Detector wins; 删除项 accepts dashes/TODO/none/fenced/borrowed continuations; the complexity gate does not require an allowlist reason; a `无（reason）` declaration that names a token becomes enforced; combined `Owner / Detector` doc links are judged as detectors; exemption owners accept placeholders/teams/roles; expiry uses the UTC date instead of the local calendar day.

## 可观察断言

- 入口: `exemptionLockErrors`, `complexityProblems`, `charterDetectorRows` / `charterDetectorProblems`, `checkChangeShape`.
- 看到: locks name bad types and reject placeholder owners; complexity allows require a reason; detector rows keep per-invariant `无` and reference state (h3 boundaries, accumulation, no doc leaks); 删除项 placeholders and fence examples are red; the expiry default uses the local calendar.
- 反例: reverting any single fix turns its named test in `tests/checks/gates/round8-rule-enforcement.test.ts` red.

## What Changes

- `checks/quality/coverage-gate.ts`: `OWNER_ID` rejects placeholders/teams/roles; `exemptionLockErrors` accepts `unknown` fields and emits a named error instead of throwing; `today()` uses `localDate()`.
- `checks/gates/complexity.ts`: `complexityProblems` requires a non-empty `reason` on allowlist entries.
- `checks/gates/charter-detectors.ts`: numbered headings at h2-h6 start invariant rows; detector lines accumulate; an explicit `无` clears refs; combined Owner/Detector doc links are excluded.
- `checks/gates/openspec.ts`: 删除项 is read only inside the Delivery Record outside fences and rejects dash/TODO/none placeholders and borrowed continuation lines.
- `tests/checks/gates/round8-rule-enforcement.test.ts`, `tests/checks/README.md`.
- 明确不做：不改 `vendor/dsh/`，不改 shipped pack surface。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `checks/quality/coverage-gate.ts`, `checks/gates/complexity.ts`, `checks/gates/charter-detectors.ts`, `checks/gates/openspec.ts`, `tests/checks/gates/round8-rule-enforcement.test.ts`, `tests/checks/README.md`
- Compatibility: the real CHARTER has only `## N.` rows and its owners/expiries are named humans, so repository gates stay green; malformed inputs now produce named errors instead of crashes.
- Acceptance: new rule-enforcement suite, charter-detectors/complexity/coverage-gate/openspec-flow suites, `pnpm verify:fast`, per-card `pnpm backlog:prove-red`.

## Decomposition

- source_issue: `BUG-1185-exemption-lock-nonstring-owner-crash`
- change_count: 1
- this_change: none
- carried_issues: `BUG-1186-charter-detector-h3-last-wins`, `BUG-1187-delivery-record-subtraction-placeholder`, `BUG-1188-complexity-reason-not-required`, `BUG-1189-charter-none-reason-ref-enforced`, `BUG-1190-combined-owner-detector-doc-link`, `BUG-1191-owner-regex-placeholder`, `BUG-1192-expiry-utc-vs-local-date`
- why_this_many: All eight cards are one contract family — the aggregate rule-enforcement gates must read their own locks, allowlists, detector rows and delivery fields structurally.
- not_split_because: They share one report predicate layer (`checks/gates` + `checks/quality`) and one fixture style; splitting would duplicate the charter/fixture harness.
- landing_order: 9 of 9 in the Round 8 bug-fix wave.

## Change Focus

- primary owner: `checks/gates/charter-detectors.ts`
- seam: gate
- bounded question: Do the rule-enforcement gates reject malformed locks, allowlists, detector declarations and delivery fields by name without crashing?
- adjacent contracts: `run/gates`, `platform/deployment`
- evidence seam: `tests/checks/gates/round8-rule-enforcement.test.ts`
- not in scope: `vendor/dsh/`, shipped pack surface
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/changes/round8-rule-enforcement-truth/`
- discovery entry: `_backlog/bugs/BUG-1185..1192`
- earliest capture layer: in-process rule gate specs (`tests/checks/gates/`)
