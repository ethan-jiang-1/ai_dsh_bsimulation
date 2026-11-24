## ADDED Requirements

### Requirement: A case's agent identity is the whole tuple

A case SHALL match the running pack only when the recorded and current `name`, `version`, selected digest, and `assetsDigest` are all equal. A differing name or asset digest SHALL be reported as a mismatch unless an explicit `bsim accept-pack` covers the current identity.

#### Scenario: A renamed pack

- **WHEN** the case records a different `agent_pack.name`
- **THEN** the agent-pack gate reports a mismatch
