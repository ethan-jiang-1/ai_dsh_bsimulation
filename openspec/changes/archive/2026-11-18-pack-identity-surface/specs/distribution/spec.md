## MODIFIED Requirements

### Requirement: Pack identity records behavior and assets separately

`packIdentity` SHALL expose the full `digest` plus a `behaviorDigest` over `package.json`,
`cordis.patch.yml`, `presets/`, `src/`, and `scripts/`, and an `assetsDigest` over
`scaffold/`. The digests SHALL cover only files the artifact ships (`package.json#files`
in order); a file the pack excludes SHALL NOT move any digest. A change under `scaffold/`
SHALL move the assets and full digests but not the behavior digest. A change under
`presets/`, `src/`, or `scripts/` SHALL move the behavior digest.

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

#### Scenario: Determinism

- **WHEN** the same tree is hashed twice
- **THEN** every digest is identical
