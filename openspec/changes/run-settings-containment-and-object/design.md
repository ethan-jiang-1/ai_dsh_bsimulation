# Design

## Context

`readRunSettingsResult` checks `runs/_run-settings.json`. Previously it called `fs.readFileSync(file, 'utf8')` directly (following symlinks) and forwarded `JSON.parse(text)` to `normalizeRunSettings`, which silently turned `null`/`[]`/scalars into default settings.

## Goals / Non-Goals

- Goals: verify `runSetDir(workspace)` and `lstatSync(file)` (refusing symlinks and non-regular files as `settings-unreadable`, treating only `ENOENT`/`ENOTDIR` as `absent`), and parse via `parseJsonObject(text, file)`.
- Non-Goals: no changes to `POST /bizsim/run-settings` explicit overwrite of corrupt files or default settings shape.

## Decisions

- Use `lstatSync` + `parseJsonObject` in `readRunSettingsResult`.

## Alternatives

- `none: readRunSettingsResult is the single settings reader`.

## Risks / Trade-offs

- Low risk: `readRunSettings` and `resolveDeliveryLanguage` both delegate to `readRunSettingsResult`.

## Migration Plan

- None required.
