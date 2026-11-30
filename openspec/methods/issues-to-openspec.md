# Method: card → OpenSpec change

This is the only bridge from `_backlog` intent to an implemented contract. It
stops at the change handoff: the card state machine is
[_backlog/AGENTS.md](../../_backlog/AGENTS.md); the change lifecycle, review level, and closeout are
[openspec/AGENTS.md](../AGENTS.md). Do not restate either here.

**Change cardinality:** one issue maps to the **fewest** OpenSpec changes that
preserve the contract. Default **1**; **0** for a pure direct edit/decision;
**N** only at independent capability/contract or independent-landing
boundaries. Every bug uses a fix change. A **bug cluster** — several cards that
share one contract family (one rule, in one owner or a small set of owners that
must apply it) — uses **one** change: the primary is `--issue`, the rest are
`--carried`. Card count is not the boundary; contract families are. The cluster
pass and the per-member evidence rule are [bug-fix](bug-fix.md). `fix: direct`
is retired. OpenSpec owns the boundaries; this method does not invent a finer
partition.

## When to use it

Use it when **all** are true:

- the card is ready: an issue is `待落地` with a decided `## Change map`, or a
  bug is `修就绪` with root cause and `## 修好判据`;
- there is an acceptance means (what observation would prove it);
- the change is **requirement-level** (observable, testable behavior), **or**
  the card explicitly says it is implementation-only;
- an owner file / capability is identifiable;
- a human has approved the change scope when the change is `protected`.

If the card is still `推敲中`/`调查中`/`需要人`, stay in `_backlog`. If the work is
pure implementation, tests, wording, or a decision, use `change_count: 0` and
close the card with `- change: none (<reason>)`; a routed tooling/docs change is
**1** with `schema: bizsim` + `skip_specs: true`.

## Step 1 — ready the card

The card is the intent record; the change is the contract. Set the frontmatter:

```yaml
---
status: 待落地          # issue; bugs use 修就绪
opened: YYYY-MM-DD
type: Feature | Task | 未定   # issue only
---
```

Issue `待落地` needs `## 问题与期望结果`, `## 验收标准`, `## 方案与取舍`, and a
decided `## Change map`. A 0-change map's `why_this_many` starts with `direct:`
or `none:`. `待落地` is not authorization.

Bug `修就绪` needs root cause and `## 修好判据`; its `## 修复编组` records
solo or cluster, and its `fix` is set when the change is created. Every bug
opens or joins a fix change and lands as `已落修` with the red→green evidence
before review. A cluster shares one change: the primary card is `--issue`, each
member is `--carried`, and every card keeps its own red→green. The grouping pass
is [bug-fix](bug-fix.md), not a second partition here.

## Step 2 — decide the capability (Capability Catalog)

Read the thin Capability Catalog below (or run `openspec list --specs --json`),
then inspect candidates via `openspec show "<id>" --type spec --json --no-scenarios`
before loading full requirement blocks. Reuse an existing capability path when it
owns the behavior; create a new capability only when no current owner exists.

> Navigation only: `openspec/specs/` is the normative behavior source of truth.
> On conflict, main specs win and this table is updated in the same change.

| Capability | Domain | Purpose (what it owns) | Keywords | Not in scope (boundary) |
|---|---|---|---|---|
| `platform/host-boundary` | platform | DSH pin, public packages, Cordis plugin contract, session link, receipts, credentials, host traces | cordis, vendor, receipt, logger, credentials, default-workspace | CLI ops, release tarball |
| `platform/distribution` | platform | Pack manifest, bounded host engine range, reproducible tarball, install surface, handoff, market index | tarball, manifest, engines, market-index, handoff, packIdentity | Local profile/workspace CLI ops, preset orchestration |
| `platform/deployment` | platform | Isolated DSH home, workspace/run-set resolver, setup/doctor/start/clean/uninstall, CLI guards | home, workspace, setup, doctor, start, clean, uninstall, archive | Release packaging, Cordis host hooks |
| `agent/orchestration` | agent | DSH model-visible plane: 5 role presets, tool faces, ordering, byte budgets, Lead skills, H0–H2 cards, durable goal | presets, skills, scaffold, byte-ceiling, goal, subagent, language | Deterministic `state.json` writer, gate algorithms |
| `run/protocol` | run | Phase state machine, sole atomic `state.json` writer, BP/Basis freeze, H0/Basis/H1/H2 decisions, research batch, compass, posture | state.json, advance, decide, H0/H1/H2, block, feedback, research, posture | Export/archive/rerun lifecycle, session logs, gate internals |
| `run/lifecycle` | run | Write-once `RUN_RECORD.md`, atomic rerun, run-set list/index, pack accept/migrate, relocatable entry, export/import, archive/restore/purge, contained I/O | rerun, list, index, migrate-case, export, import, archive, purge | Phase transitions, human decision ledgers |
| `run/evidence` | run | Iteration/digest binding, PEV confirmed set, `closed_unpublished` → present → publish, session-log adapter, trace projection, frozen summary, trajectory diagnosis | publish, present, session-log, trace, trajectory, iteration | Gate pass/fail checks (`run/gates`) |
| `run/gates` | run | Product `bsim check` gates, failure audit ledger, PEV/trace/pack/brief/structure gates, G1–G21 grammar, contained reads, manual drift | bsim check, pev, grammar, G1-G21, drift, CURRENT.md | Repo-side AST linters / typecheck (`CHARTER.md`) |
| `run/legacy` | run | Explicit no-migration compatibility for supported older schemas (`v7`/`v8`) and unversioned legacy runs (retire via `retire_capabilities: true` as floor rises) | v7, v8, legacy skip, root shims, pre-brief FINAL | Dead schemas `< SUPPORTED_SCHEMA_MIN` |
| `artifacts/basis` | artifacts | Declared-use Basis ledger, `SRC-*` source ledger, sensitivity, restricted shell fence, H0 frame refs, Basis digest | BASIS, SRC-*, frame_ref, restricted, digest | Public research approval workflow |
| `artifacts/scenarios` | artifacts | Base/alternative scenario matrix, closed deterministic formula registry, `bsim calc` numeric validation | scenarios, formula_ref, calc, derived-metrics | Basis rows themselves |
| `artifacts/assessment` | artifacts | `D-*` judgment register and settled-evidence rules | D-ID, settled, reviewer, assessment | Final brief rendering |
| `artifacts/candidate-plan` | artifacts | Candidate `PLAN.md` level matrix (`draft`/`candidate`) and required minimum sections | plan_level, candidates, PLAN.md | Candidate confirmation/retry decisions |
| `artifacts/expert-panel` | artifacts | Independent expert panel rubric, distinct structured verdicts, chair dissent preservation | rubric, lens, verdict, dissent, PANEL.md | Subagent spawning mechanics |
| `artifacts/decision-brief` | artifacts | Sole terminal `FINAL.md`, `DECISION.json` single source, derived readiness, grammar-safe rendering, atomic brief commit, `bsim pack` | FINAL, DECISION.json, brief, readiness, pack | Cockpit UI rendering |
| `cockpit/projection` | cockpit | Host read-only HTTP projections (`/bizsim/projection`, `detail=process`/`studio`, `FINAL` route, workspace run-settings, default-workspace switch) | projection, process, studio, run-settings, default-workspace | Browser UI components and client state |
| `cockpit/ui` | cockpit | Browser Web UI: unified right-sidebar tab, Cases hub, Decision Studio/What-If, Expert Room, Quickstart, ambient slots, bilingual copy, responsive layout, Cordis client | sidebar, cases, studio, expert-room, quickstart, i18n, responsive | Case file writes, React/CSS internals |

`pnpm verify` (`process` gate) checks 1:1 parity between this table and
`openspec/specs/` (plus active deltas): adding or retiring a capability without
updating this table fails verification.

### Capability evolution: daily iteration vs controlled rebaseline

- **Daily iteration (stable path)**: add, modify, remove, or rename requirements
  inside an existing capability via delta + `archive`. Retiring an obsolete
  capability uses `REMOVED` on its last requirement plus `retire_capabilities: true`
  in `.openspec.yaml`.
- **Structural migration (controlled rebaseline)**: splitting, merging, or
  moving capability paths (e.g., adopting nested `<domain>/<capability>` paths)
  is **never** a side effect of a feature delta because OpenSpec has no
  capability-level `RENAMED`. Execute it as one dedicated change (with
  independent review and a `D<n>` ledger row) following this 9-step checklist:
  1. map every old capability path and requirement to its target (`KEEP`/`FOLD`/`MOVE`/`EVICT`);
  2. confirm zero active changes touch old or target paths (archive, cancel, or freeze them first);
  3. audit current main specs against shipped code and `presets/` (incl. `presets/*/skills/`) + `scaffold/` rather than historical deltas;
  4. rebuild `openspec/specs/` cleanly in git as one structural baseline (no runtime code changes mixed in);
  5. migrate or discard any remaining active deltas to the new paths;
  6. sync this Capability Catalog, `docs/reference/spec-trace.md`, `CHARTER.md`, `docs/`, and contract tests;
  7. verify `openspec list --specs --json` contains only the intended target identities;
  8. run `openspec validate --specs --strict`, `pnpm openspec:check`, `pnpm verify`, and `pnpm test`;
  9. record the migration decision in `docs/reference/decisions.md` + `openspec/changes/archive/STATUS.md` and pass human `review: user` before resuming ordinary changes.

## Step 2.5 — decide the change set

Do this **after** the capability is identified and **before** writing any
`openspec/changes/<id>/` directory. The answer is a change set, not a task list.

| Outcome | Changes | Action |
|---|---|---|
| No OpenSpec-managed change: direct edit, test, wording, formatting, a decision (issues only) | **0** | No change directory. Record the direct edit or decision in `## 落地关联` as `- change: none (<reason>)` when the card closes. A bug never takes this row: it needs a fix change, using `skip_specs: true` for test/tooling-only work. A routed tooling/docs change is **1**, not 0. |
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

**N > 3 is a smell.** Re-scope the issue (probably two issues) or return it to
`_backlog`; do not create a change factory.

**Bugs split by contract family, not by card.** One family (one rule, applied by
one owner or a small set of owners) → one change, however many cards it carries.
Two families → two changes. A member that needs a different contract, approval,
or an independent landing leaves the cluster; it does not become a second change
for the same family. The cluster pass and the group/split table are
[bug-fix](bug-fix.md); `N > 3` counts families for bugs, not cards.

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
change uses `change_count: 0`, `changes: none`, and `carried_by: <change>`; the
carrier proposal lists it under `carried_issues` while `source_issue` stays the
primary card. A multi-change card's proposals carry `this_change: n/N` in
`## Decomposition`. `N > 3` is a smell; `backlog:status` warns, the human decides.

The human approves the **change set** for a `protected` change, not just the
first change. Each change's proposal repeats the map in `## Decomposition`, so
the reason survives after the card is archived.

## Step 3 — carry intent into the change

A ready card supplies intent and acceptance; it is not a second spec or a complete
technical design. Follow `openspec/schemas/bizsim/schema.yaml` and its templates
for exact shapes; this mapping describes responsibility, not a copy operation:

| Card material | OpenSpec artifact | Carry forward |
|---|---|---|
| Trigger, current state, intended result | `proposal.md` — Why / What Changes | Concise motivation and observable scope, ending with concrete non-scope; link the source card. Keep implementation mechanics out of the rationale. |
| Requirement-level behavior and acceptance intent | `specs/<capability>/spec.md` | For each changed capability, one normative observable behavior and scenarios with WHEN/THEN. Preserve the complete existing requirement when modifying it. Do not invent a delta for documentation/tooling-only work; use `skip_specs`. |
| Technical approach and constraints | `design.md` | How the behavior fits current owners/seams, decisions and rationale, actual alternatives that lost and their failure modes, risks, migration/rollback. Leave only choices that cannot change the agreed contract unresolved. |
| Implementation and verification | `tasks.md` | Order bounded work by dependencies; each task names its completion check. The Delivery Record reports only checks actually run; name unrun checks explicitly. |

The source card remains linked as intent and acceptance history; do not paste it
wholesale into a proposal. A requirement should trace from the agreed outcome to
a spec scenario, then to a task-level check when implementation is in scope. For
`skip_specs` changes, state why there is no behavior delta and make each task
verify its documentation/tooling result instead.

### Semantic review before handoff

Before treating the change as ready for review, check that:

- the proposal solves the card at the approved size, names the existing/new
  capability owner accurately, and makes the non-scope concrete;
- every load-bearing behavior is represented by a requirement/scenario or
  explicitly outside this change, and scenarios distinguish pass from failure;
- important rejection, failure, recovery, or complementary cases are included
  where relevant; assumptions have not become normative requirements without
  confirmation;
- design explains technical decisions without smuggling in new product choices,
  and tasks cover the proposed behavior with credible checks rather than
  unrelated work;
- claims match their evidence owner and limits: structural validation proves
  shape, not semantic correctness or user acceptance; live/page claims need live
  evidence, and uncollected evidence remains uncollected.

This is a human/agent review, not a prose-quality gate. The artifact inventory
(`openspec status --change <id>`) and the shape check
(`openspec validate --all --strict`) are mechanical; run the repository checks
and make any remaining human judgment explicit.

## Step 4 — create the change

```sh
pnpm openspec:new <change-name> --issue <card-id> [--carried <card-id>]... \
  [--count N] [--this-change n/N] [--no-spec]
```

The wrapper creates through `openspec new change --schema bizsim`, renders the
schema templates, resolves `source_issue`/`carried_issues`, and links the card
(`## 落地关联` for an issue; `fix` for a bug). It refuses an issue that is not
`待落地`, a bug that is not `修就绪`/`已落修`, a `pending` map, or a change the
card does not name. For a bug cluster it links the primary and every carried
bug's `fix` to the same change; each card keeps its own red→green.

**The card does not move.** `openspec:new` only links the carrier; the issue stays
`待落地` and the bug stays `修就绪` until the fix lands. There is no `已转化`
state. The change's own lifecycle is
[openspec/AGENTS.md](../AGENTS.md).

**The change lives in git from birth.** Commit the filled change directory at
creation (open), again at landing, and once more at archive — one change per
commit, never two changes folded into one.

Do not create the change directory by hand: `.openspec.yaml` is what `openspec
status` and `archive` read. Shapes are owned by
`openspec/schemas/bizsim/templates/` and `pnpm openspec:check`; do not retype them
here.

## Step 5 — hand off, review, close

- Issue: stays `待落地` through apply/verify/review.
- Bug: `修就绪 → 已落修` after the fix is in the tree (before review).
- Red test first; narrow diff; docs updated to now; `pnpm verify`, `pnpm test`,
  and the narrowest behavior check. Fill the change's `Delivery Record` with what
  actually ran; name unrun checks.
- Review is a guard, not a state. The level comes from the change:
  `protected → user`, `contract with a delta → agent|user`,
  `skip_specs/0-change → skipped` with a note. Mechanical checks never skip.
- Close out: `pnpm openspec:archive <change> --issue <card> --close --review ...`
  archives the change, applies the delta to `openspec/specs/`, closes the card
  (`已结`/`已修`), and archives it in the same closeout. A 0-change card closes
  with `pnpm backlog:move <card> --status 已结 --review ...`.
- Before archiving, scan [`../triggers.md`](../triggers.md) and record why each
  active trigger does not fire. Update `docs/reference/spec-trace.md` for every changed
  requirement; `pnpm test` requires exactly one row per requirement.
- If the archived change is superseded/amended, process-only, or load-bearing,
  update `openspec/changes/archive/STATUS.md`; `pnpm openspec:check` audits it.

The closeout order, review validation, and archive rules are in
[openspec/AGENTS.md](../AGENTS.md). This step only states the bridge's
obligation: the card and its carrier close together.

## Stop conditions

Stop and return to the card when:

- no observable behavior can be named;
- the capability owner is ambiguous;
- approval is missing on a `protected` change;
- acceptance cannot be observed;
- the change would create a second state/authority;
- the implementation requires editing `vendor/dsh`.

## Anti-patterns

- card text becomes a second spec;
- `--skip-specs` for a behavior change;
- `skip_specs: true` without a doc/tooling-only reason;
- design without alternatives;
- tasks without a delivery record;
- an archived card rewritten to look successful;
- a "plan" directory parallel to changes;
- a `去途`/`去向` field beside `## Change map`;
- a card moved to a `review` state instead of recording `review`.

## See also

- Card states and review recording: [_backlog/AGENTS.md](../../_backlog/AGENTS.md)
- Downstream lifecycle: [openspec/AGENTS.md](../AGENTS.md)
- Pools and lifecycles: [_backlog README](../../_backlog/README.md)
- Card templates: [issues](../../_backlog/issues/README.md), [bugs](../../_backlog/bugs/README.md),
  [research](../../_backlog/research/README.md)
- The rules the change must satisfy: [openspec config](../config.yaml)
