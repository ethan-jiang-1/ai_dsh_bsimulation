# Delta Specification: run/protocol

## MODIFIED Requirements

### Requirement: Decisions carry provenance, unique ids, and machine-first ordering

`bsim decide` SHALL append every human decision to `decisions/DECISIONS.md` with explicit owner provenance (`human:<name>` or `operator`), issue monotonic `DEC-*` IDs that are never duplicated or reused even after deletion, deduplicate retries sharing a `call_id` idempotently when `(type, option)` matches, place machine-generated facts (incl. `basis_digest`, `call_id`) ahead of user notes, and align shared `RunPhase`/`RunStatus` enums with `state.ts`.

#### Scenario: Unique decision IDs and machine-first provenance cannot be shadowed

- **WHEN** `bsim decide` appends decisions after a deleted ID or with a user note mimicking `basis_digest=...` or `call_id=...`
- **THEN** the new `DEC-*` ID never reuses a prior ID and machine-authored facts precede user notes

#### Scenario: Repeated decide calls with identical call_id are idempotent and conflicts fail closed

- **WHEN** `bsim decide --call-id <id>` is invoked twice with matching `(type, option)` versus a conflicting `(type, option)` or malformed `call_id`
- **THEN** matching retries return the original `DEC-*` ID without duplicating rows or mutating `state.json`, while conflicts or malformed IDs exit non-zero without writing
