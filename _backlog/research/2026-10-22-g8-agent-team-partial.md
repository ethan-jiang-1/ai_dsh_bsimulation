# G8 Agent Team partial evidence — sample-2

- date: 2026-10-22 (Asia/Shanghai)
- kind: controlled observation, **partial**
- run: `runs/sample-2` (gitignored), phase `basis`
- session: `session-<redacted>`

## What was proven

- H0 + Basis completed; `bsim check --gate basis` PASS; H0 operator-supplied.
- Three analysts were created with `spawn_teammate` (fresh context):
  `analyst-market`, `analyst-finance`, `analyst-ops`.
- Shared team tasks `task-1..task-3` were created, reassigned to the analyst
  targets, claimed and completed. The Lead used `wait_agent` and read each file.
- Substantive, disjoint work files:
  - `work/market.md` — 407 lines
  - `work/finance.md` — 281 lines
  - `work/ops.md` — 238 lines (Lead found a 12−9 month arithmetic defect and
    sent an exact correction before accepting it)
- The DSH session log contains `team/member`, `team/task`, `spawn_teammate`,
  `wait_agent`, and `send_message` events. The raw trace is the session log.
- The `simulate` skill was corrected to the actual tool schema: create with
  `write_scopes`/`description`, then assign with `team_task_update action=
  reassign` (there is no `owner` on create).

## Where it stopped

The critic path failed on provider/runtime behavior, not on a file write:

- `critic-redteam` was spawned with `spawn_teammate` and `task-4` was assigned.
  It stayed in `active` while the provider retried `EMPTY_RESPONSE` /
  `RATE_LIMIT` and never wrote the file.
- The Lead interrupted it (`interrupt_agent` returned `previousStatus:
  inactive`) and tried one-shot `subagent` critic fallbacks.
- One fallback (`ca6b7daa…`) wrote a 73-line red-team **conclusion** at
  05:57, but the turn was terminated before the required failure-mode table,
  attacked-assumptions, kill-criteria, and limits sections. It is substantive
  prose but **not a complete red-team artifact**.
- A second fallback (`b2d574aa…`) was still in provider retries.
- No scenarios, PEV-A, panel, or assessment were written after this point.

## What this does not prove

- Agent Team critic/panel/PEV-A completion; only analyst collaboration and task
  board behavior.
- A complete assessment or H1 review.
- Any human decision; H0 is operator-supplied.

## Next attempt

1. Wait for provider recovery, or use a smaller critic brief (read the existing
   `work/finance.md` conclusion + `work/market.md` demand numbers rather than
   all 900 lines) and cap output to the required headings.
2. Resume the Lead with: verify `work/red-team.md`, complete only the missing
   red-team sections (or rerun a fresh concise critic), then write scenarios,
   PEV-A, panel, assessment.
3. Do not copy the session log into the run; keep `TRACE.md` derived.
