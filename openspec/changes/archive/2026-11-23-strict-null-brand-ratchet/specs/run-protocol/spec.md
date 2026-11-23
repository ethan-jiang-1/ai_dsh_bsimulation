## ADDED Requirements

### Requirement: Core boundary modules declare nullable signatures, branded path types, and exhaustive switches

Core boundary modules in `STRICT_FILES` and their imported helpers SHALL annotate nullable parameters and discriminated `ReadResult` returns cleanly under `strictNullChecks`, declare JSDoc `@typedef` branded path types (`CaseRootPath`, `WorkspaceRootPath`, `ContainedPath`), and guard exhaustive discriminated-union branches with `assertNever`.

#### Scenario: assertNever rejects unexpected discriminated variants while core readers narrow ReadResult

- **WHEN** a discriminated switch receives an unexpected status or caller code reads `ReadResult` fields without checking `.ok`
- **THEN** `assertNever` throws an explicit error at runtime and `strictNullChecks` flags unchecked access statically
