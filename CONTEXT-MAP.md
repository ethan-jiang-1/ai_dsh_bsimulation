# CONTEXT-MAP — three bounded contexts

This repo contains three vocabularies that must not bleed into each other.

| Context | Owner | What it owns |
|---|---|---|
| **DSH Host** | `vendor/dsh/` (read-only) | bundle, profile, preset registry, session, services, tools, client slots, event names |
| **BizSim domain pack** | `packages/bizsim-pack/` + `docs/glossary.md` | run bundle, Simulation Basis, D-ID, scenario, panel, PEV, decision brief |
| **OpenSpec Governance** | `openspec/` + `openspec/methods/` + `_backlog/AGENTS.md` | capability, change, delta spec, proposal, design, tasks, rejected route (`R-NNN`), trigger (`T-NNN`), issue, card state, review record |
|---|---|---|

The delivery unit is a **distribution** (发行版): the pack plus the profile that
starts it, the runtime it needs, the app surface it exposes, its Harness home
policy, and its lifecycle ([distribution/contract](docs/distribution/contract.md)).
It is not a plugin and not a profile; both are parts of it. The word `product`
is a DSH adjective for the running host (`product data`, `product gate`), never
a noun for one object in this repo.

## Shared words (two owners)

| Word | DSH Host meaning | BizSim meaning |
|---|---|---|
| `bundle` | the installable unit declared by `dsh.bundle.patch` | **run bundle**: one simulation instance under `<workspace>/runs/case-<slug>/` |
| `workspace` | a registered DSH workspace; the session's `header.cwd` | the user's project directory; the product creates only `runs/` in it. **BizSim rule, not a host rule:** a run set (`<project>/runs`) is not a workspace. DSH accepts any directory, so the CLI and the cockpit refuse it by name (`workspaceOfInput`, `run-set-as-workspace`) |
| `preset` | a named composition of persona/skills/tools | a role blueprint (`lead`, `analyst`, …) |
| `state` | session log / runtime state | `state.json` in a run bundle, written only by `bsim` |
| `gate` | a host check or dev gate | `bsim check` product gate, or `pnpm verify` dev gate |
| `panel` | a client UI pane | **Expert Panel**: independent expert verdicts |
| `service` | a Cordis service registration | never used for BizSim domain objects |

## Governance invariants

- One issue maps to the **fewest** OpenSpec changes (pending/0/1/N or
  `carried_by`); capability, landing, and review boundaries decide, not files or
  tasks. The procedure and the `## Change map` / `## Decomposition` fields live in
  [`openspec/methods/issues-to-openspec.md`](openspec/methods/issues-to-openspec.md).
- A card's `待落地`/`修就绪` is not authorization; the change and its
  `class`/Approval authorize. The card and its carrier archive in one closeout;
  review is a recorded guard, not a state. See
  [`_backlog/AGENTS.md`](_backlog/AGENTS.md) and [`openspec/AGENTS.md`](openspec/AGENTS.md).

## Common misreadings

- "Test green" ≠ quality; L0 green does not prove the simulation is good.
- "Mounts" ≠ "behaves" ≠ "installs" ≠ "approved".
- A plugin is not a distribution, and a profile is not a release artifact.
- `vendor/dsh` is a pinned, strictly read-only submodule (a gitlink), not a normal source directory; any adjustment requires an explicit, deterministic human instruction and may proceed **only** via clean upstream sync.
- `<workspace>/runs/` is product data, not repo documentation; the dev run set
  lives under the gitignored `runtime/default-bsim-workspace/`, so the repo root
  is not a workspace.
- A run is not a workspace: the Lead session is created on the project
  workspace and the run is its bound effective working directory.
- `_backlog` is not a queue and not an authority; the archive is history, not a
  design source. A live page that needs a reason cites `openspec/specs/`,
  `openspec/rejected/` (`R-NNN`), or `CHARTER.md`, not a card.
- A card's status is not implementation authorization; `待落地`/`修就绪` only
  selects a carrier. The change's `class`/Approval is the authorization.
- `runtime/harness-home` is the dev runtime home; `~/.dsh` is the daily global home.
  They are not interchangeable, and dev work never writes the global home or
  the `3080` GUI.
- One issue does **not** imply one change; it implies the fewest changes that
  preserve the contract.
- `openspec/specs/` is current behavior; `openspec/rejected/` holds evaluated
  rejected routes and forbidden seams (`R-NNN`); `openspec/triggers.md` holds
  deferred scope (`T-NNN`); `openspec/changes/` is pending behavior; archived
  changes are history.

## See also

- Terms and the retirement register: [docs/glossary.md](docs/glossary.md)
- The delivery contract: [distribution/contract](docs/distribution/contract.md)
- Where each fact lives: [docs/README.md](docs/README.md)
- Extending BizSim (customization architecture & SOPs): [docs/engineering/customization-architecture.md](docs/engineering/customization-architecture.md)
- Live source-generated extension inventory: [docs/reference/extension-catalog.generated.md](docs/reference/extension-catalog.generated.md)
