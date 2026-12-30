---
name: red-team
description: Use when the Lead asks for adversarial review of the Basis, scenarios, and assessment; produce failure modes, attacked assumptions, and kill criteria.
---

# Red team

1. Read `basis/BASIS.md`, `scenarios/SCENARIOS.md` (including `## Formula Ledger` when present), `work/`, and `assessment/` / `panel/` (when already drafted).
2. Run one isolated adversarial pre-mortem (no polite balancing, assume the plan failed 18 months post-launch) and attack the weakest links:
   - structural omissions in the projected Chinese `## Formula Ledger` (missing churn, AR/AP lag, ramp-up delay, capacity cap, or step-tier fixed cost jumps);
   - single-source or missing evidence;
   - unit/time-scope mismatches;
   - scenario triggers that cannot be observed;
   - conclusions that outrun their D-IDs;
   - execution assumptions (hiring, capacity, cash).
3. Write `work/red-team.md`:
   - failure modes: mode, trigger, early signal, impact, mitigation, kill criterion, plus concrete quantitative stress overrides the Lead can feed back into `what-if` downside scenarios;
   - attacked assumptions: B-* id + why it may fail;
   - evidence quality: single source, missing, conflicting;
   - most overrated conclusion.
4. Do not write "further research is needed" without naming the exact gap and
   the decision it blocks.
5. Do not ask the user, do not present, do not delegate. Put human decisions in
   a "for Lead escalation" section.
