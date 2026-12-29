# PEV-C templates

Copy these files into `candidates/<candidate-id>/pev/c/iter-<n>/` for candidate
validation. The Validator is the fixed `validator` tool (the Lead preset binds
the validator Agent Preset; do not call `subagent` or pass `agent_preset`). It
reads `PLAN.md`, the candidate plan, the Basis, and the scenarios, but never
`EXECUTE.md` reasoning.

Repair rule: at most two repair rounds. A `validation_verdict: fail` does not
advance the run; record the finding in `DISPOSITION.md` and escalate if the
budget is exhausted.
