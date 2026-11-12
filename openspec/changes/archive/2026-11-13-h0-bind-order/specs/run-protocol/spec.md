# Spec Delta — run-protocol

## MODIFIED Requirements

### Requirement: H0 creates the case from the BP it read

A governed run SHALL NOT have a case directory before its H0 `frame_run
confirm`. On confirm, the Lead SHALL create the case with the BP it read, the
confirmed decision question, and the resolved `run_type`; it SHALL set the
session working directory to the new run before it records the creating session
in `state.session_id`, because the bind proof requires a working-directory
change. A stop at H0 SHALL leave no case directory. A `run_type` value SHALL be
one of the three resolved types, never `auto`.

#### Scenario: A confirm creates one case

- **WHEN** the human confirms H0 for a BP pasted in the conversation
- **THEN** one case exists under `<workspace>/runs/` with the confirmed question
  and the resolved `run_type`

#### Scenario: The creating session proves its working directory

- **WHEN** a fresh session confirms H0 and the Lead sets the working directory
  to the new run
- **THEN** the session log records a `working-directory/change` to the run, and
  `bsim session` records that session in `state.session_id`

#### Scenario: A stop leaves nothing

- **WHEN** the human chooses stop at H0
- **THEN** no case directory is created, and the run goal is completed rather
  than left active

#### Scenario: Auto is resolved before creation

- **WHEN** the settings say `自动` and the Lead proposes `中速`
- **THEN** the created case records `stress_test` and the H0 message says
  `自动 → 中速`
