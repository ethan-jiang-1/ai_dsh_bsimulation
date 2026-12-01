# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-332 | `gui.sh --workspace <dir>` on a dev home that already has a registry and sessions | launcher reports the path, host never registers it, cases there stay invisible while a same-basename workspace is shown | `tests/lib/host/host-default-workspace.spec.mjs :: bootstrap registers an explicit BSIM_WORKSPACE on a populated home without re-defaulting` |

## Context

`bootstrapDefaultWorkspace` is the host's one owner of "which workspace does a fresh
host land in". Its chain is `BSIM_WORKSPACE` → `setup.json` → default, but the history
guard ran first: a home with any workspace or session returned `not-empty` before the
chain was read.

`tools/dev/gui.sh` sets `BSIM_WORKSPACE` on every start and records it in `--json` and
`runtime/gui.state`. The Cases view renders only workspaces the host registered
(`cockpit/cases.mjs` `joinCases` filters by the posted registry set), so the two facts
diverged silently: the file existed, the case existed, the page never showed it. Touched
plane: deterministic software plane (host bootstrap).

## Goals / Non-Goals

- Goal: a workspace the launcher reports is a workspace the host serves.
- Goal: the user's own default workspace and setup.json precedence are unchanged.
- Non-goal: making the launcher probe the live host, and non-goal the permission-mode
  claim in BUG-331 — that value is delivered by the environment, not by the registry.
- Non-goal: changing the Cases view to scan unregistered directories.

## Decisions

- **Register, never re-default.** An explicit launch workspace is added to the registry;
  it does not become the default workspace and does not displace `initializeDefault`.
  That keeps the user's own landing behavior intact while making the reported path real.
- **Separate the explicit env from setup.json.** Only `BSIM_WORKSPACE` is an operator
  instruction on every start; `setup.json` describes where a fresh home should land, so
  it keeps the `not-empty` short-circuit.
- **Idempotent by lookup.** A second start resolves the path first and reports
  `already-registered`, so restarts cannot accumulate duplicates.
- **Regression at the bootstrap seam** with a fake registry: the lowest deterministic
  layer that observes "is the reported workspace registered".

## Alternatives

- **Stop reporting the workspace in `gui.state`** — hides the value instead of delivering
  it; the launcher needs a workspace to bind cases to.
- **Make the Cases view show unregistered directories** — turns a projection into a
  scanner and breaks the single-owner registry.
- **Have `gui.sh` call `POST /bizsim/workspace/default` after start** — a wrapper-side
  repair for a host-side contract, and it would race the host's own bootstrap.

## Risks / Trade-offs

- A home with many starts accumulates one extra workspace per distinct path; the
  registry is user-controlled and already lists workspaces, so this is the intended shape.
- Registering inside `bootstrapDefaultWorkspace` means the same code is reachable from
  `installDefaultWorkspaceBootstrap`, which is where the launcher's start already lands.

## Migration Plan

none: registries are data; existing homes gain the launch workspace on their next start.

## Open Questions

none
