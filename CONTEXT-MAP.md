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
| `bundle` | the installable unit declared by `dsh.bundle.patch` | **run bundle**: one simulation instance under `<workspace>/runs/case-<slug>/` |
| `workspace` | a registered DSH workspace; the session's `header.cwd` | the user's project directory; the product creates only `runs/` in it |
| `preset` | a named composition of persona/skills/tools | a role blueprint (`lead`, `analyst`, …) |
| `state` | session log / runtime state | `state.json` in a run bundle, written only by `bsim` |
| `gate` | a host check or dev gate | `bsim check` product gate, or `pnpm verify` dev gate |
| `panel` | a client UI pane | **Expert Panel**: independent expert verdicts |
| `service` | a Cordis service registration | never used for BizSim domain objects |

## Governance invariants

- One issue maps to the **fewest** OpenSpec changes (pending/0/1/N or
  `carried_by`); capability, landing, and review boundaries decide, not files or
  tasks. The procedure and the `## Change map` / `## Decomposition` fields live in
  [`_backlog/methods/issues-to-openspec.md`](_backlog/methods/issues-to-openspec.md).

## Common misreadings

- "Test green" ≠ quality; L0 green does not prove the simulation is good.
- "Mounts" ≠ "behaves" ≠ "installs" ≠ "approved".
- `vendor/dsh` is a pinned submodule (a gitlink), not a normal source directory.
- `<workspace>/runs/` is product data, not repo documentation; this repo's own
  `runs/` is its dev run set.
- A run is not a workspace: the Lead session is created on the project
  workspace and the run is its bound effective working directory.
- `_backlog` is not a queue and not an authority.
- `runtime/harness-home` is the dev data plane; `~/.dsh` is the daily global home.
  They are not interchangeable, and dev work never writes the global home or
  the `3080` GUI.
- One issue does **not** imply one change; it implies the fewest changes that
  preserve the contract.
- `openspec/specs/` is current behavior; `openspec/changes/` is pending behavior;
  archived changes are history.
