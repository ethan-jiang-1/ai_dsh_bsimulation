# Evaluation contract

Five independent faces. **A green face never compensates for a red one.**

| Face | Proves | Minimum check |
|---|---|---|
| L0 structure | repo/pack/preset/docs structure | `pnpm verify` + `pnpm test` |
| L1 mount | presets are accepted by a real Web session; full persona/skills/tools need a model turn | `probes/session/preset-mount-probe.mjs` (session/create with `agentPreset`); full `preset-smoke` is P1 |
| L2 install | tarball installs into a clean profile | `release-smoke` (P6) |
| L3 domain | Basis/scenario/panel/PEV/calc contracts hold | keyless contract tests + fixture BP |
| L4 delivery | a real BP produces a reviewable brief | real-model run + human review (later) |

## Four inequalities

**mounts ≠ behaves ≠ installs ≠ approved.** Each is observed separately.

## Evidence classes

Every acceptance item declares one:

- `deterministic test` — keyless, repeatable;
- `accepted-contract consistency` — spec/contract matches implementation;
- `controlled observation` — manual run or probe; **not** a success claim;
- `human review` — a named human accepts a judgment.

## What L0 does not prove

L0 green does not prove the agent reasons well, the panel is independent, or the
numbers are right. Those need L3/L4 and human review.

## Commands

```sh
pnpm verify
pnpm test
```
