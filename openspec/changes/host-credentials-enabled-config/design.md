# Design: host-credentials-enabled-config

## Context

`packages/bizsim-pack/src/index.js::Config` validates `credentials: { enabled: 'boolean', home: 'string' }` and passes `config?.credentials` to `installCredentialInheritance(ctx, config?.credentials)`. The sibling blocks (`hostLog.enabled`, `defaultWorkspace.enabled`) both read `config?.enabled`, but `installCredentialInheritance` still read `config?.inherit` from an earlier draft, leaving no valid way to disable credential inheritance via `cordis.patch.yml`.

Touched plane: deterministic software plane (host config wiring). No vendor edit.

## Goals / Non-Goals

- **Goals**:
  - `credentials: { enabled: false }` via Cordis `Loader` skips inheritance and writes nothing to `$DSH_HOME/.credentials.yaml`.
  - `credentials: { enabled: true }` (or omitted) preserves normal one-way inheritance.
  - Existing direct-call tests passing `{ inherit: true }` continue to work when `enabled` is not provided.
- **Non-Goals**:
  - Adding `inherit` to `index.js::Config` (the spec explicitly names `credentials.enabled`).
  - Changing environment-variable (`BSIM_INHERIT_CREDENTIALS`) or credential-store security checks.

## Decisions

1. **Prefer `config?.enabled` over `config?.inherit` in `installCredentialInheritance`.** Check `typeof config?.enabled === 'boolean'` first, falling back to `typeof config?.inherit === 'boolean' ? config.inherit : undefined` so `enabled` always wins and legacy direct callers remain intact.
2. **Prove delivery through real Cordis `Loader` + `LocalCredentialProvider`.** Add a hermetic test in `tests/contracts/dsh-loader-composition.spec.mjs` that loads `dsh-bizsim-pack` through `Loader` with real `LocalCredentialProvider` and verifies both `enabled: false` and `enabled: true`.

## Alternatives

- **Rename `Config` schema from `enabled` to `inherit`**: violates `platform/host-boundary/spec.md:88` (`credentials.enabled`) and breaks `dsh-loader-composition.spec.mjs` and user configs.

## Risks / Trade-offs

- None; strictly aligns runtime consumer with validated schema and spec.

## Migration Plan

none: no schema or file-format migration.
