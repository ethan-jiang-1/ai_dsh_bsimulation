# Design: Digest Fail-Closed Readers

## Context

`basisDigest(runDir)` canonicalizes `basis/BASIS.md`, `basis/basis.json`, and optional `basis/sources.json`, using `state.json`'s `basis_digest_version` when present. Two blanket `catch` blocks masked real corruption:
1. `readState(runDir)` failure collapsed to `version = 1`.
2. `canonicalLedger(text)` `TypeError`/`SyntaxError` collapsed to returning raw `text`.

## Decisions

- **Preserve absent `state.json` fallback only for genuine `ENOENT` (`status === 'absent'`)**: Check `readJsonObject(runDir, 'state.json')`. If `status !== 'absent'`, reject `!ok` with `describeReadFailure` and read `readState(runDir).basis_digest_version ?? 1`.
- **Fail closed in `canonicalLedger`**: Use `parseJsonObject(text, 'basis/sources.json')` and throw on failure or non-array `data.sources`. Note: `canonicalBasisText` retains its existing behavior so Basis fixtures without a Sources table remain unchanged.
