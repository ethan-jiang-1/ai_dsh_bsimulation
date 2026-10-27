# Spec Delta

## ADDED Requirements

### Requirement: Pack identity records behavior and assets separately

`packIdentity` SHALL expose the existing full `digest` plus a `behaviorDigest`
over `package.json`, `cordis.patch.yml`, `presets/`, `src/`, and `scripts/`, and
an `assetsDigest` over `workspace/`. A change under `workspace/` SHALL move the
assets and full digests but not the behavior digest. A change under `presets/`,
`src/`, or `scripts/` SHALL move the behavior digest.

#### Scenario: A workspace-only change

- **WHEN** a file under `workspace/` changes
- **THEN** `digest` and `assetsDigest` move and `behaviorDigest` does not

#### Scenario: A behavior change

- **WHEN** a skill under `presets/` changes
- **THEN** `behaviorDigest` and `digest` move

#### Scenario: Determinism

- **WHEN** the same tree is hashed twice
- **THEN** every digest is identical
