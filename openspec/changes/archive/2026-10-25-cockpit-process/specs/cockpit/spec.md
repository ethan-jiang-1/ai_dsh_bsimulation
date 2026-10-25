# cockpit Delta

## ADDED Requirements

### Requirement: The cockpit projects a bounded process document

The cockpit SHALL project a bounded process document through the same `/bizsim/projection` route when the request sets `detail=process`. It SHALL return the eight phase states, gate results, the three panel verdicts with dissent, the PEV verdict and finding counts, the HITL records with owner, and the check history; read only known files; write nothing; omit long prose; and flag truncation instead of failing.

#### Scenario: A reviewed run

- **WHEN** the projection is requested with `detail=process` for a reviewed run
- **THEN** it returns the phase rail, the gate result, three lens verdicts, the PEV summary, the HITL records, and the check history

#### Scenario: A skipped finalize path

- **WHEN** a run closes on the finalize route without candidates
- **THEN** the candidate and validated phases are `skipped`, not `failed`

#### Scenario: Bounded

- **WHEN** the bundle carries more checks, verdicts, or PEV directories than the bound
- **THEN** the document is truncated and says so in `truncated`

#### Scenario: A read leaves the bundle unchanged

- **WHEN** the process document is read twice
- **THEN** the run files are byte-identical

### Requirement: The process tab is read-only and auditable

The client SHALL register one `bizsim-process` right-sidebar tab that renders the process document read-only. It SHALL show the run's actual path (skipped is not failed), the gate result, the lens verdicts and dissent, the PEV findings, the HITL owners, the `simulated operator` scope, the gaps and reopen triggers, and the FINAL link; it SHALL offer no answer control and write no run file.

#### Scenario: A tab type

- **WHEN** the client bundle applies with the sidebar and locale services
- **THEN** it registers `bizsim-process` with a localized chip label and a guide entry

#### Scenario: Provenance, not a green check

- **WHEN** the case has dissent, minor PEV findings, and owned gaps
- **THEN** the tab shows them as friction, not as success

#### Scenario: No answer control

- **WHEN** the process tab renders
- **THEN** it offers no approve/reject/answer control
