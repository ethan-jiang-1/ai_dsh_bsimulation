## MODIFIED Requirements

### Requirement: Pack identity records behavior and assets separately

`packIdentity` SHALL expose the full `digest` plus a `behaviorDigest` over `package.json`,
`cordis.patch.yml`, `presets/`, `src/`, and `scripts/`, and an `assetsDigest` over
`scaffold/`. The digests SHALL cover only files the artifact ships (`package.json#files`,
dot-named entries included); an excluded file SHALL NOT move a digest. A `scaffold/`
change SHALL move the assets and full digests but not the behavior digest; a `presets/`,
`src/`, or `scripts/` change SHALL move the behavior digest.

#### Scenario: A workspace-only change

- **WHEN** a file under `scaffold/` changes
- **THEN** `digest` and `assetsDigest` move and `behaviorDigest` does not

#### Scenario: A behavior change

- **WHEN** a skill under `presets/` changes
- **THEN** `behaviorDigest` and `digest` move

#### Scenario: A build input the artifact excludes

- **WHEN** a file that `files` excludes (a client source module) is added or removed
- **THEN** no digest moves, and installing the tarball yields the same identity as the
  source tree

#### Scenario: A shipped dotfile

- **WHEN** a dot-named file or a file under a dot-named directory that `files` covers is
  added or removed
- **THEN** the digests move (or move back), because `pnpm pack` ships it

#### Scenario: Determinism

- **WHEN** the same tree is hashed twice
- **THEN** every digest is identical
