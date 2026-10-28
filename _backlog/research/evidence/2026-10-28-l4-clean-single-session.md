---
topic: L4 clean single-session run on the synthetic Nordic Desk BP
intent: Record one Lead session that drove a decision_review from H0 to closed with simulated-operator HITL, so the L4 observation is explicit about what is real and what is simulated.
---

# L4 clean single-session observation — 2026-10-28

- kind: **evidence**, non-authoritative
- case: `runs/l4-lead-20261028` (local, gitignored)
- BP: synthetic `tests/fixtures/bp/sample.md` (Nordic Desk), not a customer BP
- run type: `decision_review`
- status: closed / `accepted_working_view`, revision 11
- session: `session-a7dc8521-3c6f-421a-a5a6-5a9545289a02`
  - one case-cwd Lead session (`agentPreset: "lead"`), cwd `runs/l4-lead-20261028`
  - one completed turn (`turn/end`, reason completed); teammates ran inside the
    same Lead session tree
- decisions: DEC-001..004, all `owner=operator`, all labelled
  **SIMULATED OPERATOR DECISION / no live human**
  - H0 frame_run (confirm), H1 basis_authorize (approve), H1 review_route
    (finalize), H2 candidate_disposition (adopt)
- FINAL: `deliverables/FINAL.md` (~25 KB) with the rendered decision-brief
  region; `present` tool recorded one `deliverables/presented` event at seq 739
- publish: `logs/checks.md` has `publish PASS | FINAL presented:
  deliverables/FINAL.md (receipt)`
- checks after the turn ended: `bsim check --gate final` PASS, `--gate trace`
  PASS; `TRACE.md` written locally
- known non-applicable: `--gate all/full` also evaluates `plan`, which needs an
  active candidate; this finalize/no-candidate run intentionally has none, so
  that one row fails. The trace row passed after `turn/end` existed.

## What is real

- The real DSH page, real npm dev client, real Lead preset, real model, real
  `bsim` commands, real FINAL/decision brief, real present receipt, real publish.
- One linked session drove H0 through closed; no second session and no
  `ask_user_question` call.

## What is simulated

- The BP is synthetic.
- H0/H1/H2 are **simulated operator decisions**, not a human board/founder
  decision. The decision ledger says so in every row.
- The run is local evidence. `runs/` is gitignored; this note records the
  reproducible commands and boundary, not the case contents.

## Reproduce

```sh
node packages/bizsim-pack/scripts/bsim/cli.mjs init runs/<case> \
  --bp tests/fixtures/bp/sample.md --type decision_review
# A Lead-preset session (agentPreset=lead) drives the case with the
# simulated-operator prompt; no ask_user_question.
DSH_HOME="$PWD/runtime/harness-home" node packages/bizsim-pack/scripts/bsim/cli.mjs \
  trace runs/<case> --write
DSH_HOME="$PWD/runtime/harness-home" node packages/bizsim-pack/scripts/bsim/cli.mjs \
  check runs/<case> --gate trace
```

The session's local log is under
`runtime/harness-home/sessions/--...runs-l4-lead-20261028--/session-a7dc8521...`.
