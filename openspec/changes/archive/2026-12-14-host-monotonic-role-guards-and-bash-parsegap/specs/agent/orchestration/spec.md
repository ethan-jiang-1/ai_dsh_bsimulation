## MODIFIED Requirements

### Requirement: Subagent collaboration enforces one-way messaging and role write boundaries

Shipped worker presets (`analyst`, `critic`, `panelist`, `validator`) SHALL mount no shell, web, human-question, present, goal, or subagent-control tools. Lead orchestration carriers SHALL state that `send_message` is Lead-only one-way and forbid `bash sleep` polling. The `validator` preset and skill SHALL own `VALIDATE.md` output and SHALL NOT read `EXECUTE.md` reasoning or modify validated artifacts. Host `ctx.tools.guard()` SHALL enforce these fences and H2 `FINAL.md` gating.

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
