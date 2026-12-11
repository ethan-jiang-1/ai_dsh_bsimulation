# platform/host-boundary Delta Specification

## MODIFIED Requirements

### Requirement: The pack imports only public DSH packages

The pack SHALL import only packages listed in its `peerDependencies`, SHALL NOT import internal paths under `vendor/dsh`, and SHALL NOT import any package (or subpath) dynamically discovered under `vendor/dsh/packages/experimental/*/package.json` from `packages/bizsim-pack/**` (failing closed on an empty experimental corpus).

#### Scenario: Internal host path is imported

- **WHEN** a pack source file imports a path containing `vendor/dsh`
- **THEN** the host-boundary gate fails

#### Scenario: Experimental package or subpath is imported

- **WHEN** any file under `packages/bizsim-pack/**` references a package (or subpath) from `vendor/dsh/packages/experimental/*/package.json` via static import, re-export, dynamic `import()`, `require()`, or type `import()`
- **THEN** the host-boundary gate fails naming the offending file and specifier

#### Scenario: Optional runtime hostService probes and non-import string constants stay allowed

- **WHEN** a pack file performs a duck-typed `hostService(ctx, 'inspector')` check or defines a string constant naming an experimental bundle for coexistence refusal without importing that package
- **THEN** the host-boundary gate passes without false positives
