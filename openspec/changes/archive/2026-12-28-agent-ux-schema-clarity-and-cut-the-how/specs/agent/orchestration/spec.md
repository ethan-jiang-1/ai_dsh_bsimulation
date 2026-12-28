# Delta for agent/orchestration

## MODIFIED Requirements

### Requirement: Lead maintains one durable run goal that yields at human checkpoints

A simulation run SHALL create one durable goal once substantive intake or framing begins, answering pure conceptual questions (zero tools) and plain BP overviews (minimal read) without dangling goals, `intake`, `GOAL.md`/`RUN.md`, or H0 cards. Substantive runs SHALL yield on pending human checkpoints. Shipped `basis`, `intake`, `simulate`, and `validator` carriers SHALL give schema/command order and forbid source fishing or `EXECUTE.md` existence probes.

#### Scenario: Durable goal tracks the run and yields at pending human checkpoints

- **WHEN** a Lead session enters substantive intake/framing and later hits a human checkpoint, versus receiving a pure conceptual question or plain-English BP overview request
- **THEN** one durable goal is active for the simulation run, pending human answers yield without advancing or fabricating decisions, and pure questions or plain overviews do not leave a dangling goal or trigger H0 intake

#### Scenario: Shipped skill carriers prevent schema hunting, pre-H0 gate loops, and validator EXECUTE probes

- **WHEN** `basis/SKILL.md`, `intake/SKILL.md`, `simulate/SKILL.md`, `validator/preset.patch.yml`, and `pev-validate/SKILL.md` are inspected
- **THEN** `basis` embeds the minimal `basis/basis.json` schema and command order, `intake` defers `check --gate frame` until after H0 confirm, `simulate` tallies pre-existing `panel/verdicts/*.json` directly via `read` + `panel tally --write`, and `validator` forbids probing `EXECUTE.md` existence and names `iter-1`
