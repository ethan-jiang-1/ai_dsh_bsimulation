# Change: Fail closed on corrupt state and non-object sources in basisDigest

## Why

`BUG-237`: `packages/bizsim-pack/src/lib/digest.mjs` wraps `readState(runDir)` in a broad `try { ... } catch { version = 1; }` inside `basisDigest` and wraps `JSON.parse(text)` in `catch { return text; }` inside `canonicalLedger`. When `state.json` is corrupt/escaping or `basis/sources.json` is `null`/invalid JSON, `bsim digest` silently exits `0` with a degraded v1 hash instead of failing closed.

## What Changes

- In `basisDigest`, distinguish absent `state.json` (which still defaults `version = 1` for headerless Basis-only unit fixtures) from corrupt, escaping, or unreadable `state.json` via `readJsonObject` + `readState`.
- In `canonicalLedger`, parse `basis/sources.json` via `parseJsonObject` without a silent fallback catch, and validate `sources` is an array when defined.
- Add adversarial regression test in `tests/cli/adversarial-matrix.e2e.mjs`.

## Impact

- Affected specs: `run-protocol`
- Affected code: `packages/bizsim-pack/src/lib/digest.mjs`
- Affected tests: `tests/cli/adversarial-matrix.e2e.mjs`
- Backlog card: `BUG-237-digest-swallows-corrupt-state-and-sources`
