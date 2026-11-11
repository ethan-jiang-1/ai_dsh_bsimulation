# Spec Delta

## MODIFIED Requirements

### Requirement: A clean profile installs the release artifact

A keyless smoke SHALL create a temporary `DSH_HOME`, initialize a `web` profile,
install the tarball with `dsh plugin --profile <p> add file:<tarball>`, and SHALL
assert that `--dump-config` contains the BizSim preset rows and
`bizsim-hitl-answerer`, and does not contain `agent-team` or `tool-agent-team`.
It SHALL NOT write the global home or bind a product port.

#### Scenario: Fresh install

- **WHEN** the smoke runs against a new temporary home and profile
- **THEN** the composed config contains the BizSim rows and the install exits 0

#### Scenario: Missing row

- **WHEN** the pack's patch omits `bizsim-hitl-answerer`
- **THEN** the smoke fails naming the missing row

#### Scenario: A stale team row

- **WHEN** the composed config still contains `agent-team` or `tool-agent-team`
- **THEN** the smoke fails naming the stale row

#### Scenario: Global home

- **WHEN** the smoke would resolve `DSH_HOME` to the user's `~/.dsh`
- **THEN** it refuses before installing
