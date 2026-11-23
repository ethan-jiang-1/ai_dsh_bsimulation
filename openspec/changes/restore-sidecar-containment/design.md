# Design

## Context

`restoreCase` reads `<archived>.json` via `readOptionalJson(file, 'archive sidecar')` in `case-ops.mjs`. Previously `readOptionalJson` called `JSON.parse(fs.readFileSync(file, 'utf8'))` directly, which followed symlinks and returned `null` for `null\n` indistinguishable from `ENOENT`, or let `[]`/`"bad"` pass through.

## Goals / Non-Goals

- Goals: check `lstatOrNull(file)` to return `null` only on absence, reject symlinks and non-regular files, and parse through `parseJsonObject` to reject non-objects.
- Non-Goals: no change to `archiveCase`, `purgeCase`, or absent-sidecar `restoreCase` fallback.

## Decisions

- Use `lstatOrNull` + `parseJsonObject` inside `readOptionalJson` (in `case-ops.mjs`).

## Alternatives

- `none: readOptionalJson is the single sidecar reader`.

## Risks / Trade-offs

- Low risk: `case-archive.mjs` is the sole caller of `readOptionalJson`.

## Migration Plan

- None required.
