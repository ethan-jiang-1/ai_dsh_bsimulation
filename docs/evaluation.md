# Evaluation contract

Five independent faces. **A green face never compensates for a red one.**

| Face | Proves | Owner | Minimum check |
|---|---|---|---|
| L0 structure | repo/pack/preset/docs structure | repo gates | `pnpm verify` + `pnpm test` + `pnpm openspec:check` |
| L1 mount + page | the Web accepts the preset and a real turn completes on the real page | probes | `node probes/e2e/session.mjs` (needs a built dist + a model; writes `runtime/e2e/turn.png`); static render: `probes/cdp/page-probe.mjs`; headless turn without a page: `probes/session/follow-probe.mjs` |
| L2 install | the tarball installs into a clean profile | release | `dsh plugin --profile <p> add file:<tarball>` + a headless turn; observed 2026-10-22 in `bizsim-l2c`; a full release smoke does not exist yet |
| L3 domain | Basis/scenario/panel/PEV contracts hold | tests | keyless contract tests + the fixture BP |
| L4 delivery | a real BP produces a reviewable brief | run | **historical**: `runs/sample-1` reached `closed` on 2026-10-21, before the current structure gate; it now fails `structure` (null `basis_digest`) and is not re-runnable evidence. No fresh end-to-end BP run under the current gates exists yet |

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
pnpm openspec:check
node probes/e2e/session.mjs            # real page + real turn; not a keyless gate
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
A page screenshot is evidence of rendering and input; it is not a model-quality
claim.

## See also

- The change-and-verify loop: [60-dev-loop](guides/60-dev-loop.md)
- Observation tools: [probes](../probes/README.md)
- Trace and feedback: [70-feedback-and-traces](design/70-feedback-and-traces.md)
