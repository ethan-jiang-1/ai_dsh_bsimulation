## MODIFIED Requirements

### Requirement: User-facing run output follows the case delivery language

Every shipped role preset (`lead`, `analyst`, `critic`, `panelist`, `validator`) SHALL carry the rule that user-facing run outputs follow the case's recorded delivery language (`zh` or `en`), preserving English machine identifiers, commands, and paths. Before a case exists the Lead SHALL resolve the delivery language from the workspace run settings' recorded `locale`.

#### Scenario: Five presets enforce the recorded case delivery language

- **WHEN** the five shipped preset prompts are inspected
- **THEN** every preset instructs the model to write user-facing output in the case's recorded delivery language while keeping machine identifiers intact

#### Scenario: Model-produced conversation surfaces follow the boundary

- **WHEN** the five preset prompts and the shipped communication reference are inspected
- **THEN** each names tool-call descriptions, step reasoning shown to the user, and inter-step narration inside the delivery-language rule, and the Lead names the pre-case locale source
