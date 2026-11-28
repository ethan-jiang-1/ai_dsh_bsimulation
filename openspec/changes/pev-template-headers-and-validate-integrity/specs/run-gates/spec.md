## ADDED Requirements

### Requirement: PEV-A templates omit header backticks and PEV gate detects Lead tampering with VALIDATE.md

`scaffold/templates/run/pev/a/PLAN.template.md` SHALL keep header placeholders unquoted (no backticks) so placeholder substitution passes `checkPev` directly. When a Lead session log is readable, `checkPev` SHALL fail if a Lead `tool/call` directly wrote or mutated `${rel}/VALIDATE.md`, while allowing read-only Lead inspection and legitimate `validator` child writes.

#### Scenario: Clean template round-trip and Lead VALIDATE.md tampering detection

- **WHEN** `PLAN.template.md` placeholders are substituted and verified with a clean `validator` child session and a read-only Lead `read_file` on `VALIDATE.md`
- **THEN** `runGate(runDir, 'pev')` returns `{ ok: true }`
- **AND** when the linked Lead session log contains an `edit_file` or mutating `bash` tool call targeting `${rel}/VALIDATE.md`, `runGate(runDir, 'pev')` fails naming Lead tampering
