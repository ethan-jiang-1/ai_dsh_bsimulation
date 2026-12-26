# Design

## Context

- Touched plane: repository-side closeout/review tooling only (`tools/`, `checks/`, `probes/e2e/`, tests, docs); zero product behavior or `vendor/dsh/` changes. `skip_specs: true`, no spec delta.
- Checked rejected: `R-061`, `R-053`
  - R-061: no hand-copied derivable fields in the review packet — Attention/Dropped come from existing structured fields (`未执行的检查`, `失败类`, Deviation Register, `删除项`, `Change Focus.not in scope`), and no new ledger is added.
  - R-053: lane evidence now reads the content-addressed receipt for the current `codeDigest` instead of trusting prose; receipts remain byte/digest keyed.

## Goals / Non-Goals

- Goals: bind review to the reviewed code; render structured Attention/Dropped; bind page evidence to UI-only bytes so docs/archive commits don't invalidate it; make closeout lane evidence receipt-bound; add a mechanical `research:archive` command.
- Non-Goals: no `review_note` format change, no new ledger/gate, no research judgement, no eval/team test-debt work, no product/spec surface changes.

## Decisions

1. **Review binding lives in `openspec/changes/<id>/review-binding.json`, enforced on a shared closeout path.** `--review-packet` writes `{version:1, changeId, codeDigest, committedCodeDigest, recordedAt}` through `tools/openspec/review-binding.ts`. That module is imported by `closeout()` in `tools/openspec/archive-change.ts` (so both `pnpm closeout -- --apply` and `pnpm openspec:archive` check every active change, intermediate ones included) and also called early by `applyCloseout` for a fast dry-run failure. Mismatch with `computeCloseoutDigests(root).codeDigest` throws `review expired: ... re-run --review-packet <change> and re-review before archiving`. If a record exists but the current digest cannot be computed, it returns an error (fail closed). The binding is not a verification cache: CI and `--no-cache` never bypass it. A change whose `.openspec.yaml` has `created >= 2026-12-27` (constant `REVIEW_BINDING_REQUIRED_SINCE`) requires a binding; a missing record or digest on such a change is an error naming `--review-packet` and re-review. Older changes (and legacy metadata without `created`) remain grandfathered. `--isolated` compares `committedCodeDigest` against `computeCloseoutDigests(root, {includeUntracked:false})` so a foreign untracked file cannot expire it. `review_note` is untouched.
2. **Packet structure is derived, never hand-copied.** `renderReviewPacket` adds `## Attention` from Delivery Record `未执行的检查`/`失败类`, Deviation Register entries, Guard Decision Table presence, and open tasks; `## Dropped` from `删除项` and `Change Focus.not in scope`; `## Review Binding` states the full codeDigest, committed digest, and machine-record path. `buildReviewBinding` runs at packet production; rendering alone is read-only.
3. **Page evidence v3 binds client-visible bytes only.** `computePageUiDigest(root)` hashes the client source tree (TS/TSX/CSS, excluding docs such as `*.md`), `locale/`, `icon.svg`, and the files matched by the `tsconfig.client.json` `include` globs — which adds the client-imported `src/shared/**/*.ts` runtime modules; a fixed shared glob is unioned in as a fallback. `pageUiDigestFiles` exposes that derived set. The probe stores the digest at `source.uiDigest`; `pageEvidenceProblems` requires a 64-hex digest for v3 and compares it only when the caller supplies the current digest. v2 records stay readable (grandfathered) and keep the old source-commit equality check; v3 relies on the UI digest, so a docs/archive commit that moves HEAD no longer invalidates the record. `checks/release/page-evidence.ts` CLI and `handoffReport` pass the current digest.
4. **Lane evidence is content-addressed.** `closeoutLaneEvidenceErrors(tasks, {root, env, noCache})` keeps the `影响面` shipped-code scope and the checked-boxes precondition, then reads the receipt for the current `codeDigest` through `readReceipt` and `receiptCommandKeys`. `test:spec` + `test:e2e` (or `test`/`test:coverage`) satisfy it; `verify:closeout` records those lanes as its routed commands. The lookup intentionally ignores the docs/prose digest part because `--apply` edits `tasks.md` after the lane run. Missing receipt names the required lanes and the rerun command; CI/`--no-cache` skips the check; no `tasks.md` prose regex remains.
5. **Research archive is mechanical.** `tools/backlog/research-archive.ts` resolves an exact `<date>-<slug>` directory or a unique `<slug>` suffix, runs `git mv` into `_backlog/_archive/research/<slug>/` (name unchanged), fills `> 归档：YYYY-MM-DD` (keeping an existing valid date on re-run), removes the live index row, adds one archive row (materials/questions/consumers/date), and rewrites relative Markdown links in the moved thread from their old base to the new base. New rows go to an archive-index `## 新归档（N）` table; heading counts and idempotent re-runs are either repaired or no-ops. `--dry-run` reports the intended changes without writing. It errors on unknown/ambiguous slugs, both-location duplicates, or invalid dates.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `reviewBindingErrors` | no record before 2026-12-27 -> accept (grandfather); created on/after -> missing-binding error | malformed JSON/version/changeId/digest -> actionable error | old change without record/digest -> accept; record with digest always compared; `--isolated` uses committed digest | matching current codeDigest -> accept | CI/`--no-cache` do NOT skip; current digest uncomputable with a record -> error | re-run review-packet refreshes digest; re-apply/re-archive passes |
| `closeoutLaneEvidenceErrors` | shipped-code checked record with no receipt -> error naming lanes | missing/malformed receipt -> error, never falls back to prose | docs/tools-only impact -> exempt; v2-style prose without receipt -> error | receipt for current codeDigest has both lanes or `test` -> accept | CI/`--no-cache` -> skip; repo root required | run `pnpm verify:closeout` then retry |
| `pageEvidenceProblems` UI digest | v3 digest required; no current digest option -> skip compare | non-64-hex digest -> error | v2 record without digest -> accepted with old commit binding | v3 digest match -> accept | docs commit (HEAD moved, digest same) -> accept; client change -> error | rerun `pnpm test:page:dsh`; review-packet not involved |
| `computePageUiDigest` | empty/missing path -> hash of present files | unreadable file -> `null` | n/a | client TS/TSX/CSS + tsconfig include shared TS + locale + icon -> digest | docs/archive/openspec excluded | deterministic |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `closeoutLaneEvidenceErrors` | receipt path is the fixed `runtime/cache/closeout-receipts/<codeDigest>.json`; `readReceipt` validates `codeDigest` inside the file, a symlink cannot rename the slot | read/parse failure -> `null` -> named missing-receipt error |
| `reviewBindingErrors` | read from the fixed change path; content must still carry the same changeId and valid 64-hex digest | read failure -> actionable "could not be read" error |
| `pageEvidenceProblems` | digest is computed from repo-relative paths; symlinked inputs are read as bytes | `computePageUiDigest` returning `null` leaves the compare skipped by design (caller already fails closed on record shape) |

## Alternatives

- Put the digest in free-text `review_note`: rejected because the natural-language format stays unchanged and prose is not machine-checkable.
- A new runtime ledger for review digests: rejected — no second tracker; the change-local JSON travels and archives with the change.
- Keep `source.commit === HEAD`: rejected — every docs/archive commit would expire page evidence.
- Keep substring checks in `实际跑了什么`: rejected — it cannot prove the lane ran on the current tree; receipts already exist.
- Add a new gate for review expiry: rejected — extend the existing closeout path and lane gate.
- Honor CI/`--no-cache` for review binding: rejected — binding is evidence, not a verification cache; a stale post-review tree must fail every archive path.
- Grandfather a missing binding for every change: rejected — new changes would silently skip the guard; the `.openspec.yaml` `created` cutoff keeps genuinely old changes valid.
- Promote to openspec/rejected/: no (local mechanism choices under R-061/R-053; no new durable rejected route)

## Risks / Trade-offs

- Writing `review-binding.json` changes `docsDigest`, so the first `--apply` after the packet may miss docs-keyed receipts and re-run the scoped lanes; codeDigest stays stable and the later closeout is the single scoped pass.
- Lane evidence ignores the prose-digest prefix; deliberate because invoking `--apply` rewrites `tasks.md` after the lane run. Only receipts for the exact `codeDigest` count.
- UI digest covers the client build inputs (client sources, locale, icon, and the client-imported shared TS via the tsconfig include globs), not server code; new UI roots must be added to `PAGE_EVIDENCE_UI_PATHS`.
- `research:archive` cannot choose an editorial archive-index section; it uses a neutral `新归档` table which a human can relocate later.

## Migration Plan

none — no persisted schema/product profile moves. New review packets write v3 records; existing changes without `review-binding.json` and existing page-evidence v2 records remain readable (grandfathered).

## Review

- subagent:review-closeout-binding-1, 2026-12-27: round 1 CHANGES REQUESTED (cache bypass, alternate archive path, shared TS digest, missing-binding cutoff); round 2 VERDICT: APPROVED after fixes in 9cfe58ae.
