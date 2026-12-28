# Design

## Context

- Touched DSH plugin plane: deterministic software plane only (`packages/bizsim-pack/src/lib/brief-render.ts`, `packages/bizsim-pack/src/lib/brief-crosscheck.ts`). Zero `vendor/dsh/`, preset/skill, or client bundle changes.
- Checked rejected: R-024 (all case reads and writes stay contained via `caseFiles` and `writeTransaction`), R-028 (historical/terminal cases are never mutated silently), R-034 (`DECISION.json` stays the sole brief source and `decision-brief/1` is enforced on write/sync).

## Goals / Non-Goals

- Goals:
  - Refuse `writeBrief` on `closed`, `blocked`, `superseded`, `accepted_working_view`, and `closed_unpublished` runs before touching disk, returning structured errors even if `readState` throws.
  - Refuse `syncBriefFacts` on the same terminal/blocked set and whenever `raw.schema !== BRIEF_SCHEMA` (`'decision-brief/1'`).
  - Keep `tests/helpers/bundle/final.ts` `syncEvidenceHeaders` aligned with open non-blocked runs.
- Non-Goals:
  - Changing `syncFinalSections` (already uses the exact five-condition guard).
  - Changing read-only brief parsing/validation on open runs (`brief-core.ts` / `gates/brief.ts`).

## Decisions

1. **Terminal/blocked guard in `writeBrief` (`brief-render.ts`)**: wrap `readState(runDir)` in `try/catch` returning `{ ok: false, errors: ['state: ...'] }` on error, and return `{ ok: false, errors: ['cannot write brief on <phase> (<status>) run'] }` when `state.phase === 'closed' || state.status === 'blocked' || state.status === 'superseded' || state.status === 'accepted_working_view' || state.status === 'closed_unpublished'`.
2. **Terminal/blocked + schema guard in `syncBriefFacts` (`brief-crosscheck.ts`)**: import `BRIEF_SCHEMA` from `./brief-core.ts`; expand the existing `phase === 'closed' || status === 'superseded'` check to include `'blocked'`, `'accepted_working_view'`, and `'closed_unpublished'`; immediately after `if (!raw)`, refuse `raw.schema !== BRIEF_SCHEMA` with a named error before cloning or writing `DECISION.json`.
3. **Test helper alignment (`tests/helpers/bundle/final.ts`)**: run `writeBrief(runDir)` inside the same open non-blocked guard as `syncBriefFacts(runDir)` inside `syncEvidenceHeaders`.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `writeBrief` terminal/blocked guard | open active `v9+` run renders normally | corrupt `state.json` returns `state: ...` error data | `v8` rejected as `brief-legacy`; `v11` closed/blocked refused zero-write | `closed`/`blocked`/`superseded`/`accepted_working_view`/`closed_unpublished` refused before writes | session-independent under case lock | files stay byte-identical |
| `syncBriefFacts` terminal/blocked guard | open active `v9+` run syncs objective facts | corrupt `state.json` returns `state: ...` error data | `v8` refused (`requires v9+`) | `blocked`/`closed`/`superseded`/`accepted_working_view`/`closed_unpublished` refused zero-write | session-independent under case lock | `DECISION.json` stays byte-identical |
| `syncBriefFacts` schema guard | missing `schema` field refused naming `decision-brief/1` | non-string `schema` refused naming `decision-brief/1` | `decision-brief/2` refused zero-write | `decision-brief/1` allowed | session-independent | `DECISION.json` stays byte-identical |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `writeBrief` / `syncBriefFacts` | existing `assertContainedPath(..., { rejectSymlinks: true })` and `writeTransaction` stay intact | `readBrief` and `readState` errors caught and returned as `{ ok: false, errors }` |

## Alternatives

- Allow `writeBrief` on `blocked` runs while only blocking `closed`/`superseded`: rejected — diverges from `syncFinalSections` and risks rewriting deliverables while a run awaits human `block_disposition`.
- Auto-fill missing `raw.schema` in `syncBriefFacts`: rejected — violates `R-028` and `R-034` explicit schema governance.
- Promote to openspec/rejected/: no (local write-entry terminal and schema guards)

## Risks / Trade-offs

- None observed for open runs; tests that used `syncEvidenceHeaders` on terminal/blocked fixtures are guarded in `tests/helpers/bundle/final.ts`.

## Migration Plan

none — zero historical runs are modified on disk.
