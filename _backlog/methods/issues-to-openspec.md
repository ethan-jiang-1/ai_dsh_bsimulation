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
- a human has approved the change scope when the change is `protected`;

If the issue is still unclear, stay in `_backlog`. If the change is pure
implementation or doc/tooling-only, skip the delta spec: the rule, the metadata
shape (`schema: bizsim` + `skip_specs: true`), and the archive flag live in
the 0-change row of the Step 2.5 table below — one owner, not two.

## Step 1 — ready the issue

Set the issue header:

```markdown
> 立卡: YYYY-MM-DD | 状态: 推敲中 | 类型: Feature/Task/未定
```

When the card is clarified, set `状态: 已完备`. A `## Change map` is optional
while the card is `推敲中` / `需要人`; it is required at `已完备` and `已结`.
There is no `毕业门` field: whether a card has an open or archived change is
derived from its map and the change directories. `backlog:status` prints that
derived state.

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
| gate applicability, failure ledger, publish evidence | `run-gates` |
| v7/v8 compatibility, legacy gate skips | `legacy-runs` |
| B-* rows, gaps, freeze | `simulation-basis` |
| driver tree, scenarios, calculator | `scenario-model` |
| D-* register, settlement, decision sources | `assessment` |
| PLAN.md, plan levels, candidate sections | `candidate-plan` |
| panel rubric, verdicts, dissent | `expert-panel` |
| FINAL sections, provenance, present | `decision-brief` |
| projection, tabs, cases home, locale, brand | `cockpit` |
| artifact manifest, install/upgrade/uninstall, host compatibility | `distribution` |
| standalone bootstrap, data root, environment doctor | `deployment` |

`pnpm verify` checks that every directory under `openspec/specs/` has a row
here: adding a capability without naming it fails the process gate.

## Step 2.5 — decide the change set

Do this **after** the capability is identified and **before** writing any
`openspec/changes/<id>/` directory. The answer is a change set, not a task list.

| Outcome | Changes | Action |
|---|---|---|
| No OpenSpec-managed change: direct edit, test, wording, formatting, a decision | **0** | No change directory. Record the direct edit or decision in `## 落地关联` as `- change: none (<reason>)` when the card closes. A routed tooling/docs change is **1**, not 0: use `.openspec.yaml` `schema: bizsim` + `skip_specs: true` and archive with `--skip-specs`. A behavior change still needs a delta spec. |
| One observable behavior owned by one capability | **1** | Default. One proposal, one delta spec, one landing. |
| Several independently landable observable behaviors, or a prerequisite + dependent change | **N** | Exceptional. Each change needs its own proposal, delta spec, approval, and landing order. |

### Split only at OpenSpec boundaries

Start from 1. Split only when at least one is true:

- **Independent capability contracts** — the issue changes observable behavior
  in two or more capabilities, each with its own delta spec and acceptance.
- **Independent landing** — one part can be implemented, verified, and archived
  without the other; a prerequisite/dependent pair.
- **Review or approval boundary** — one part is a `contract` change and another
  is `protected` (state semantics, human decisions, FINAL provenance, identity
  or digest versioning, the vendor boundary), or the combined delta is too large
  to review as one coherent behavior.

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
- change_count: pending | 0 | 1 | N
- changes: none | <change-name>, ...
- carried_by: <change-name>          # only with 0 + none
- why_this_many:
- not_split_because:
- landing_order:
```

`pending` is the legal "not decided" state: it names no changes and its
`why_this_many` says which capability boundary is still open. `0` means no
OpenSpec change (direct edit or decision). A card delivered by another card's
change uses `change_count: 0`, `changes: none`, and `carried_by: <change>`;
the carrier proposal lists it under `carried_issues` while `source_issue`
stays the primary card. A multi-change card's proposals carry
`this_change: n/N` in `## Decomposition`. `N > 3` is a smell; `backlog:status`
warns, the human decides.

The human approves the **change set** for a `protected` change, not just the
first change. Each change's proposal repeats the map in `## Decomposition`, so
the reason survives after the issue is archived. A multi-change protected
program still records one D-line per protected change; a set-level approval is
a human note in `conditions`, not a stored field.


## Step 3 — prepare and review artifact content

A ready issue supplies intent and acceptance; it is not a second spec or a complete technical design. Before creating the change, confirm that another reader can recover:

- **Problem and result:** the observable situation that prompted the work and the user-visible outcome sought.
- **Boundary:** included behavior, concrete non-scope, and important compatibility or failure constraints.
- **Acceptance means:** what observation would distinguish success from failure, including negative or complementary cases when the behavior is conditional. Name a credible evidence route when known; do not claim evidence has already been collected.
- **Authority and ownership:** confirmed capability owner and change set, plus any required human approval. Separate confirmed facts, assumptions, recommendations, and unresolved human judgments; confirmation of an assumption does not make it a fact.

Do not require every implementation choice to be settled. Resolve an unknown before opening the change when its answer could change observable behavior, scope, capability/change boundaries, protected approval, or acceptance. Investigate answerable technical facts from code, tests, docs, or a bounded probe. Ask the human for business choices, acceptable risk, taste, or authorization. Keep the dependent conclusion open while either is unresolved. A technical choice that does not change the agreed contract or acceptance may be decided in `design.md`, with its rationale and actual alternatives.

### Carry intent into the BizSim artifacts

Follow `openspec/schemas/bizsim/schema.yaml` and its templates for exact shapes; this mapping describes responsibility, not a copy operation:

| Issue material | OpenSpec artifact | Carry forward |
|---|---|---|
| Trigger, current state, intended result | `proposal.md` — Why / What Changes | Concise motivation and observable scope, ending with concrete non-scope; link the source issue. Keep implementation mechanics out of the rationale. |
| Requirement-level behavior and acceptance intent | `specs/<capability>/spec.md` | For each changed capability, state one normative observable behavior and scenarios with WHEN/THEN. Scenarios make the pass/fail case concrete, including relevant errors, boundaries, or complementary states. Preserve the complete existing requirement when modifying it. Do not invent a delta for documentation/tooling-only work; use the repository's `skip_specs` rule. |
| Technical approach and constraints | `design.md` | Explain how the behavior fits current owners/seams, decisions and rationale, actual alternatives that lost and their failure modes, risks, and migration/rollback where relevant. Leave only choices that cannot change the agreed contract unresolved. |
| Implementation and verification | `tasks.md` | Order bounded work by dependencies; each task names its completion check. Cover the requirements and any needed docs in the group that implements them. The Delivery Record reports only checks actually run; name unrun checks explicitly. |

The source issue remains linked as intent and acceptance history; do not paste it wholesale into a proposal or duplicate the full spec there. A requirement should trace from the agreed outcome to a spec scenario, then to a task-level check when implementation is in scope. For `skip_specs` changes, state why there is no behavior delta and make each task verify its documentation/tooling result instead.

### Semantic review before handoff

Before treating the change as ready for review, check that:

- the proposal solves the issue at the approved size, names the existing/new capability owner accurately, and makes the non-scope concrete;
- every load-bearing behavior is either represented by a requirement/scenario or explicitly outside this change, and scenarios can distinguish pass from failure;
- important rejection, failure, recovery, or complementary cases are included where relevant; assumptions have not become normative requirements without confirmation;
- design explains technical decisions without smuggling in new product choices, and tasks cover the proposed behavior with credible checks rather than unrelated work;
- claims match their evidence owner and limits: structural validation proves shape, not semantic correctness or user acceptance; live/page claims need live evidence, and uncollected evidence remains uncollected.

This is a human review, not a new prose-quality gate. A green `openspec status` only means configured artifact outputs exist; run the existing strict OpenSpec and repository checks and make any remaining human judgment explicit.

## Step 4 — write the change

```sh
pnpm openspec:new <change-name> --issue <card-id> [--carried <card-id>]...   [--count N] [--this-change n/N] [--no-spec]
```

The script creates the directory through `openspec new change --schema bizsim`,
then renders `openspec/schemas/bizsim/templates/` and resolves `source_issue` /
`carried_issues`. It refuses a source card that is not `已完备` (or a bug that is
not `修就绪`/`已落修`), a `pending` map, or a change the card does not name.
`--carried` is for co-delivery; the carried card must set `carried_by` first.
Do not create the directory by hand: `.openspec.yaml` is what `openspec status`
and `archive` read.

**The change lives in git from birth.** Commit the filled change directory at
creation (open), again at landing, and once more at archive — one change per
commit, never two changes folded into one. A change whose proposal state was
never committed is unauditable: reviewers see only "born archived".

```text
openspec/changes/<change-name>/
  proposal.md
  .openspec.yaml               # doc/tooling-only: schema + skip_specs
  specs/<capability>/spec.md   # delta; omitted when skip_specs
  design.md
  tasks.md
```

`pnpm openspec:check` runs `openspec schema validate bizsim` plus
`openspec validate --all --strict` and the shape rules (required proposal
sections with real content, filled Decomposition, resolvable `source_issue`,
explicit `schema: bizsim`, class-specific Approval, declared Capabilities
matching the delta, a delta or `skip_specs`, and the four-field Delivery Record).
It is part of `pnpm verify`, so a half-written change makes the repo red.

### proposal.md / design.md / tasks.md shapes

The templates in `openspec/schemas/bizsim/templates/` are the **one owner** of
the file shapes (`pnpm openspec:new` renders them; do not retype them here).
`Decomposition` carries source_issue, change_count, this_change, carried_issues,
why_this_many, not_split_because, landing_order.
`this_change` is required when the source card owns more than one change;
`carried_issues` lists cards whose `carried_by` names this change. Anything
missing is named by `pnpm openspec:check`, so the gate — not this page — is the
authority on shape.

`Routing.class` selects the approval path. `contract` writes
`- none: not a protected surface`; `protected` writes
`approver: human: <name>`, `date`, `decision: approved`, `conditions`, and
`decision_id: D<n>` that resolves in `docs/decisions.md`. The gate strips HTML
comments and pure placeholders before it tests a section, so a heading with
`<!-- todo -->` is empty. `class` is self-declared: the gate checks the approval
consequence, not whether the delta touches state/FINAL/identity/vendor; a
reviewer re-checks that surface. These rules apply to active changes; changes
archived before `shape-v2-closeout` are shape v1 and are not re-graded (D51).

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

### design.md / tasks.md

The shapes live in `openspec/schemas/bizsim/templates/design.md` and
`openspec/schemas/bizsim/templates/tasks.md`; `pnpm openspec:new` renders them. The
gate (`pnpm openspec:check`) names missing sections and fields, and
`pnpm openspec:audit` checks the archived closeout (no open box, four-field
Delivery Record). Do not retype the shapes here: a second copy drifts.

## Step 5 — implement and verify

- Narrow diff; change only the owner files.
- Red test first; then implementation.
- Run `pnpm verify`, `pnpm test`, and the narrowest behavior check.
- Update `docs/` to now; add a line to `docs/decisions.md` if the tradeoff is
  durable.
- Add, modify, or remove the `docs/spec-trace.md` row for every changed
  requirement; `pnpm test` requires exactly one row per requirement.
- Fill `Delivery Record` with what actually ran. "Should pass" is not a result.

## Step 6 — archive and close

```sh
pnpm openspec:archive <change-name> --skip-specs [--issue <card-id>] [--close]
```

The wrapper runs `pnpm openspec:check`, `openspec archive` (with
`--skip-specs` when the change is tooling/docs), regenerates
`openspec/changes/archive/INDEX.md`, and links the owning card. Without
`--issue` it only archives. `--issue` links the card but keeps it live;
`--close` archives the card only after every named change exists. For a
multi-change card, call it once per change and use `--close` on the last one.

If the archived change is superseded/amended, process-only, or load-bearing,
update `openspec/changes/archive/STATUS.md`; `pnpm openspec:check` audits its
names, banners, process-only set, successor decisions, and links.

`pnpm openspec:index` is the index-only command; `pnpm openspec:check` fails
while the index is stale. A dated archive name is resolved by its stem, so the
caller never passes `YYYY-MM-DD-<id>` by hand. The raw
`openspec archive <change-name> [--skip-specs]` remains the escape hatch; it
does not run the repository gate.

A bug reaches `已修` before its card is archived; the wrapper does that
transition with `--close` when `--issue` names a bug. References use the stem,
not the path.

Before archiving, scan [`_backlog/triggers.md`](../triggers.md) and record in the
change or card why each active trigger does not fire. `backlog:move` prints the
active trigger ids on archive as a convention/reminder; it is not a gate.

## Stop conditions

Stop and return to the issue when:

- no observable behavior can be named;
- the capability owner is ambiguous;
- approval is missing on a `protected` change;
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
