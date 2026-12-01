# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-331 | `gui.sh` is run from a shell that is itself sandboxed (agent bash, any confined terminal) | the launcher records and prints `permission: danger-full-access` while the host can only write under the caller's workspace; the spec'd default workspace fails every write and the case cannot bind | `tests/checks/dev/gui-permission-mode.test.mjs :: a confined caller is named instead of being reported as the requested mode` |

## Context

Two owners are involved. DSH decides the host's *own* file policy from
`DSH_PERMISSION_MODE` (a Cordis base patch); the wrapper, `tools/dev/gui.sh`,
spawns the host as a detached child and records what it asked for in
`runtime/gui.state` and `--json`. A macOS sandbox profile is inherited across
fork/exec, so the profile of the shell that ran the wrapper still bounds the host;
`detached: true` (setsid) does not reset it. `danger-full-access` removes DSH's
confinement only, and the doc already says so in the abstract ("the outer macOS
sandbox still applies") — but the wrapper reported the request, and the request is
what every reader (agent, operator, probe) takes as the host's reach.

Observed on this machine (2026-12-01): a host started from an agent session whose
workspace was the repo could write `runtime/` and `/tmp` and nothing else —
`~/Documents`, `/Users/Shared`, `~/ai_tool_bsimulation` all refused with EPERM.

Touched plane: deterministic software plane (a shell launcher and its stdout).

## Goals / Non-Goals

- Goal: the launcher never presents a reach it cannot deliver; the effective value
  is nameable from `check`, `--json`, `runtime/gui.state`, and `status`.
- Goal: an unconfined caller is unaffected — same output, same start.
- Non-goal: changing DSH's mode semantics or refusing to start a confined host.
- Non-goal: proving the reach of a host that was started before this change.
- Non-goal: the workspace value (BUG-332) and vendor behavior (host gap).

## Decisions

- **Probe the caller, not the host.** The host is a child of the wrapper with no
  extra profile applied at spawn, so "what can this shell write outside its own
  workspace" is the reach the host will inherit. Probing the live host would need
  a new route and would answer a different question (what it can write *now*).
- **One probe, one target.** A single write attempt in `${BSIM_GUI_PROBE_DIR:-$HOME}`
  is enough to separate "unconfined caller" from "caller sandbox"; the variable is
  the seam the regression drives, and it also lets an operator point the probe at a
  path they care about.
- **Record, do not refuse.** A confined caller still gets a working dev host for
  workspaces it can write; the defect is the false claim, not the launch. Refusing
  would break the documented dev loop on a machine whose terminal is confined.
- **Status reads the record, not the probe.** A recorded host keeps the reach it
  was started with; `status` and the reuse path adopt `GUI_PERMISSION_EFFECTIVE`
  from `runtime/gui.state` and do not project the current shell's probe onto it.

- **Two documented seams, not hidden switches.** `BSIM_GUI_PROBE_DIR` names the
  directory the probe writes into, and `BSIM_GUI_STATE` names the state file a reader
  reads; both are in the usage header so an operator can point them somewhere real.
- **The vendor gate moves out of the way of `check`.** A missing `vendor/dsh` used to
  `die` before any readiness line, which made `check` useless in a fresh worktree (and
  made a proof worktree fail for the wrong reason). `check` now reports `vendor:` and
  blocks only the launch; `start` refuses early with the same message.

## Alternatives

- **Refuse when the probe fails** — turns every agent-started GUI into an error and
  strands the documented dev loop; the false claim is the bug, not the launch.
- **Rewrite the `permission` field to a compound string** — breaks every reader
  (tests, `--json` consumers, `gui.state` parsers) to carry one caveat; a separate
  field says the same thing additively.
- **Probe from inside the host** — needs a host route and measures the host's own
  policy, not the inherited profile.

## Risks / Trade-offs

- The probe writes one temp file outside the workspace; it is removed immediately
  and named `.bsim-gui-probe.<pid>` so a failed cleanup is recognizable.
- `${HOME}` being unwritable for reasons other than a sandbox (a read-only home)
  reports the same caveat; that is the honest answer for the host's reach too.
- Hosts recorded before this change have no `GUI_PERMISSION_EFFECTIVE`; `status`
  then says nothing new rather than guessing.

## Migration Plan

none: registries and states are runtime data; the next start records the new field.

## Open Questions

none
