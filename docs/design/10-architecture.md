# 10 — Architecture: DSH-first

> Read when: you need the layering, the vendor strategy, or the non-goals.

**DSH is the skeleton.** The product is a bundle + presets + skills + a run
workspace + a thin CLI. It is not a second runtime.

## Layers

```text
DSH host: session / tools / agent-team / ask-user / present / client slots
        ▲
        │ bundle rows + preset rows + client inject
┌───────┴────────────────────────────────────────────┐
│ packages/bizsim-pack/                              │
│  cordis.patch.yml   host-shared rows               │
│  presets/<role>/    persona + skills + tool face   │
│  workspace/         run manual + reference + templates │
│  src/lib/           pure state / check logic       │
│  scripts/bsim/      product CLI                    │
└───────┬────────────────────────────────────────────┘
        │ session cwd
┌───────┴────────────────────────────────────────────┐
│ runs/<slug>/        one run bundle                 │
│  state.json         only mutable state (bsim)      │
│  basis/ scenarios/ work/ panel/ assessment/ pev/   │
│  candidates/ deliverables/ decisions/              │
└────────────────────────────────────────────────────┘
```

## Workspace and case

`runs/` is the **workspace**: a container and a derived index, never a state
holder. One business question is one **case** directory, `runs/<slug>/`; the
directory is the unit of isolation, identity, portability, and delivery. It
holds the product state of that question — input, Basis, scenarios, work,
panel, assessment, candidates, PEV, deliverables, decisions, human feedback,
logs, journal, and archived iterations under `history/iter-N/`. There is no
shared mutable state between cases and no project tree: a new question starts a
new case, and a rerun stays in its case (D20, D32). `state.json` remains the
only mutable state and `bsim` the only writer.

The case is portable, but not self-executing: a v10 case records the agent pack
identity, `bin/bsim` resolves an installed pack rather than an absolute path,
and `BSIM_CASES` names the case root. The DSH session log stays execution state,
linked by `state.json#session_id`, never copied in; execution evidence is local
to the DSH home (D59).

New cases use a `case-<slug>/` directory — lowercase ASCII kebab-case, with the
prefix part of the case id, e.g. `runs/case-dach-entry/`. `_*` names stay
reserved for workspace meta (`_attic`, `_staging`); legacy run directories keep
their names and are not renamed.

## Product boundaries

| Boundary | Owner | Not |
|---|---|---|
| Host mechanics | `vendor/dsh/` | our code |
| Role composition | presets | a scheduler |
| Procedures | skills | resident prose |
| Collaboration | Agent Teams / subagent | custom message bus |
| Human decisions | `ask_user_question` + decisions file | agent inference |
| Delivery | `present` + `FINAL.md` | a second report |
| Run state | `state.json` + `bsim` | session chat history |
| Execution events | DSH session log | business state |

## Vendor strategy

`vendor/dsh` is a **pinned submodule**. Its gitlink is the only superproject entry; pin lives in
`vendor/MANIFEST.json`. Root `pnpm install` + `dev/vendor-build.sh` build the
local runtime. A vendor upgrade moves the gitlink and updates
`vendor/MANIFEST.json` together; there is no sync tool yet.

## Repo shape

Single publish unit `packages/bizsim-pack`. Do not pre-split into
flows/tools/pack; split only when a second consumer appears.

## Non-goals

No new executable entry, no custom agent runtime, no database, no web server of
our own, no second state authority.

## See also

- The code map: [src/README](../../packages/bizsim-pack/src/README.md)
- Phases and the state writer: [50-run-state](50-run-state.md)
- Roles and the roster rule: [20-roles](20-roles.md)
- The host contract: [host-boundary spec](../../openspec/specs/host-boundary/spec.md)
