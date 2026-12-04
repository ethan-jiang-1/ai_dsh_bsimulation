# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-514 | `write`/`edit`/`str_replace_editor` targeting `human/ANSWERS.json` via `tools/pre-execute` | Returns `null`, allowing agent to write `operatorSupplied: true` before calling `ask_user_question` | `tests/hitl/hitl.spec.mjs :: tools/pre-execute blocks Lead writes and str_replace_editor mutations to human/ANSWERS.json while allowing reads` |
| BUG-488 | `selected: ['OptA', 123]` / `['OptA', 'OptA']` or `question.options: [null]` | Filters out `123`, allows duplicates, or crashes with `TypeError` on `null.label` | `tests/hitl/hitl.spec.mjs :: readOperatorAnswerBatch rejects non-string selections, duplicates, and malformed question options` |

## Context

`packages/bizsim-pack/src/hitl/answers.mjs` is the sole headless HITL reader and is invoked on `user-questions/request` in `packages/bizsim-pack/src/index.js`. `tools/pre-execute` in `src/index.js` intercepts tool calls for sessions bound to a run directory.

## Goals / Non-Goals

- **Goals**: Prevent agent writes (file tools, `str_replace_editor` non-`view`, and shell mutations) to `<runDir>/human/ANSWERS.json`; fail closed (`null`) on malformed `selected` arrays or malformed `question.options`.
- **Non-Goals**: Do not block `str_replace_editor` with `command === 'view'` or operator-created `ANSWERS.json`.

## Decisions

1. **Reuse `WRITE_TOOLS`, `SHELL_TOOLS`, `argPathOf`, and `argCommandOf` from `host/trace-log.mjs`**: Avoids duplicating DSH tool-name sets and argument extractors between pre-execute blocking and post-execute telemetry.
2. **Canonicalize paths via `canonicalPath(path.resolve(runDir, target))`**: Ensures relative paths (`human/ANSWERS.json`), `./human/ANSWERS.json`, and symlink aliases inside `runDir` match accurately while normal writes (`work/notes.md`) are untouched.

## Alternatives

- Blocking `ANSWERS.json` writes only via post-hoc `trace-log` smells: rejected because the forged file would already take effect on the very next `ask_user_question` call.

## Risks / Trade-offs

- None; agents must never modify `human/ANSWERS.json`.

## Migration Plan

none
