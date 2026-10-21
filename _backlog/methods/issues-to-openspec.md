# Method: issue → OpenSpec change

This is the only bridge from `_backlog` intent to an implemented contract.

## When to use it

Use it when **all** are true:

- the issue is clarified: problem, expected outcome, scope, non-goals;
- there is an acceptance means (what observation would prove it);
- the change is **requirement-level** (observable, testable behavior), **or**
  the issue explicitly says it is implementation-only;
- an owner file / capability is identifiable;
- a human has approved the change scope when L2/L3.

If the issue is still unclear, stay in `_backlog`. If the change is pure
implementation, skip the delta spec and use `skip_specs: true`.

## Step 1 — graduate the issue

Set the issue header:

```markdown
> 立卡: YYYY-MM-DD | 状态: 推敲中 | 类型: Feature/Task/未定 | 毕业门: 未过 | 可关闭: 否
```

When ready:

```markdown
> 毕业门: 已过 | 可关闭: 否
```

Add:

```markdown
## 方案与取舍
## 验收标准
## 落地关联
- change: <change-name> (YYYY-MM-DD, proposed|applied|archived)
```

The issue remains non-authoritative. Do not edit `openspec/specs/` from the card.

## Step 2 — decide the capability

Read `openspec/specs/`. Reuse an existing capability when it owns the behavior.
Create a new capability only when no current owner exists.

| Behavior | Capability |
|---|---|
| DSH pin, public packages, compatibility | `host-boundary` |
| phases, state, transitions, HITL | `run-protocol` |
| B-* rows, gaps, freeze | `simulation-basis` |
| driver tree, scenarios, calculator | `scenario-model` |
| panel rubric, verdicts, dissent | `expert-panel` |
| FINAL sections, provenance, present | `decision-brief` |

## Step 3 — write the change

```text
openspec/changes/<change-name>/
  proposal.md
  specs/<capability>/spec.md   # delta; omit if skip_specs
  design.md
  tasks.md
```

### proposal.md

Required headings:

```markdown
# Proposal: <change-name>

## Why
## What Changes
## Capabilities
## Impact
## Change Focus
- primary owner:
- seam: config | skill | protocol | state | gate | ui | distribution
- bounded question:
- adjacent contracts:
- evidence seam:
- not in scope:
- triggered policies:

## Approval
- approver:
- date:
- decision: approved | rejected
- conditions:

## Routing
- level: L2 | L3
- owner files:
- single home:
- discovery entry:
- earliest capture layer:
```

### delta spec

Use `## ADDED Requirements` / `## MODIFIED Requirements` /
`## REMOVED Requirements` / `## RENAMED Requirements`. Each requirement:

```markdown
### Requirement: <one observable behavior>
<short normative text; <= 500 chars>

#### Scenario: <case>
- **WHEN** ...
- **THEN** ...
```

Keep the requirement short; put edge cases in scenarios. A requirement longer
than 500 characters fails `openspec validate --strict`.

### design.md

```markdown
# Design

## Context
## Goals / Non-Goals
## Decisions
## Alternatives
（real alternatives and why they lost; if none: `none: <reason>`）
## Risks / Trade-offs
## Migration Plan
```

### tasks.md

```markdown
# Tasks

## 1. <group>
- [ ] 1.1 <red test first>
- [ ] 1.2 <implementation>
- [ ] 1.3 <docs/decision>

## Delivery Record
- 外部行为:
- 影响面:
- 实际跑了什么:
- 未执行的检查:

## Deviation Register
- none: <reason> | <deviation + basis + landing place>
```

## Step 4 — implement and verify

- Narrow diff; change only the owner files.
- Red test first; then implementation.
- Run `pnpm verify`, `pnpm test`, and the narrowest behavior check.
- Update `docs/` to now; add a line to `docs/decisions.md` if the tradeoff is
  durable.
- Fill `Delivery Record` with what actually ran. "Should pass" is not a result.

## Step 5 — archive and close

```sh
openspec validate <change-name> --strict
openspec archive <change-name> --yes
```

Then update the issue's `## 落地关联` with the change name, date, and status,
and `git mv` the issue to `_backlog/_archive/`.

## Stop conditions

Stop and return to the issue when:

- no observable behavior can be named;
- the capability owner is ambiguous;
- approval is missing for L2/L3;
- acceptance cannot be observed;
- the change would create a second state/authority;
- the implementation requires editing `vendor/dsh`.

## Anti-patterns

- issue text becomes a second spec;
- `skip_specs: true` for a behavior change;
- design without alternatives;
- tasks without a delivery record;
- archived issue rewritten to look successful;
- a "plan" directory parallel to changes.
