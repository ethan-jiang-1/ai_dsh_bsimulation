# Design

## Context

`RUN_SCHEMA_VERSION` is 10 and the pack supports v7..v10. `checkAgentPack` passes on a matching identity, an explicitly accepted identity, or a legacy unpinned case. The trace gate does not read prompt prose or a persona; it checks the preset, cwd, tool face, assistant message, and terminal turn. `run-protocol` owns the publish evidence contract, including the receipt and log reconciliation.

## Goals / Non-Goals

- Goal: the gate text describes the current v10, `pack_accept`, and log-first publish behavior.
- Goal: one owner for publish evidence; `run-gates` keeps only the gate result.
- Non-goal: change gate code, the schema, or the phase gate set.

## Decisions

- The brief requirement is removed and re-added as `A current-schema case requires the decision brief` with current-schema scenarios; `New runs SHALL use the current run_schema_version (v10)`.
- The trace gate requires the preset, cwd, tool face, assistant message, and `turn/end`; it SHALL NOT require prompt prose or a persona string.
- The pack gate passes on a match or a matching `pack_accept`; a schema outside the supported range fails before the digest; `unpinned` stays a legacy report, not a pass.
- The publish gate delegates the evidence contract to `run-protocol` `Publish accepts a portable present receipt` and keeps the accept/fail outcome.

## Alternatives

- Keep the v9 title and change only the body: rejected — the title is the reader's first claim and the scenarios would still say v9.
- Keep the persona text and soften it to "optional": rejected — it would still imply a prompt-prose requirement the code does not enforce.
- Keep publish detail in both specs: rejected — that is the duplicate this change exists to remove.

## Risks / Trade-offs

- Renaming the brief requirement moves its trace row; the row is moved in the same landing and `spec-trace` fails otherwise.
- Delegating publish detail sends the reader to another capability; the gate scenarios still show the observable pass/fail cases.

## Migration Plan

1. Write the delta: REMOVED + ADDED brief; MODIFIED trace, pack, publish.
2. Move the brief trace row to the new title; keep the other proof rows.
3. Run `pnpm openspec:check`, `pnpm verify`, and `pnpm test`; archive with the issue linked.
