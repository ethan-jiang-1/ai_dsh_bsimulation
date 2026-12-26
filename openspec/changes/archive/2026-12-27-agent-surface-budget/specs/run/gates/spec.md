## ADDED Requirements

### Requirement: Surface-source gate enforces model-surface byte ceilings and KV-Cache prefix hygiene

`surface-source` (`GATE_LIST <= 32`) SHALL run shared byte-ceiling and KV-Cache prefix checks over `AGENTS.md`, `presets/`, and `scaffold/`, failing on unbudgeted files `>4096 B`, ceiling overruns, volatile runtime/prefix tokens, static ISO timestamps, and `AGENTS.md >100` lines. `COMMUNICATION.md` and `OPERATIONS.md` SHALL stay outside `SURFACE_HOTSPOT_CEILINGS`.

#### Scenario: Surface-source rejects budget overruns and KV-Cache prefix risks and passes clean trees

- **WHEN** `surfaceSourceProblems(root)` runs against a tree containing an unbudgeted file above `4096 B`, a volatile runtime expression, a static ISO timestamp, a volatile prefix variable, root `AGENTS.md` above 100 lines, or `COMMUNICATION.md` above `4096 B`, versus a clean tree
- **THEN** the violating tree returns explicit `surface budget:` and `kv-cache prefix risk:` errors naming each offending file and rule, and the clean tree returns zero problems
