# Method: card → OpenSpec change

The single bridge from `_backlog` intent to an OpenSpec change. Card states live
in [_backlog/AGENTS.md](../../_backlog/AGENTS.md); change lifecycle, review
levels, and closeout live in [openspec/AGENTS.md](../AGENTS.md). Do not restate
either here.

**Change cardinality:** one issue maps to the **fewest** OpenSpec changes that
preserve the contract. Default **1**; **0** for pure direct edits/decisions
(issues only); **N** only at independent capability/contract or landing
boundaries. Every bug uses a fix change (`fix: direct` is retired); a bug
cluster sharing one contract family uses one change (`--issue` + `--carried`,
see [bug-fix](bug-fix.md)).

**Research first:** an unresolved question belongs in `_backlog/research/`;
once the answer is settled its explicit issue crosses this bridge. Do not open
a change to find the answer.

## When to use it

- Card is ready (`待落地` with decided `## Change map`, or bug `修就绪` with
  root cause and `## 修好判据`), acceptance is observable, owner/capability is
  identifiable, and `protected` changes have human approval.
- Pure docs/tooling/tests/wording/decision maintenance (no product spec or
  `protected` impact) may settle as `change_count: 0` with itemized `ACk`
  evidence; formally routed or guarded maintenance changes use **1** change
  with `schema: bizsim` + `skip_specs: true`.

## Step 1 — ready the card

Issue `待落地` needs `## 问题与期望结果`, `## 验收标准`, `## 方案与取舍`, decided
`## Change map`, and `## OpenSpec 落点` with real `capability`, `入口`, `看到`,
`反例`, `证据面`, `明确不做` values (0-change `why_this_many` starts with `direct:`
or `none:`). Bug `修就绪` needs root cause, `## 修好判据`, and `## 修复编组`.

## Step 2 — decide the capability

Read [`../CAPABILITIES.md`](../CAPABILITIES.md) (sole Capability Catalog owner)
before filling `Capabilities`; reuse an existing owner unless no owner exists
and all four positive signals hold.

## Step 2.5 — decide the change set

| Outcome | Changes | Action |
|---|---|---|
| Direct edit, tests, wording, non-contract CI/tooling, or decision (issues only) | **0** | No change dir; close with `- change: none (<reason>)` and itemized `ACk: <coordinate>`. Bugs never take this row. |
| One observable behavior / one contract family | **1** | Default. One proposal, one delta (or `skip_specs: true`), one landing. |
| Independent capability contracts, landing prerequisites, or `protected` boundary | **N** | Exceptional. Separate proposal, delta, approval, and landing order (`N > 3` is a smell). |

**Split only at OpenSpec boundaries** — independent capability contracts,
independent landing, or review/approval boundary (`contract` vs `protected`).
Never split by file, module, layer, task, test, owner, or agent parallelism.
Bugs split by contract family, not card count.

**Sequence:** N is landing cardinality, not permission to work in parallel.
Open one active change at a time; finish and archive it before opening the
next. `openspec:new` warns when another active change exists.

### Change map

```markdown
## Change map
- change_count: pending | 0 | 1 | N
- changes: none | <change-name>, ...
- carried_by: <change-name>          # only with 0 + none
- why_this_many:
- not_split_because:
- landing_order:
```

`pending` is legal only while a capability boundary is open. Carried cards
use `change_count: 0`, `changes: none`, `carried_by: <change>` and appear in
the carrier's `carried_issues`. Multi-change proposals record `this_change: n/N`.

## Step 3 — carry intent into the change

Follow `openspec/schemas/bizsim/schema.yaml` and its templates:

| Card material | Artifact | Responsibility |
|---|---|---|
| Trigger, state, outcome | `proposal.md` | Concise Why / What Changes + concrete non-scope; link source card. |
| Observable requirements | `specs/<cap>/spec.md` | WHEN/THEN scenarios; prefer `MODIFIED` over micro `ADDED`; use `skip_specs` for non-behavior work. |
| Technical approach | `design.md` | Owners/seams, checked `openspec/rejected/` entries, decisions, losing alternatives, risks, migration. |
| Implementation & proof | `tasks.md` | Dependency-ordered tasks; Delivery Record synced via `pnpm closeout -- --sync-record` with honest unrun checks. |

Before review, verify semantically: proposal matches approved scope and names
the real owner; scenarios distinguish pass from failure; design does not
smuggle product choices; claims match their evidence owner and limits.

**Frontier + Pre-agreed Seam (before editing code):** inspect the real source
files, import graph, and existing gates first; agree on the deep module seam
and architectural invariants before writing edits, rather than piling adapters
or guessing exports from memory.

## Step 4 — create the change

```sh
pnpm openspec:new <change-name> --issue <card-id> [--domain <d>]... \
  [--carried <card-id>]... [--count N] [--this-change n/N] \
  [--no-spec | --conforms-to <cap>::<req>]...
```

The wrapper runs `openspec new change --schema bizsim`, renders templates,
resolves `source_issue`/`carried_issues`, and links cards without changing card
status (`待落地` / `修就绪` stay until landing). Never create change directories
by hand; never fold two independent changes into one commit.

## Step 5 — hand off, review, close

Recommended flow: **Checkpoint Commit → Review (`pnpm closeout -- --review-packet <change>`) → single scoped `pnpm closeout -- --apply` → atomic Archive**.

- Red test first; narrow diff; docs updated to now; bugs move `修就绪 → 已落修`
  before review.
- Review level: `protected → user`, `contract with a delta → agent|user`,
  `skip_specs/0-change → skipped` (`seam: tooling|docs` allowed without guarded
  paths; `gate|protocol|state`, `CHARTER.md`, `checks/gates/` require
  independent review).
- Archive atomically with `pnpm closeout -- --apply` (or `pnpm openspec:archive`),
  scanning [`../triggers.md`](../triggers.md), reconciling
  [`../rejected/README.md`](../rejected/README.md), updating
  `docs/reference/spec-trace.md` for changed requirements, and updating
  `openspec/changes/archive/STATUS.md` when superseding/load-bearing.
- The same closeout archives its issue/bug and carried cards. Then archive
  every research thread whose last consumer is gone with the research README's
  `git mv` step. "收口 / 告一段落" requests this backlog sweep; do not wait
  for a separate user prompt to archive.
- Carried `已落修` bug cards close strictly with per-card `prove-red` RED/GREEN
  evidence (`R-050`).

## Stop conditions

Stop when: no observable behavior exists; capability owner is ambiguous;
`protected` approval is missing; acceptance is unobservable; the change creates
a second state/authority; or it requires editing `vendor/dsh`.

## Anti-patterns

- card text pasted as a second spec; `--skip-specs` for a behavior change;
- design without alternatives; tasks without a Delivery Record;
- rewriting archived cards; parallel `plans/`/`notes/` directories;
- `去途`/`去向` beside `## Change map`; treating `review` as a state.

## See also

- [_backlog/AGENTS.md](../../_backlog/AGENTS.md) · [openspec/AGENTS.md](../AGENTS.md) · [_backlog README](../../_backlog/README.md) · [openspec config](../config.yaml)
