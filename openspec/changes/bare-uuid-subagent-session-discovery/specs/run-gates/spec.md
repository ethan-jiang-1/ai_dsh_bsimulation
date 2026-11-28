## ADDED Requirements

### Requirement: PEV validator evidence accepts bare-UUID validator child session ids

`checkPev` SHALL accept a bare RFC-4122 UUID in `VALIDATE.md`'s `validated_by` header when that id matches a `validator` child session of the linked Lead session, and SHALL still reject a bare-UUID belonging to a non-validator child or missing from the child sessions.

#### Scenario: Bare-UUID validator child passes while analyst bare-UUID fails

- **WHEN** a run's `VALIDATE.md` sets `validated_by` to a bare-UUID `validator` child session id
- **THEN** `runGate(runDir, 'pev')` passes
- **AND** when `validated_by` is set to a bare-UUID `analyst` child session id, `runGate(runDir, 'pev')` fails naming `validated_by`
