# Method: issue → OpenSpec change

This is the only bridge from `_backlog` intent to an implemented contract.

**Change cardinality:** one issue maps to the **fewest** OpenSpec changes that
preserve the contract. Default **1**; **0** for pure implementation/doc-only;
**N** only at independent capability/contract or independent-landing
boundaries. OpenSpec owns those boundaries; this method does not invent a finer
partition.

## When to use it

Use it when **all** are true:

- the issue is clarified: problem, expected outcome, scope, non-goals;
- there is an acceptance means (what observation would prove it);
- the change is **requirement-level** (observable, testable behavior), **or**
  the issue explicitly says it is implementation-only;
- an owner file / capability is identifiable;
- a human has approved the change scope when L2/L3.

If the issue is still unclear, stay in `_backlog`. If the change is pure
implementation or doc/tooling-only, skip the delta spec:

- set `skip_specs: true` in `openspec/changes/<change-name>/.openspec.yaml` so
  `openspec validate` accepts a change with no delta;
- archive with `openspec archive <change-name> --skip-specs` (the CLI flag for
  infrastructure, tooling, or doc-only changes).

The flag is not a proposal field. For a doc-only change the metadata file is:

```yaml
schema: spec-driven
skip_specs: true
```

`schema` is required; without it `openspec validate` rejects the skip marker. A
behavior change still needs a delta spec.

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

## Step 2.5 — decide the change set

Do this **after** the capability is identified and **before** writing any
`openspec/changes/<id>/` directory. The answer is a change set, not a task list.

| Outcome | Changes | Action |
|---|---|---|
| No OpenSpec-managed contract change: pure implementation, test, wording, formatting, tooling/docs | **0** | Direct edit with the narrowest evidence. If it must be routed through OpenSpec, omit the delta, set `skip_specs: true` in `openspec/changes/<id>/.openspec.yaml`, and archive with `openspec archive <id> --skip-specs`. |
| One observable behavior owned by one capability | **1** | Default. One proposal, one delta spec, one landing. |
| Several independently landable observable behaviors, or a prerequisite + dependent change | **N** | Exceptional. Each change needs its own proposal, delta spec, approval, and landing order. |

### Split only at OpenSpec boundaries

Start from 1. Split only when at least one is true:

- **Independent capability contracts** — the issue changes observable behavior
  in two or more capabilities, each with its own delta spec and acceptance.
- **Independent landing** — one part can be implemented, verified, and archived
  without the other; a prerequisite/dependent pair.
- **Review or approval boundary** — one part is L2 contract work and another is
  L3 deployment/security/UI, or the combined delta is too large to review as one
  coherent behavior.

Do **not** split by file, module, layer, task, test, owner, agent parallelism, or
"one requirement per change". Those are implementation details, not OpenSpec
boundaries.

**OpenSpec decides.** A change normally maps to one capability's spec delta. If
the observable behavior genuinely spans capabilities but lands as one contract,
keep one change and declare the adjacent capabilities in `## Capabilities`. If
the spec owner is ambiguous, stop at the Stop conditions.

**N > 3 is a smell.** Re-scope the issue (probably two issues) or return it to
`_backlog`; do not create a change factory.

### Change map

Record this in the issue before the first change is written:

```markdown
## Change map
- change_count: 0 | 1 | N
- changes: none | <change-name>, ...
- why_this_many:
- not_split_because:
- landing_order:
```

The human approves the **change set** for L2/L3, not just the first change. Each
change's proposal repeats the map in `## Decomposition`, so the reason survives
after the issue is archived.


## Step 3 — write the change

```sh
pnpm openspec:new <change-name> --issue <card-id> [--count 1] [--no-spec]
```

The script renders `openspec/templates/` and writes `.openspec.yaml`. Do not use
`openspec new change`: it renders the installed package's template, which has no
`Decomposition`, `Change Focus`, `Approval`, or `Routing`, so its output can
never pass `pnpm openspec:check`.

```text
openspec/changes/<change-name>/
  proposal.md
  .openspec.yaml               # doc/tooling-only: schema + skip_specs
  specs/<capability>/spec.md   # delta; omitted when skip_specs
  design.md
  tasks.md
```

`pnpm openspec:check` runs `openspec validate --all --strict` plus the shape
rules (required proposal sections, filled Decomposition, resolvable
`source_issue`, a delta or `skip_specs`, Delivery Record and Deviation Register).
It is part of `pnpm verify`, so a half-written change makes the repo red.

### proposal.md

Required headings:

```markdown
# Proposal: <change-name>

## Why
## What Changes
## Capabilities
## Impact
## Decomposition
- source_issue:
- change_count: 1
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
and close the card with
`pnpm backlog:move <card-id> --status 已结 --change <change-id> --archive`
(a bug reaches `已修` first). References use the stem, not the path.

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
- `--skip-specs` for a behavior change;
- `skip_specs: true` without a doc/tooling-only reason;
- design without alternatives;
- tasks without a delivery record;
- archived issue rewritten to look successful;
- a "plan" directory parallel to changes.

## See also

- Pools and lifecycle: [_backlog README](../README.md)
- Card templates: [issues](../issues/README.md), [bugs](../bugs/README.md)
- The rules the change must satisfy: [openspec config](../../openspec/config.yaml)
