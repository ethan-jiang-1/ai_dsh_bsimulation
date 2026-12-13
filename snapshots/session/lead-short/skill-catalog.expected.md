<system-reminder>
A skill is a reusable set of task-specific instructions. The following skills are available in this session:

<available_skills>
- `basis`: Use when the run is framed and the Lead must build the Simulation Basis from BP claims, numbers, assumptions, constraints, preferences, and gaps into B-* rows.
- `candidate`: Use when the H1 route is candidates and the Lead must build or revise a candidate plan at the right level, then run the plan gate and PEV-C.
- `deliver`: Use when the human has decided to close or adopt and the Lead must produce the decision brief, run final gates, present, and publish.
- `intake`: Use when a new BP arrives and the Lead must run H0 — write the frame, choose run type, confirm scope, and surface the top gaps before any simulation.
- `multi-period-cashflow`: Use when a case uses multi-period-cashflow to model 3-60 period cashflows, troughs, payback, and strategy TCO in scenarios/timeseries.json.
- `simulate`: Use when the Basis is ready and the Lead must assemble the fixed worker roster, run domain analysis, red team, panel, and PEV-A, then synthesize the assessment.
- `start`: Use when a session on the project workspace has no bound case and the user brings a BP or a decision question — read it, propose H0, and create the case only after the human confirms.
- `synthesize`: Use when analysis, red team, panel, and PEV-A are complete and the Lead must write the assessment, D-IDs, and H1 review card.
</available_skills>

If the user names a skill, or the task clearly matches a skill's description, call the `skill` tool with the exact skill name before taking task actions. Load all applicable skills, then follow their full instructions. This catalog contains summaries only; do not infer or follow a skill's instructions until it has been loaded.
A user may also invoke a skill directly; its <skill_content> block then appears in this conversation. Follow it, and do not call the `skill` tool again for that skill.
</system-reminder>
