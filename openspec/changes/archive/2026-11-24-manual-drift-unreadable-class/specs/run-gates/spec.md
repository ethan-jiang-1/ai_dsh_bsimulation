## ADDED Requirements

### Requirement: Manual drift distinguishes unreadable manual files from missing files

`manualDrift` and `describeManualDrift` SHALL report existing manual files that fail to read with `EACCES`, `EISDIR`, or containment escapes under `unreadable` rather than `missing`, and SHALL NOT skip `reference/*` drift inspection when `reference/PHASES.md` is unreadable.

#### Scenario: EACCES and EISDIR manuals are classified as unreadable

- **WHEN** `AGENTS.md` has mode `0000` (`EACCES`) or `reference/PHASES.md` is replaced by a directory (`EISDIR`)
- **THEN** `manualDrift` includes them in `unreadable` and omits them from `missing`
- **AND** genuinely absent (`ENOENT`) manual files continue to be reported in `missing`
