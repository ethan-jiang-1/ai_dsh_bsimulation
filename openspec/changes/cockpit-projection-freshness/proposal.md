# Proposal: cockpit-projection-freshness

<!-- If this change records a durable decision, add one row to docs/decisions.md: <a id="dN"></a>DN, a <=160-character present-tense conclusion, and one resolvable home link. Reasoning stays in design.md; a replaced row moves to ## Superseded / Void. -->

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

- source_issue: `BUG-140-projection-stale-data-after-no-run`
- change_count: 1
- this_change: none
- carried_issues: `BUG-144-decision-view-inject-drops-session`, `BUG-162-projection-late-response-wins`, `BUG-163-decision-view-no-cwd-hides-fetched-data`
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
     and a `decision_id: D<n>` that resolves in docs/decisions.md. -->

- none: not a protected surface
- approver:
- date:
- decision: approved
- conditions:
- decision_id:

## Routing

- class: contract | protected
- single home:
- discovery entry:
- earliest capture layer:
