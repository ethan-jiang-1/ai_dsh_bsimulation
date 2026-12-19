# Design

## Context

- Checked rejected: R-045 (no global Cases scan), R-024/R-025 (contained I/O and no raw errors), R-019; no new rejected route.
- This change repairs the route input/refusal boundary; projection truth and takeover rollback are separate changes.

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-830 | `?run=/tmp/foo%00bar`, `/bizsim/final?run=a%00b`, accept-pack body NUL, cases batch NUL path | three handlers throw `ERR_INVALID_ARG_VALUE`; batch leaks Node text | `tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts` :: cockpit read routes refuse NUL path inputs with coded responses |
| BUG-836 | invalid `## Heading` question, default-workspace subdir, EACCES workspace in cases batch, directory VALIDATE in projection, relative `?run=runs` | leftover runs/.gitignore; false subdir; whole batch 400; absolute runDir leak; run-set-as-workspace | `tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts` :: route input refusals leave no partial writes, batch degradation is per workspace, and projection errors are relative |

## Goals / Non-Goals

- Goal: every route path input is validated before fs access; batch degradation is per-workspace; createCase validation precedes mutations; default-workspace subdirs are recognized; error strings are run-relative.
- Non-Goal: projection state semantics, takeover transaction, new API errors beyond existing coded pattern.

## Decisions

1. **NUL refusal (`BUG-830`)**: projection/final check `run` before `runSetRefusal`/`runFrom`; accept-pack checks `rawRun`; cases batch rejects any NUL path with `invalid-path`; all return `{error,code}` so no raw Node exception text reaches clients.
2. **Relative run (`BUG-836`)**: `runSetRefusal` only treats absolute directories as workspace-shaped, so relative `run=runs` follows `runFrom` → 404 `not-a-run` rather than `run-set-as-workspace` with workspace ".".
3. **Batch degradation (`BUG-836`)**: `readCases` catches EACCES/EPERM/EIO per workspace and returns `{isWorkspace:true,runs:[],error:'runs directory is unreadable'}` without a `code`.
4. **Relative errors (`BUG-836`)**: `selectLatestPevLane` reports `${label}/${iter}/VALIDATE.md` instead of an absolute `path.join` target.
5. **Pre-write validation (`BUG-836`)**: export `validateRunMdQuestion(question,runType)` from `lib/init.ts` and use it in `createCase` before `ensureRunsDir`; `initRun` reuses the same helper.
6. **Default-workspace subtree (`BUG-836`)**: `isDocumentsDefaultWorkspace` walks ancestors looking for `deepseek-harness/default-workspace`, so descendants are recognized.

## Alternatives

- Promote to openspec/rejected/: no (restores existing route/case-contained requirements)
- Alternative not chosen: aggregate all workspace errors into one 400 response; the public cases contract explicitly requires per-workspace rows.

## Risks / Trade-offs

- Treating any NUL as client error (400) rather than per-row workspace error is consistent with malformed payload; no fs is touched.
- Ancestor walk for default workspace classifies deeper files as DSH default-workspace; this is the intended protected subtree.

## Migration Plan

none
