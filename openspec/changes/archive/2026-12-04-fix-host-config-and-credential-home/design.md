# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-478 | `Config['~standard'].validate({ credentials: { inherit: true, sourceHome: '/tmp/src' } })` | Unknown-key validation error rejects `inherit` and `sourceHome` | `tests/contracts/host-exports.spec.mjs` |
| BUG-503 | `Config['~standard'].validate({ defaultWorkspace: { env: { FOO: 'bar' } } })` | Schema expects `'string'` instead of plain object `Record<string, string>` | `tests/contracts/host-exports.spec.mjs` |
| BUG-489 | `inheritCredentials(ctx, { env: { BSIM_HOME: '~/bsim-home' }, sourceHome: '~/src-home', homedir })` | `BSIM_HOME` ignored and `~` left unexpanded when computing `currentHome` / `sourceHome` | `tests/lib/host/host-credentials.spec.mjs` |

## Context

`packages/bizsim-pack/src/index.js` exports `Config` (validated at DSH plugin load) and `packages/bizsim-pack/src/host/credentials.mjs` + `default-workspace.mjs` implement deterministic software-plane startup hooks. Previously `credentials.mjs` re-implemented home resolution instead of calling `resolveHostHomeAndProfile` + `expandHome`.

## Goals / Non-Goals

- **Goals**: Accept `credentials.inherit` / `credentials.sourceHome` and plain-object `defaultWorkspace.env` in `Config`; reuse `resolveHostHomeAndProfile` & `expandHome(value, homedir)` in `inheritCredentials`.
- **Non-Goals**: No changes to `.credentials.yaml` format, no new config keys beyond documented host options, no `vendor/dsh/` modifications.

## Decisions

1. **Extend `checkLeaf` in `src/index.js` with `type === 'object'`**: Reuses existing `isPlainObject` check so `defaultWorkspace.env` accepts plain objects and rejects primitives/arrays uniformly without ad-hoc branches.
2. **Share `expandHome(value, homedir)` + `resolveHostHomeAndProfile` in `credentials.mjs`**: Adding an optional `homedir = os.homedir()` parameter to `expandHome` avoids duplicating tilde expansion across `default-workspace.mjs`, `setup-record.mjs`, and `credentials.mjs`, while ensuring `BSIM_HOME`, `DSH_HOME`, `profileContext.home`, and `~` obey one priority order.

## Alternatives

- Re-implementing `BSIM_HOME` & tilde expansion inside `credentials.mjs` directly: rejected because it duplicates `resolveHostHomeAndProfile` and risks precedence drift.

## Risks / Trade-offs

- Tightening `defaultWorkspace.env` from `'string'` to `'object'` rejects malformed string config values; no runtime code or test relies on string `defaultWorkspace.env`.

## Migration Plan

none
