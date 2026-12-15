# Delta Specification: agent/orchestration

## MODIFIED Requirements

### Requirement: Phase summaries and human checkpoints follow structured interaction cards

Each completed phase SHALL conclude with a concise five-line executive brief, and each human checkpoint SHALL be presented as one clear decision card pausing for the human answer. Shipped `start/SKILL.md` and `COMMUNICATION.md` SHALL name `stress_test`'s route `finalize-or-stop` (`继续定案/停`), and `ctx.tools.guard()` SHALL enforce `checkpointAskDecision` on reserved checkpoint IDs.

#### Scenario: Phase completion brief and single-card human checkpoint

- **WHEN** the Lead completes a phase or reaches an H0, Basis, H1, or H2 checkpoint
- **THEN** it emits the five-line executive summary and presents one decision card per checkpoint awaiting the human's explicit choice

#### Scenario: Out-of-state reserved checkpoint asks fail closed and non-reserved clarification asks remain allowed

- **WHEN** `ask_user_question` carries reserved checkpoint IDs (`basis_authorize`, `h1_*`, `h2_disposition`) on an unbound session, blocked/pending-block run, invalid phase, or `h2_disposition` with `adopt` while `adoptionGuardsOpen` is non-empty, versus pre-case `h0_frame` or non-reserved clarification IDs
- **THEN** invalid reserved checkpoint asks are denied with `BIZSIM_CHECKPOINT_ASK_GUARD_DENIED`, while valid `h0_frame` and general clarifications pass

#### Scenario: Lead carriers align stress-test route copy to finalize-or-stop

- **WHEN** `presets/lead/skills/start/SKILL.md` and `scaffold/templates/run/reference/COMMUNICATION.md` describe the trimmed `stress_test` route step
- **THEN** they state `finalize-or-stop` and `继续定案/停` without `adopt-or-stop` or `采纳/停`

### Requirement: Subagent collaboration enforces one-way messaging and role write boundaries

Shipped worker presets (`analyst`, `critic`, `panelist`, `validator`) SHALL mount no shell, web, human-question, present, goal, or subagent-control tools. Lead carriers SHALL keep `send_message` Lead-only one-way without `bash sleep` polling, while `validator` owns `VALIDATE.md` only. Host `ctx.tools.guard()` SHALL enforce role fences and H2 gating across `deliverables/FINAL*.md`.

#### Scenario: Worker presets isolate shell, web, HITL, and delegation tools

- **WHEN** all four worker presets (`analyst`, `critic`, `panelist`, `validator`) are inspected
- **THEN** each mounts filesystem and skill tools only, and mounts zero shell, web, ask-user, present, goal, or subagent-control tools

#### Scenario: Lead skills enforce one-way messaging and Validator reads no EXECUTE.md

- **WHEN** Lead orchestration skills, `OPERATIONS.md`, and the `validator` preset and skill are checked
- **THEN** Lead carriers declare one-way `send_message` and forbid `bash sleep` polling, while `validator` owns `VALIDATE.md` and forbids reading `EXECUTE.md` or altering validated artifacts

#### Scenario: Monotonic host guard enforces 5-role read/write isolation across PEV-A, PEV-C, and H2

- **WHEN** role sessions invoke `write`/`edit`/`apply_patch`/`read`/`read_image`/`glob`/`grep`/`present`/`bash` inside an active case
- **THEN** `analyst` writes only non-`red-team.md` under `work/`, `critic` only `work/red-team.md`, `panelist` one session-owned `panel/verdicts/<lens>.json` without reading sibling verdicts, `validator` PEV-A/PEV-C `VALIDATE.md` without reading PEV-A/PEV-C `EXECUTE.md` or `panel/verdicts/**`, and any subagent (`origin === 'subagent'`) with a non-worker preset fails closed
- **AND** `lead` never writes `VALIDATE.md`/`panel/verdicts/*.json` and neither writes nor `present`s `deliverables/FINAL.md` until H2 `candidate_disposition` records at `reviewed`/`validated`/`closed`

#### Scenario: Pre-H2 FINAL draft variants are fenced across write and present tools

- **WHEN** Lead attempts to write or `present` `deliverables/FINAL_draft.md`, `deliverables/FINAL-v1.md`, or `deliverables/FINAL.v1.md` before H2 `candidate_disposition` records
- **THEN** `ctx.tools.guard()` denies both direct writes/shell mutations and `present` identically to `deliverables/FINAL.md`
