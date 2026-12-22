# Design

## Context

- Touched plane: deterministic software plane (repository closeout orchestration, OpenSpec schema seams, and review workflow docs; zero shipped pack or model-visible changes).
- Note: this change touches `checks/gates/openspec.ts`, so it uses `seam: gate` and requires independent `subagent:<id>` review.
- Checked rejected: R-049, R-050, R-051, R-055, R-058 (repo domain via `pnpm openspec:rejected --domain repo`). R-050 forbids closing bugs without per-card `prove-red` RED→GREEN evidence; carried bug closing refuses generic primary notes. R-051 keeps `tools/openspec/closeout.ts` on the `operate` surface (no new judge gate logic). R-055 keeps telemetry in registered `runtime/reports/closeout/history.jsonl`.

## Goals / Non-Goals

- Goals:
  - Add non-guarded `tooling` and `docs` seams without loosening guarded-path enforcement (`CHARTER.md`, `checks/gates/**`, product `gate|protocol|state`).
  - Close `已落修` carried bug cards strictly with per-card `prove-red` RED→GREEN evidence.
  - Provide one idempotent `pnpm closeout` CLI (`--status`, `--sync-record`, `--review-packet`, `--apply`) reusing `lane-router.ts`, `closeout-receipt.ts`, `extractChangeDirFacts`, and `archive-change.ts`.
  - Document `Checkpoint Commit -> Review (--review-packet) -> single scoped closeout -> atomic Archive`.
- Non-Goals:
  - No edits to `vendor/dsh/` or `packages/bizsim-pack/`.
  - No relaxation of `GUARDED_REVIEW_SEAMS` or `isGuardedChangePath`.
  - No automatic overwrite of human-authored Delivery Record judgment fields.

## Decisions

1. **Seam refinement**: Add `'tooling'` and `'docs'` to `SEAMS` in `checks/gates/openspec.ts` and `openspec/schemas/bizsim/templates/proposal.md`. Leave `DESIGN_REJECTED_SEAMS`, `GUARDED_REVIEW_SEAMS` (`gate|protocol|state`), and `isGuardedChangePath` (`CHARTER.md`, `checks/gates*`) untouched so any guarded seam or file still requires `review: user` or `reviewer: subagent:<id>`.
2. **Carried bug cards (`tools/openspec/archive-change.ts`)**: `carriedCards(root, changeId, primaryIssue)` collects deduplicated non-archived cards from `_backlog/issues/` (`map.carriedBy`), `_backlog/bugs/` (`fm.fix`/`header.fix`), and `proposal.md#Decomposition.carried_issues` (excluding `primaryIssue`). Bug cards close only when `status === '已落修'` (target `已修`), using `carriedNotes[id]` or a per-card note extracted from the bug card's own `review_note` / `## 红绿证据` section that satisfies `/backlog:prove-red/i` + `\bRED\b` + `\bGREEN\b`; otherwise the bug card is skipped with a clear stderr warning instead of writing the primary card's generic `note` (`R-050`).
3. **Single closeout orchestrator (`tools/openspec/closeout.ts`)**:
   - Reuses `extractChangeDirFacts` / `resolveChangeModifiedFiles` (`tools/backlog/card.ts`), `selectCloseoutPlan` (`tools/dev/lane-router.ts`), `computeCloseoutDigests` / `hasCommandReceipt` / `isCacheBypassed` / `runPlanWithReceipts` (`tools/dev/closeout-receipt.ts`), and `closeout` / `isolatedWorktreeName` (`tools/openspec/archive-change.ts`).
   - `--status`: prints metadata, seam/guarded verdict, primary/carried cards, routed commands + receipt hit/miss/bypass, and open task count.
   - `--sync-record`: updates only machine-derivable fields (`影响面`, `归属文件`, `实际跑了什么` only from verified receipts or when empty/`pending`, `未执行的检查`) inside `tasks.md#Delivery Record`, leaving all judgment fields and `## Deviation Register` intact.
   - `--review-packet [--out <path>]`: renders a compact blocker-only Markdown packet with metadata, guarded verdict, `git diff --stat`, routed plan + receipt state, proposal assertions, design Guard Decision Table, and checklist.
   - `--apply`: runs uncached routed commands via `runPlanWithReceipts`, syncs record, runs doc-map guard (reusing receipt unless bypassed) + `closeout(...)` + `checkOpenSpec(root)`, and always appends one telemetry JSONL row to `runtime/reports/closeout/history.jsonl`. `--dry-run` prints the plan with zero mutations or telemetry writes.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `tooling`/`docs` seam review gate | missing seam keeps path-based check | unknown seam rejected by `checks/gates/openspec.ts` | legacy `gate`/`protocol`/`state` stay guarded | `tooling`/`docs` allow `skipped` ONLY when no guarded path is touched | stateless per change directory | adding `CHARTER.md` or `checks/gates/` immediately re-triggers independent review |
| `carriedCards` bug R-050 guard | no carried bug cards is no-op | non-`已落修` bug skipped cleanly | bug lacking `backlog:prove-red`+`RED`+`GREEN` skipped (never inherits primary note) | per-card `carriedNotes` or bug's own `## 红绿证据` closes as `已修` | deterministic per card file | adding real `prove-red` evidence allows clean close on retry |
| `syncDeliveryRecord` | missing `## Delivery Record` returns `updated: false` | missing receipts never fabricate `实际跑了什么` | preserves non-pending manual `实际跑了什么` | writes exact diff files + verified receipt commands | idempotent across reruns | safe to re-run after fixing tests or edits |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `closeout.ts` | relies on `resolveChangeModifiedFiles` and `computeCloseoutDigests` (which uses `lstatSync`) | git failure falls back safely to `null` / `full` route, never fakes receipts or skips review |

## Alternatives

- Allowing carried bug cards to inherit the primary card's `review_note`: rejected under `R-050` because batch generic notes hide whether each bug actually proved RED→GREEN.
- Overwriting all Delivery Record fields in `--sync-record`: rejected because human/agent judgment fields (`失败类`, `选层理由`, `证据坐标`, `先红检查`, `Deviation Register`) cannot be derived from git diff alone.
- Promote to openspec/rejected/: no (Wave 4 promotes `R-061` covering the complete closeout discipline)

## Risks / Trade-offs

- `openspec/AGENTS.md` is capped at 60 non-empty lines; edits must replace/tighten wording rather than appending verbose paragraphs.
- Running `syncDeliveryRecord` before `archive-change.ts` modifies `tasks.md` (which shifts `docsDigest` for `doc-maps`); `archive-change.ts` therefore checks `doc-maps` against the synced tree so the archived record stays honest.

## Migration Plan

none
