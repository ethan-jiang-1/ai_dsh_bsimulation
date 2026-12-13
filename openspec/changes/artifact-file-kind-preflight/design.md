# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-744 | `panel/RUBRIC.md` (or `PANEL.md`) swapped for a directory | the panel gate passes, or the failure prints the host absolute path | `tests/lib/gates/artifact-gates.spec.ts :: directory-swapped panel/RUBRIC.md fails panel gate and caseFiles.read reports relative artifact path without leaking host absolute path` |
| BUG-745 | `deliverables/FINAL.md` or `assessment/ASSESSMENT.md` swapped for a directory before `bsim brief --write` | FINAL is skipped and the other two commit; ASSESSMENT leaks the host path after the preflight | `tests/cli/commands.spec.ts :: bsim brief --write preflight rejects directory-swapped deliverables/FINAL.md and assessment/ASSESSMENT.md atomically` |

## Context

- Deterministic software plane: `caseFiles` (`src/lib/read.ts`) is the contained case-I/O channel; `kind()` already exists but gates still asked `exists()`.
- `caseFiles.read` threw `${target}: is …` where `target` was whatever the caller passed (usually `path.join(runDir, rel)`), so the failure carried the host path.
- `brief-render.targetProblem` prechecked `existsSync` + `accessSync(W_OK)`: a directory satisfies both. `writeBrief` treated `finalFile().isFile === false` as "absent", skipping a swapped `FINAL.md`.
- Checked rejected: `R-024`, `R-025` (contained I/O, typed read results); no route reopens.

## Goals / Non-Goals

- Goals:
  - One regular-file preflight (`requireFile`) returning a run-relative diagnostic, used by the panel gate and the brief writer.
  - Every gate read guarded by `kind() === 'file'`, so a swapped artifact is reported once and never dereferenced.
  - The brief writer's preflight covers all three documents, including a present-but-not-regular `FINAL.md`.
- Non-Goals:
  - Changing what the panel grades, the brief's atomic staging, or symlink containment.
  - Adding a new gate or a new artifact.

## Decisions

1. **`requireFile(target)` on `caseFiles`** computes the run-relative `shown` once and maps `kind()` to the sentence; `is missing` keeps its existing wording so the missing-artifact contract is untouched.
2. **`caseFiles.read` uses the same run-relative `shown`** in its wrong-kind diagnostic, so a caller passing an absolute path can no longer leak it.
3. **`checkPanel` asks `requireFile` for the three required files and `kind()` before every read**; the report is read only when it is a file, so a directory yields one diagnostic instead of a throw.
4. **`targetProblem` calls `requireFile` before the writability probe**, and `writeBrief` returns a preflight error for a present non-regular `FINAL.md` instead of skipping it.
5. **The two regressions run at the seams the cards name**: `runGate('panel')` over real artifacts and the real `brief` handler in-process.

## Alternatives

- Teach each gate its own `stat().isFile()` check: rejected — that is the duplicated obligation the fix deletes.
- Keep the absolute path in `read`'s diagnostic and strip it at each gate: rejected — the leak would recur at the next caller.
- Treat a swapped `FINAL.md` as absent and continue: rejected — it hides a broken case state and commits a partial set.
- Promote to openspec/rejected/: no (R-024/R-025 already own contained case I/O and typed read results)

## Risks / Trade-offs

- A diagnostic that used to print an absolute path now prints `panel/PANEL.md`; logs that grepped the absolute form change shape, and the contract explicitly wants the relative form.
- A brief whose `deliverables/FINAL.md` is a directory now fails `--write` until the entry is repaired; that is the intended fail-closed direction.

## Migration Plan

none: no artifact or state shape changes; only the kind check and the diagnostic text.

## Open Questions

none
