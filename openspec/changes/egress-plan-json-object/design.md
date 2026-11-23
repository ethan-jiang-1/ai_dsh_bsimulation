# Design

## Context

`webEgressDecision` already uses `readJsonObject` for `state.json` and `basis/sources.json`. Only `research/plan.json` remained on `JSON.parse(caseFiles(runDir).read(...))`, which returns `null` for `null\n` and crashes on `plan.status`.

## Goals / Non-Goals

- Goals: read `research/plan.json` via `readJsonObject(runDir, 'research/plan.json')` and return `{ kind: 'deny', reason }` on `!planRes.ok`.
- Non-Goals: no change to `shellEgressDecision` or URL allowlist matching.

## Decisions

- Use `readJsonObject(runDir, 'research/plan.json')` in `webEgressDecision`.

## Alternatives

- `none: readJsonObject is already imported and used in the same function`.

## Risks / Trade-offs

- Low risk: absent/corrupt plans still return `{ kind: 'deny', reason }` mentioning research plan.

## Migration Plan

- None required.
