## ADDED Requirements

### Requirement: Static shape gate enforces strictNullChecks over core boundary modules

`checks/gates/static-shapes.mjs` SHALL export `STRICT_FILES` covering the 10 core boundary modules and SHALL run a second `tsc --strictNullChecks --noImplicitAny false` pass over `strictFiles` in `checkStaticShapes`, failing closed on any nullable dereference, parameter nullability mismatch, or missing strict file.

#### Scenario: checkStaticShapes rejects strictNullChecks violations in strictFiles

- **WHEN** `checkStaticShapes` checks a module in `strictFiles` that dereferences a nullable value without narrowing or passes an incompatible nullable argument
- **THEN** `checkStaticShapes` returns `{ ok: false, errors }` containing the TypeScript strict-null diagnostic
