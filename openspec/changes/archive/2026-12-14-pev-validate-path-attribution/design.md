# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-741 | Lead `bash` with `workdir: pev/<lane>/iter-<n>`, or `cd pev/<lane>/iter-<n> && … > VALIDATE.md` | the PEV gate passes although the Lead wrote `VALIDATE.md` | `tests/lib/gates/gates.spec.ts :: checkPev fails when Lead session mutates VALIDATE.md via bash workdir or cd into lane` |

## Context

- Deterministic software plane: `mutatingValidateToolCall` reads the Lead's v4 session log and `checkLeadValidateTampering` compares the serialized payload to `${rel}/VALIDATE.md`.
- A shell call's real target depends on the tool's `workdir` field and on any `cd` earlier in the same command; neither is part of the lane path substring.
- The host pre-execute fence already tokenizes a command (quote-aware statements, redirects, wrappers); duplicating that reader in the gate would let the two diverge.
- Checked rejected: `R-021`, `R-023` (read the DSH session log directly, fence the human-owned files); no route reopens.

## Goals / Non-Goals

- Goals:
  - One shell reader (`shellStatements`, `plainOperands`, `shellWriteTargets`) shared by the fence and the PEV gate.
  - Attribute a write by the resolved target, keep the substring check as a fast path, and record a call only when a statement actually writes a `VALIDATE.md` (so `2>/dev/null` on a read is not a write).
  - Keep the read-only matrix green.
- Non-Goals:
  - Changing the PEV verdict/identity/attempt rules, or how the session log is discovered.
  - A general shell interpreter: the reader resolves `workdir`/`cd`, redirects, and writer heads; it does not model arbitrary expansions.

## Decisions

1. **`src/lib/shell.ts` owns the tokenizer and the write-target resolution**; `src/hitl/egress.ts` imports the tokenizer instead of its private copy, so one reader serves both consumers.
2. **`shellWriteTargets(command, baseDir)` resolves against the `cd` chain**, starting from the tool's `workdir` (empty when absent). Reads contribute no target.
3. **The gate records a call when the payload shows the lane path, the existing write-shape regexes match, or a resolved target ends with `/validate.md`**; the resolved targets then match the lane by suffix and lane segment, so `workdir`/`cd` forms are attributed without the lane path appearing in the payload.
4. **`2>/dev/null` is not a write**: a redirect target only counts when it is a `VALIDATE.md`, so the BUG-586 read matrix keeps passing.

## Alternatives

- Re-run the shell in a sandbox to observe writes: rejected — the gate is deterministic and offline, and a sampler cannot cover `cd` forms.
- Loosen the substring check to split the payload on non-alphanumerics: rejected — it would attribute a read that merely mentions the lane (`cat pev/a/iter-1/VALIDATE.md`) as a write, which the BUG-586 matrix forbids.
- Keep two readers: rejected — the fence and the gate would drift.
- Promote to openspec/rejected/: no (R-021/R-023 already own session-log provenance and the human-owned write fence)

## Risks / Trade-offs

- A writer head this file does not model (`tar -x` into a lane) resolves no target; the payload substring path still catches the direct form, and the class is a card if a probe shows it.
- `workdir` is resolved lexically; a `..` segment is normalized by the POSIX join only when the string is compared (`/{2,}` collapse), which is enough for the lane-suffix match.

## Migration Plan

none: no artifact or state changes; only the attribution input.

## Open Questions

none
