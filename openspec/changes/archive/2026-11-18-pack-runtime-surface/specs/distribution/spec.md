## MODIFIED Requirements

### Requirement: The release artifact is reproducible and data-free

`pnpm pack` SHALL produce one tarball whose file list is the declared surface and SHALL
NOT contain case data, `runs/`, `runtime/`, `node_modules`, another tarball, an undeclared
top-level file, a client build input other than the bundle, a dated `CHANGELOG.md`, or a
packed document that names the repository by a checkout path. The tarball SHALL contain
the prebuilt client, the cockpit/HITL host half, every preset skill, and the run
templates.

#### Scenario: A current artifact

- **WHEN** the release checker packs the current tree
- **THEN** it finds `src/client/client.js`, `src/cockpit/routes.mjs`,
  `src/hitl/answers.mjs`, `presets/lead/skills/*`, and
  `scaffold/templates/run/state.json`

#### Scenario: Case residue

- **WHEN** a staged copy contains `runs/case-x/state.json` or a stale `.tgz`
- **THEN** the release checker fails naming the residue

#### Scenario: A missing client

- **WHEN** `src/client/client.js` is removed from the staged tree
- **THEN** the release checker fails instead of reporting a valid artifact

#### Scenario: A client build input

- **WHEN** the pack ships a `src/client/*.mjs` module other than `client.js`, or a
  `CHANGELOG.md`
- **THEN** the release checker fails naming the build input or the dated record

#### Scenario: A packed repository path

- **WHEN** a document inside the tarball names `docs/`, `tests/`, `tools/`, `checks/`,
  `_backlog/`, `packages/`, `runtime/`, `vendor/`, or `snapshots/`
- **THEN** the release checker fails naming the document and the path, because a shipped
  document addresses an installed reader
