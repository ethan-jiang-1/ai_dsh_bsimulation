# Architecture Overview: DSH-first

> Read when: you need the layering, the vendor strategy, or the non-goals.

**DSH is the skeleton.** This distribution is one pack + its named `bizsim`
profile + the user's project workspace + a thin data CLI. It is not a second
runtime.

## Layers

```text
DSH host: session / tools / subagent / ask-user / present / client slots
        ▲
        │ bundle rows + preset rows + client inject
┌───────┴─────────────────────────────────────────────┐
│ pack: packages/bizsim-pack/  (read-only)            │
│  cordis.patch.yml   host-shared rows                │
│  presets/<role>/    persona + skills + tool face    │
│  scaffold/          run scaffold assets             │
│  src/               host half + client + pure libs  │
│  scripts/bsim/      product CLI                     │
└───────┬─────────────────────────────────────────────┘
        │ installed into
┌───────┴─────────────────────────────────────────────┐
│ profile: dsh --profile bizsim                       │
│  bundle roster + user-owned launch composition      │
│  setup record: $DSH_HOME/bizsim/setup.json          │
└───────┬─────────────────────────────────────────────┘
        │ session created on the project workspace
┌───────┴─────────────────────────────────────────────┐
│ workspace: <project>/  (user-owned)                 │
│  runs/                 run set + derived INDEX.md   │
│   case-<slug>/         one run bundle; the bound    │
│                        session's working directory  │
│    state.json          only mutable state (bsim)    │
└─────────────────────────────────────────────────────┘
```

The pack is the read-only product. The profile is a user-owned launch
composition, not a data boundary: `bsim setup` creates or repairs it and records
where the deployment is. The workspace is the user's project. The product
creates only `runs/` in that project, and a run bundle under `runs/` is where
product state and artifacts live.

## Workspace, run set, and session

The **workspace** is the user's project directory. The **run set** is
`<workspace>/runs/`: a collection and a derived index, never a state holder.
One business question is one **case**, carried by one **run bundle** directory,
`runs/case-<slug>/`; that directory is the unit of isolation, identity,
portability, and delivery. It holds the product state of that question — input,
Basis, scenarios, work, panel, assessment, candidates, PEV, deliverables,
decisions, human feedback, logs, journal, and archived iterations under
`history/iter-N/`. The product creates only `runs/` in the project; `_*` names
and dot directories are run-set meta.

A new Lead session is created on the **project workspace** (`header.cwd`), then
bound to the run as its **effective working directory** through
`POST /bizsim/session/enter`. The run is never registered as a DSH workspace.
That split is what lets the product act on the project while the run keeps its
own instructions and artifacts. A session whose `header.cwd` is the run is a
legacy session and is rejected; there is no compatibility branch.

`state.json` remains the only mutable state and `bsim` the only writer. There is
no shared mutable state between runs: a new question starts a new run, and a
rerun stays in its run ([R-009](../../openspec/rejected/platform.md#r-009), [R-020](../../openspec/rejected/run.md#r-020)).

The run is portable, but not self-executing: a v10+ run records the agent pack
identity, and `bin/bsim` resolves an installed pack rather than an absolute
path. The DSH session log stays execution state, linked by
`state.json#session_id`, never copied in; execution evidence is local to the DSH
home ([R-021](../../openspec/rejected/run.md#r-021)). Old case roots are not a discovery source: `bsim adopt` copies a
legacy run into `<workspace>/runs/` once, and legacy run directory names are not
renamed.

The pack's run scaffold assets live under `packages/bizsim-pack/scaffold/`;
`bsim init` copies them into a new run.

## Product boundaries

| Boundary | Owner | Not |
|---|---|---|
| Host mechanics | `vendor/dsh/` | our code |
| Role composition | presets | a scheduler |
| Procedures | skills | resident prose |
| Collaboration | fixed subagent roles + native control | custom message bus |
| Human decisions | `ask_user_question` + decisions file | agent inference |
| Delivery | `present` + `FINAL.md` | a second report |
| Launch composition | profile (`dsh --profile bizsim`) | a data store |
| Run data | `<workspace>/runs/` | a product-owned project tree |
| Run state | `state.json` + `bsim` | session chat history |
| Execution events | DSH session log | business state |

## Vendor strategy

`vendor/dsh` is a **pinned, strictly read-only submodule**. Its gitlink is the only superproject entry; pin lives in
`vendor/MANIFEST.json`. Root `pnpm install` + `tools/dev/vendor-build.sh` build the
local runtime. Any `vendor/dsh` adjustment requires an explicit, deterministic human
instruction and may occur **only** via clean upstream sync (moving the gitlink and
`vendor/MANIFEST.json` together; never local edits, patches, or forks). There is no sync tool yet.

## Repo shape

Single publish unit `packages/bizsim-pack`. Do not pre-split into
flows/tools/pack; split only when a second consumer appears.

## Non-goals

No new executable entry, no custom agent runtime, no database, no web server of
our own, no second state authority.

## See also

- The code map: [src/README](../../packages/bizsim-pack/src/README.md) · [scripts/bsim/README](../../packages/bizsim-pack/scripts/bsim/README.md) · [src/client/README](../../packages/bizsim-pack/src/client/README.md)
- Phases and the state writer: [run-state](run-state.md)
- The data card: [data-and-storage](data-and-storage.md)
- Roles and the roster rule: [roles-and-pev](roles-and-pev.md)
- The host contracts: [platform/host-boundary spec](../../openspec/specs/platform/host-boundary/spec.md) · [platform/host-runtime spec](../../openspec/specs/platform/host-runtime/spec.md)
