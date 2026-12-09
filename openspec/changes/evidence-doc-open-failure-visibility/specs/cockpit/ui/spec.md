# Spec Delta

## ADDED Requirements

### Requirement: Evidence and deliverable links surface a refusal and the brief names the error class

The Brief and Decision Studio footer SHALL render a visible refusal (`doc.openFailed`)
at the click site when the document viewer returns `false` or throws, SHALL NOT drop
that refusal silently, and SHALL NOT send the reader to the raw `/bizsim/final?...`
route when a viewer handler exists. The degraded banner SHALL say "部分文件读取失败"
only when `readErrors` is non-empty; a gate-only projection SHALL instead name the
offending artifacts in `brief.gateErrors`.

#### Scenario: A refused evidence click stays visible

- **WHEN** a footer document button's viewer returns `false` or throws
- **THEN** the footer shows the localized refusal under the row

#### Scenario: The banner never mislabels a gate error

- **WHEN** the projection carries only content-gate errors
- **THEN** the brief shows the gate line naming the file and does not claim a read failure

#### Scenario: A healthy click is unchanged

- **WHEN** every artifact is readable and the viewer opens
- **THEN** the five entries open their documents in the right sidebar as before
