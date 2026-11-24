# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-267` | `agent_pack.name` or `assetsDigest` differs from the running pack | `compareAgentPack` says `match` | `tests/lib/gates/agent-pack.e2e.mjs :: a different agent_pack name or asset digest is a mismatch` |
| `BUG-268` | `session.v<N>.jsonl` sits inside the case | it is exported although the manifest claims otherwise | `tests/cli/export.e2e.mjs :: export never includes a DSH session log even when one sits inside the case` |

## Context

`compareAgentPack` chose one digest via `caseDigest` and compared that plus `version`; the name and the asset digest never entered. The exporter skipped by name set and suffix list only, and `excluded` was a hard-coded claim.

## Goals / Non-Goals

- Goals: identity means the 4-tuple; a session log never exports.
- Non-Goals: `accept-pack` semantics, the tar format, the other exclusions.

## Decisions

- `match` requires name + version + the selected digest + `assetsDigest` (null-normalised), so an unpinned legacy case is unaffected; a v10 case whose state predates an `assetsDigest` needs `bsim accept-pack` (or a re-pin) once, which the mismatch message already asks for.
- The session-log predicate is exported from `session-log.mjs` (the owner of the naming rule) and passed to `collectCaseFiles` as a name predicate, so the rule is not re-implemented in the exporter.
- `manifest.excluded` already names `session-log`; making the exclusion real aligns the claim with the bytes.

## Alternatives

- Comparing every identity field including `behaviorDigest`: the digest selection already models the v9/v10 behaviour/assets split; adding a field would double-count.
- Filtering after collection: rejected — the archive would read a file it must not carry.

## Risks / Trade-offs

- A case that legitimately stored a file named like a session log now omits it from the archive; the naming pattern is reserved by DSH.

## Migration Plan

- None.
