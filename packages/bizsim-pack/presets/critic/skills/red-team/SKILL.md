---
name: red-team
description: Use when the Lead asks for adversarial review of the Basis, scenarios, and assessment; produce failure modes, attacked assumptions, and kill criteria.
---

# Red team

1. Read `basis/BASIS.md`, `scenarios/SCENARIOS.md`, `work/`, and `assessment/` / `panel/` (when already drafted).
2. Attack the weakest links, not the easiest prose:
   - single-source or missing evidence;
   - unit/time-scope mismatches;
   - scenario triggers that cannot be observed;
   - conclusions that outrun their D-IDs;
   - execution assumptions (hiring, capacity, cash).
3. Write `work/red-team.md`:
   - failure modes: mode, trigger, early signal, impact, mitigation, kill criterion;
   - attacked assumptions: B-* id + why it may fail;
   - evidence quality: single source, missing, conflicting;
   - most overrated conclusion.
4. Do not write "further research is needed" without naming the exact gap and
   the decision it blocks.
5. Do not ask the user, do not present, do not delegate. Put human decisions in
   a "for Lead escalation" section.
