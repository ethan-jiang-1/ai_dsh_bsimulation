## ADDED Requirements

### Requirement: Destructive CLI commands declare destructive mode and reject ambient defaults

`clean`, `uninstall`, `archive`, `restore`, and `purge` SHALL declare `destructive: true` on their command definitions and SHALL be verified by `document-only` (`no-ambient-default-in-destructive-cli`). Omitting their explicit target (`--home` or `<runDir>`) SHALL fail non-zero with zero filesystem mutation even when `DSH_HOME`, `BSIM_HOME`, or `BSIM_WORKSPACE` is configured.

#### Scenario: Destructive command omits explicit target with ambient env set

- **WHEN** `clean`, `uninstall`, `archive`, `restore`, or `purge` is invoked without its explicit target while `DSH_HOME`, `BSIM_HOME`, and `BSIM_WORKSPACE` point to populated directories
- **THEN** the command exits non-zero and leaves every ambient directory byte-identical
