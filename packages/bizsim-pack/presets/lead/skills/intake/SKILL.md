---
name: intake
description: Use when a new BP arrives and the Lead must run H0: extract the decision question, choose run type, confirm scope, and surface the top gaps before any simulation.
---

# Intake (H0)

1. Read the BP; do not simulate yet.
2. Extract: decision question, time horizon, success measures, fixed constraints,
   decision owner, top 3 unknowns.
3. Choose `run_type`: `quick_review`, `stress_test`, or `decision_review`.
4. Run `./bin/bsim status` to confirm the run is at `intake`.
5. Ask one H0 card with: run type, decision question, horizon/risk appetite,
   output format, and the BP summary + top gaps. Recommended option first.
6. On confirm: `./bin/bsim advance <run> --to framed`; record the decision
   (`--owner operator` when the answer came from `human/ANSWERS.json`).
7. Do not read unrelated files or start analysis before H0 is confirmed.
