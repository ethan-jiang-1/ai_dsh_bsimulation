# Design

## Context

`basisDigest(runDir)` canonicalizes `basis/BASIS.md`, `basis/basis.json`, and optional `basis/sources.json`, using `state.json`'s `basis_digest_version` when present. Two blanket `catch` blocks masked corruption (`catch { version = 1; }` and `catch { return text; }`).

## Goals / Non-Goals

- Goals: preserve `version = 1` fallback only when `state.json` is genuinely absent (`ENOENT`), fail closed on corrupt/escaping/unreadable `state.json` and malformed/non-object `basis/sources.json`.
- Non-Goals: no change to v1/v2 canonical digest algorithm or `canonicalBasisText`.

## Decisions

- Probe `readJsonObject(runDir, 'state.json')`: if `status !== 'absent'`, fail closed on `!ok` and otherwise read `readState(runDir).basis_digest_version ?? 1`.
- Use `parseJsonObject(text, 'basis/sources.json')` in `canonicalLedger`, validating `sources` array/object element shapes explicitly without silent fallback.

## Alternatives

- `none: readJsonObject and parseJsonObject are the canonical fail-closed primitives`.

## Risks / Trade-offs

- Low risk: existing `basisDigest` unit and gate callers use valid `initRun` cases or absent `state.json`.

## Migration Plan

- None required.
