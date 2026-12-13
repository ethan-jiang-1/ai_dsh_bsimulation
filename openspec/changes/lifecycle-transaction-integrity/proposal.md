# Proposal: lifecycle-transaction-integrity

<!-- Check `openspec/rejected/<domain>.md` before designing. Only promote a durable rejected route (`R-NNN`) when it passes the three admission tests in `openspec/rejected/README.md`; never duplicate positive `openspec/specs/`. -->

## Why

<current state and trigger>

## 可观察断言

- 入口: <the page / command / skill a person really reaches; not a test file>
- 看到: <the observable result, one sentence>
- 反例: <which line you can break; which check must go red>

## What Changes

- <observable change>
- 明确不做：<non-scope>

## Capabilities

### New Capabilities

- <none unless no existing owner>

### Modified Capabilities

- `<capability>`: <requirement-level change>

## Impact

- Owner files:
- Compatibility:
- Acceptance:

## Decomposition

<!-- Bug cluster: carried_issues lists every member; why_this_many names the
     one contract family; not_split_because says why one landing. -->

- source_issue: `BUG-768-decide-partial-write`
- change_count: 1
- this_change: none
- carried_issues: `BUG-765-advance-closed-route`, `BUG-773-session-bypasses-pack-gate`, `BUG-774-publish-refusal-no-audit`, `BUG-779-research-plan-terminal-write`, `BUG-780-advance-audit-atomicity`
- why_this_many:
- not_split_because:
- landing_order:

## Change Focus

- primary owner:
- seam: config | skill | protocol | state | gate | ui | distribution
- bounded question:
- adjacent contracts:
- evidence seam:
- not in scope:
- triggered policies:

## Approval

<!-- contract: write `- none: not a protected surface` and delete the approval fields.
     protected: delete the `none` line; write `approver: human: <name>`, `decision: approved`,
     and `rejected_impact: R-NNN... | supersedes R-NNN | none: <reason>` resolving in openspec/rejected/. -->

- none: not a protected surface
- approver:
- date:
- decision: approved
- conditions:
- rejected_impact:

## Routing

- class: contract | protected
- single home:
- discovery entry:
- earliest capture layer:
