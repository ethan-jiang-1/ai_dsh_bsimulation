# G8 Agent Team partial evidence — sample-2

- date: 2026-10-22 (Asia/Shanghai)
- kind: controlled observation, **partial**
- run: `runs/sample-2` (gitignored), phase `simulated`, revision 5
- session: `session-<redacted>`
- human review packet: `runs/sample-2/H1-REVIEW.md`

## What was proven

- H0 + Basis completed; `bsim check --gate basis` PASS; H0 operator-supplied.
- Agent Team: `analyst-market`, `analyst-finance`, `analyst-ops` were spawned with
  `spawn_teammate`; `task-1..task-3` were created, reassigned, claimed and
  completed. The Lead used `wait_agent`, read/verified each file, and caught an
  ops arithmetic defect (`12−9` month count) before accepting it.
- Four substantive work files:
  - `work/market.md` — 407 lines
  - `work/finance.md` — 281 lines
  - `work/ops.md` — 238 lines
  - `work/red-team.md` — 85 lines, six sections, 8 failure modes
- `scenarios/SCENARIOS.md`: 84 lines, 18 drivers D1..D18, base/upside/downside,
  trigger precedence, B-* traceability.
- The DSH session log is the raw trace; it contains `team/member`, `team/task`,
  `spawn_teammate`, `wait_agent`, and the PEV subagent sessions. No session log
  was copied into the run.
- The `simulate` skill was corrected to the real tool schema
  (`write_scopes`; owner via `team_task_update action=reassign`), committed in
  `f570890`.

## Critic deviation

The `critic-redteam` teammate was spawned and `task-4` was assigned, but it
stayed in provider `EMPTY_RESPONSE` / `RATE_LIMIT` retries and never wrote the
file. The Lead interrupted it and used one-shot `subagent` critic fallbacks. One
fallback wrote the complete 85-line red-team file. This is a **provider/runtime
deviation**, not a clean `spawn_teammate` critic success; the H1 review records
it.

## Provider route

The dev `deepseek-official` route was rate-limited for an extended period. A
dev-only OpenRouter route was added (`dev/overlays/dev-openrouter.yml`) and the
session was switched to `openrouter/deepseek/deepseek-v4.1-flash`; the final
scenarios/PEV turns ran there. This is a runtime workaround, not a pack change.

## PEV-A outcome

Three officially failed Validator rounds:

| iter | official verdict | key findings |
|---|---|---|
| iter-1 | fail | F-001 D17 citation, F-005 trigger precedence, 4 minor |
| iter-2 | fail | F-101 CRITICAL (cash cells), F-102 MAJOR (trigger separation), F-103 |
| iter-3 | fail | F-301 CRITICAL (downside cash), F-302, F-303 |

The Lead accepted iter-1, disputed iter-2's F-101 and iter-3's F-301/F-302 with
a direct month-by-month simulation. The arithmetic dispute is explained in
`H1-REVIEW.md` (the validator's K(0.94) closed form appears wrong; direct
simulation gives the published 86,055). **The official verdicts remain fail.**
The Lead did not overwrite any VALIDATE.md.

## Gate bug discovered

`bsim check --gate pev` passes with `validation_verdict: fail`; it checks the
field's presence, not its value. The run advanced to `simulated` before a human
accepted the disputed findings. Bug card:
`_backlog/_archive/bugs/2026-10-22-pev-gate-accepts-fail.md`; proposed one change
`pev-gate-requires-pass`.

## What is not done

- No assessment, no panel, no PEV-C, no candidates, no FINAL.
- No H1/H2 decision; `active_decision` is still DEC-001 (H0).
- Phase is `simulated`, but the H1 review explicitly says no human sign-off and
  asks whether to reverse, re-run, or continue.
- G8 goal remains active; this is not a completed slice.
