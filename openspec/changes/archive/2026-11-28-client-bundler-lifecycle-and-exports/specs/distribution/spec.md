## MODIFIED Requirements

### Requirement: The release artifact is reproducible and data-free

`pnpm pack` SHALL produce one tarball whose file list is the declared surface: it SHALL NOT contain case data, `runs/`, `runtime/`, `node_modules`, another tarball, an undeclared top-level file, any `src/client/**` build input, a dated `CHANGELOG.md`, or a packed document naming the repository by a checkout path, and SHALL contain `client/client.js`, the cockpit/HITL host half, every preset skill, and the run templates.

#### Scenario: A current artifact

- **WHEN** the release checker packs the current tree
- **THEN** it finds `client/client.js`, `src/cockpit/routes.mjs`, `src/hitl/answers.mjs`, `presets/lead/skills/*`, and `scaffold/templates/run/state.json`

#### Scenario: Case residue

- **WHEN** a staged copy contains `runs/case-x/state.json` or a stale `.tgz`
- **THEN** the release checker fails naming the residue

#### Scenario: A missing client

- **WHEN** `client/client.js` is removed from the staged tree
- **THEN** the release checker fails instead of reporting a valid artifact

#### Scenario: A client build input

- **WHEN** the pack ships any `src/client/**` module or a `CHANGELOG.md`
- **THEN** the release checker fails naming the build input or the dated record

#### Scenario: A packed repository path

- **WHEN** a document inside the tarball names `docs/`, `tests/`, `tools/`, `checks/`, `_backlog/`, `packages/`, `runtime/`, `vendor/`, or `snapshots/`
- **THEN** the release checker fails naming the document and the path, because a shipped document addresses an installed reader

### Requirement: Pack identity records behavior and assets separately

`packIdentity` SHALL expose `digest`, `behaviorDigest` over `package.json`, `cordis.patch.yml`, `client/`, `presets/`, `src/`, and `scripts/`, and `assetsDigest` over `scaffold/`. Digests cover only shipped files (`package.json#files`, dotfiles included); excluded files never move a digest. `scaffold/` moves only `assetsDigest`/`digest`; `client/`, `presets/`, `src/`, and `scripts/` move `behaviorDigest`.

#### Scenario: A workspace-only change

- **WHEN** a file under `scaffold/` changes
- **THEN** `digest` and `assetsDigest` move and `behaviorDigest` does not

#### Scenario: A behavior change

- **WHEN** a skill under `presets/` or the bundle under `client/` changes
- **THEN** `behaviorDigest` and `digest` move

#### Scenario: A build input the artifact excludes

- **WHEN** a file that `files` excludes (a client source module under `src/client/`) is added or removed
- **THEN** no digest moves, and installing the tarball yields the same identity as the source tree

#### Scenario: A shipped dotfile

- **WHEN** a dot-named file or a file under a dot-named directory that `files` covers is added or removed
- **THEN** the digests move (or move back), because `pnpm pack` ships it

#### Scenario: Determinism

- **WHEN** the same tree is hashed twice
- **THEN** every digest is identical
