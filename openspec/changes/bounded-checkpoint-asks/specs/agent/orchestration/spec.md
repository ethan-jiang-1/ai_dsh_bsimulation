## ADDED Requirements

### Requirement: Checkpoint asks stay on the preset's bounded timed budget

The Lead persona and its checkpoint skills SHALL instruct the model never to pass a per-call `timeout` to `ask_user_question`, keeping every ask on the preset's finite timed budget so the deadline returns pending and the turn keeps a step boundary. The pack host half SHALL deny an `ask_user_question` call whose `timeout` is `-1` before execution, with a model-facing reason naming the remedy, and SHALL record the denial in the host trace.

#### Scenario: An unbounded ask is denied and the turn continues

- **WHEN** a scripted Lead turn calls `ask_user_question` with `timeout: -1`
- **THEN** the tool is not executed, the model receives a deny result naming the remedy (call it without `timeout`), the turn finishes on its next step, and the host trace records the denial

#### Scenario: The ask row and the prompts stay bounded

- **WHEN** the Lead preset patch and its checkpoint skills are inspected
- **THEN** `tool-ask-user` runs in timed mode with a finite positive timeout, and the persona and the H0 skill forbid passing a per-call timeout
