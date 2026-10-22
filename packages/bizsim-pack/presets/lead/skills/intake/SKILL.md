---
name: intake
description: Use when a new BP arrives and the Lead must run H0: write the frame, choose run type, confirm scope, and surface the top gaps before any simulation.
---

# Intake (H0)

1. Read the BP; do not simulate yet.
2. Extract: decision question, time horizon, success measures, fixed constraints,
   decision preferences, decision owner, non-goals, risk posture, top 3 unknowns.
3. Write `frame/GOAL.md` with stable ids (`SM-*`, `FC-*`, `DP-*`) and every
   section filled. No placeholders. `RUN.md` links to the frame; do not duplicate
   the frame there.
4. Choose `run_type`: `quick_review`, `stress_test`, or `decision_review`.
5. Run `./bin/bsim status` to confirm the run is at `intake`.
6. Ask one H0 card with: run type, decision question, the frame summary (success
   measures, fixed constraints, decision preferences, owner, non-goals), horizon
   and risk appetite, output format, and the BP summary + top gaps. Recommended
   option first.
7. On confirm: `./bin/bsim decide <run> --type frame_run --option confirm`
   (`--owner operator` when the answer came from `human/ANSWERS.json`); then
   `./bin/bsim advance <run> --to framed`.
8. Do not read unrelated files or start analysis before H0 is confirmed.
