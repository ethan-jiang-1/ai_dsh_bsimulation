# CONTEXT-MAP — three bounded contexts

This repo contains three vocabularies that must not bleed into each other.

| Context | Owner | What it owns |
|---|---|---|
| **DSH Host** | `vendor/dsh/` (read-only) | bundle, profile, preset registry, session, services, tools, client slots, event names |
| **Plugin Product** | `packages/bizsim-pack/` + `docs/CONTEXT.md` | run bundle, Simulation Basis, D-ID, scenario, panel, PEV, decision brief |
| **OpenSpec Governance** | `openspec/` + `_backlog/methods/` | capability, change, delta spec, proposal, design, tasks, issue, trigger |

## Shared words (two owners)

| Word | DSH Host meaning | BizSim meaning |
|---|---|---|
| `bundle` | the installable unit declared by `dsh.bundle.patch` | **run bundle**: one simulation instance under `runs/<slug>/` |
| `preset` | a named composition of persona/skills/tools | a role blueprint (`lead`, `analyst`, …) |
| `state` | session log / runtime state | `state.json` in a run bundle, written only by `bsim` |
| `gate` | a host check or dev gate | `bsim check` product gate, or `pnpm verify` dev gate |
| `panel` | a client UI pane | **Expert Panel**: independent expert verdicts |
| `service` | a Cordis service registration | never used for BizSim domain objects |

## Common misreadings

- "Test green" ≠ quality; L0 green does not prove the simulation is good.
- "Mounts" ≠ "behaves" ≠ "installs" ≠ "approved".
- `vendor/dsh` is a pinned submodule (a gitlink), not a normal source directory.
- `runs/<slug>/` is product data, not repo documentation.
- `_backlog` is not a queue and not an authority.
- `openspec/specs/` is current behavior; `openspec/changes/` is pending behavior;
  archived changes are history.
