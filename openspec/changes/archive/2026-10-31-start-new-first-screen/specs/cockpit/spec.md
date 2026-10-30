## ADDED Requirements

### Requirement: The new-simulation entry states the task before asking for input

The `新建推演` form SHALL state, before any field, what BizSim evaluates (one decision inside an existing business plan), what it needs (a decision question plus readable plan text or file), what it delivers (a decision brief and a one-page FINAL with provenance), and who decides (a named human; the system only recommends). It SHALL also state the non-goals: no forecast, no professional sign-off, no automatic adoption.

#### Scenario: First screen states the task

- **WHEN** the form opens with no input
- **THEN** the visible copy names the evaluated decision, the required inputs, the deliverable, the human decider, and the non-goals

#### Scenario: The task statement adds no input

- **WHEN** the task statement is rendered
- **THEN** the form keeps its existing fields and sends the same Host request as before

#### Scenario: The copy is localized

- **WHEN** the locale is `zh` or `en`
- **THEN** the task statement comes from that locale's dictionary and both dictionaries carry the same keys

### Requirement: A blocked new-case submission names the missing input

While the decision question or the plan text is empty, the `新建推演` form SHALL name each missing input in visible copy and keep submission unavailable. Sensitivity `secret` SHALL keep its existing pre-submission block.

#### Scenario: Missing question

- **WHEN** the question is empty and a plan is present
- **THEN** the form names the decision question as missing and the submit control stays disabled

#### Scenario: Missing plan

- **WHEN** the plan text is empty and a question is present
- **THEN** the form names the business plan as missing and the submit control stays disabled

#### Scenario: Secret material

- **WHEN** both inputs are present and the sensitivity is `secret`
- **THEN** submission stays blocked with the existing explanation
