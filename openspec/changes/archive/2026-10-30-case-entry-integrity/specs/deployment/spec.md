## MODIFIED Requirements

### Requirement: The new-case route writes only under the configured case root

`POST /bizsim/cases/new` SHALL resolve the case root from the setup record or `BSIM_CASES`, SHALL require a non-empty question and supported Decision Review payload, and SHALL reject a missing root, invalid or occupied slug, unreadable/empty/oversized BP, or unsupported run type. The route SHALL acquire exclusive ownership of the target identity before initialization so concurrent same-slug requests cannot both create or clean up the final path. Failure cleanup SHALL remove only a staging/reservation path created by that request and SHALL NOT remove a case owned or committed by another request. It SHALL write the BP, pass the complete question payload to the existing run-protocol initialization contract, and return `{ casePath, runId }` only after successful initialization.

#### Scenario: A valid create

- **WHEN** the root exists, the slug is free, the question is non-empty, and the BP is readable and under the bound
- **THEN** exactly one case is created under the configured root with `state.json`, `RUN_RECORD.md`, `RUN.md`, and `input/BP.md`, and the submitted question reaches the protocol initializer

#### Scenario: Concurrent requests use the same slug

- **WHEN** two create requests concurrently reserve the same `case-<slug>` target
- **THEN** exactly one request succeeds and the other fails without deleting or changing the successful case

#### Scenario: Initialization fails after reservation

- **WHEN** `bsim init` fails after this request acquired the target reservation
- **THEN** this request removes only its own reservation/staging data and leaves no partial case directory

#### Scenario: A taken slug

- **WHEN** `case-<slug>` already exists before the request
- **THEN** the route rejects and does not modify the existing directory

#### Scenario: A missing root

- **WHEN** no setup record or `BSIM_CASES` resolves
- **THEN** the route rejects with an actionable message and writes nothing

#### Scenario: Invalid entry payload

- **WHEN** the question is blank, the BP is unreadable/empty/oversized, or the run type is unsupported
- **THEN** the route returns an actionable error and writes no case data