# Design

## Context

`checkLaneHeaders` in `packages/bizsim-pack/src/lib/gates/pev.mjs` compares parsed `headerValue(text, key)` against exact strings (`String(iteration)` and 64-hex digest). `PLAN.template.md` surrounded `<n>` and `<64-hex>` with backticks, whereas `VALIDATE.template.md` and `PEV-C/PLAN.template.md` did not. Separately, `checkValidatorEvidence` verified validator child existence and `validated_by`, but never audited the linked Lead session log for direct writes to `${rel}/VALIDATE.md`.

## Goals / Non-Goals

- **Goals**:
  - Align `pev/a/PLAN.template.md` headers directly with `checkLaneHeaders`.
  - Detect direct Lead writes/edits/mutating shell commands targeting `${rel}/VALIDATE.md` via `forEachSessionEvent` on `describeSessionLookup(state.session_id).log` while leaving read-only inspection (`read_file`, `cat`, `head`, `bsim check`) untouched.
  - Keep `pev.mjs` well within `complexity-budget.json` using small helper functions (`toolCallWritesValidate`, `isMutatingShellValidate`, `checkLeadValidateTampering`).
- **Non-Goals**:
  - Blocking Lead writes to `PLAN.md`, `EXECUTE.md`, or `DISPOSITION.md`, or changing child session creation.

## Decisions

1. **Stream Lead events via `forEachSessionEvent`**: Reuse `describeSessionLookup` + `forEachSessionEvent` from `session-log.mjs` to scan Lead `tool/call` events without buffering huge logs. Check `write_file`/`edit_file`/`replace_file_content`/`multi_replace_file_content`/`patch` path fields for `${rel}/VALIDATE.md`, and inspect shell commands referencing `${rel}/VALIDATE.md` (or `VALIDATE.md` in a matching `pev/` iter path) for mutation verbs/redirects (`>`, `>>`, `tee`, `sed -i`, `python`, `perl`, `node `, `mv `, `cp `, `rm `).
2. **Preserve read-only Lead inspection**: `read_file` or read-only inspection commands never flag tampering.

## Alternatives

- File-system mtime/uid attribution between Lead and validator: rejected because both processes run under the same OS user in the workspace; session log tool attribution is portable and auditable.

## Risks / Trade-offs

- Heuristic shell command inspection only triggers when both the target `VALIDATE.md` iter path (e.g. `pev/a/iter-1/VALIDATE.md`) and a mutation operator appear in the Lead tool call, avoiding false positives on benign commands.

## Migration Plan

- No run schema migration needed.
