# Evaluation contract

Five independent faces. **A green face never compensates for a red one.**

| Face | Proves | Minimum check |
|---|---|---|
| L0 structure | repo/pack/preset/docs structure | `pnpm verify` + `pnpm test` |
| L1 mount | Web accepts the preset and a real turn runs | `probes/session/follow-probe.mjs` (headless `session/follow` + prompt + turn/end); `probes/cdp/page-probe.mjs` renders the real page and asserts the preset chip (`snapshots/visual/`); a Web UI turn also observed; full `preset-smoke` is P1 |
| L2 install | tarball installs into a clean profile | current tarball + `dsh plugin add file:` observed in `bizsim-l2c` with a headless turn (2026-10-22); full `release-smoke` is P6 |
| L3 domain | Basis/scenario/panel/PEV/calc contracts hold | keyless contract tests + fixture BP; a fixture BP slice reached `reviewed` (controlled observation, see `_backlog/research/2026-10-21-sample-1-evidence.md`) |
| L4 delivery | a real BP produces a reviewable brief | fixture run `sample-1` reached `closed` with FINAL + panel + PEV-C + `present` + `bsim publish` (controlled observation; not a real human review; see `_backlog/research/2026-10-22-g7-decision-closeout-evidence.md`) |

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

## Feedback and trace loop

1. Observe a test, gate, probe, UI turn, or human review.
2. Record it in `_backlog/issues/` or `_backlog/bugs/`; product feedback also in
   `human/FEEDBACK.md` (`bsim feedback`).
3. Reproduce with a failing test or deterministic check before the fix.
4. Fix the owner artifact; run `pnpm verify`, `pnpm test`, and the narrowest
   behavior check.
5. Link the execution trace with `bsim session`; regenerate `TRACE.md` with
   `bsim trace --write` if needed.

The DSH session log is the raw trace. `TRACE.md` is derived and never authority.
