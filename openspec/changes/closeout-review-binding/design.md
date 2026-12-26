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

1. **Review binding lives in `openspec/changes/<id>/review-binding.json`.** `--review-packet` writes `{version:1, changeId, codeDigest, committedCodeDigest, recordedAt}` via `writeReviewBinding`/`buildReviewBinding` in `tools/openspec/closeout.ts`. `--apply` calls `reviewBindingErrors`: mismatch with `computeCloseoutDigests(root).codeDigest` throws `review expired: ... Re-run pnpm closeout -- --review-packet <change> and re-review before --apply`. Missing record or missing digest = grandfather (accept). `--isolated` compares `committedCodeDigest` against `computeCloseoutDigests(root, {includeUntracked:false})` so a foreign untracked file cannot expire it. CI/`--no-cache` skip digest comparison because receipts/digests may be bypassed. `review_note` is untouched.
2. **Packet structure is derived, never hand-copied.** `renderReviewPacket` adds `## Attention` from Delivery Record `未执行的检查`/`失败类`, Deviation Register entries, Guard Decision Table presence, and open tasks; `## Dropped` from `删除项` and `Change Focus.not in scope`; `## Review Binding` states the full codeDigest, committed digest, and machine-record path. `buildReviewBinding` runs at packet production; rendering alone is read-only.
3. **Page evidence v3 binds UI bytes only.** `computePageUiDigest(root)` hashes `packages/bizsim-pack/src/client/**` (excluding `*.md`), `packages/bizsim-pack/locale/**`, and `icon.svg`; the probe stores it at `source.uiDigest`. `pageEvidenceProblems` requires a 64-hex digest for v3 and compares it only when the caller supplies the current digest. v2 records stay readable (grandfathered) and keep the old source-commit equality check; v3 relies on the UI digest, so a docs/archive commit that moves HEAD no longer invalidates the record. `checks/release/page-evidence.ts` CLI and `handoffReport` pass the current digest.
4. **Lane evidence is content-addressed.** `closeoutLaneEvidenceErrors(tasks, {root, env, noCache})` keeps the `影响面` shipped-code scope and the checked-boxes precondition, then reads the receipt for the current `codeDigest` through `readReceipt` and `receiptCommandKeys`. `test:spec` + `test:e2e` (or `test`/`test:coverage`) satisfy it; `verify:closeout` records those lanes as its routed commands. The lookup intentionally ignores the docs/prose digest part because `--apply` edits `tasks.md` after the lane run. Missing receipt names the required lanes and the rerun command; CI/`--no-cache` skips the check; no `tasks.md` prose regex remains.
5. **Research archive is mechanical.** `tools/backlog/research-archive.ts` resolves an exact `<date>-<slug>` directory or a unique `<slug>` suffix, runs `git mv` into `_backlog/_archive/research/<slug>/` (name unchanged), fills `> 归档：YYYY-MM-DD` (keeping an existing valid date on re-run), removes the live index row, adds one archive row (materials/questions/consumers/date), and rewrites relative Markdown links in the moved thread from their old base to the new base. New rows go to an archive-index `## 新归档（N）` table; heading counts and idempotent re-runs are either repaired or no-ops. `--dry-run` reports the intended changes without writing. It errors on unknown/ambiguous slugs, both-location duplicates, or invalid dates.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `reviewBindingErrors` | no record -> accept (grandfather) | malformed JSON/version/changeId/digest -> actionable error | record without digest -> accept; `--isolated` uses committed digest | matching current codeDigest -> accept | CI/`--no-cache` -> skip; working vs isolated scope both covered | re-run review-packet refreshes digest; re-apply passes |
| `closeoutLaneEvidenceErrors` | shipped-code checked record with no receipt -> error naming lanes | missing/malformed receipt -> error, never falls back to prose | docs/tools-only impact -> exempt; v2-style prose without receipt -> error | receipt for current codeDigest has both lanes or `test` -> accept | CI/`--no-cache` -> skip; repo root required | run `pnpm verify:closeout` then retry |
| `pageEvidenceProblems` UI digest | v3 digest required; no current digest option -> skip compare | non-64-hex digest -> error | v2 record without digest -> accepted with old commit binding | v3 digest match -> accept | docs commit (HEAD moved, digest same) -> accept; client change -> error | rerun `pnpm test:page:dsh`; review-packet not involved |
| `computePageUiDigest` | empty/missing path -> hash of present files | unreadable file -> `null` | n/a | client TS/TSX/CSS, locale, icon -> digest | docs/archive/openspec excluded | deterministic |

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
- Promote to openspec/rejected/: no (local mechanism choices under R-061/R-053; no new durable rejected route)

## Risks / Trade-offs

- Writing `review-binding.json` changes `docsDigest`, so the first `--apply` after the packet may miss docs-keyed receipts and re-run the scoped lanes; codeDigest stays stable and the later closeout is the single scoped pass.
- Lane evidence ignores the prose-digest prefix; deliberate because invoking `--apply` rewrites `tasks.md` after the lane run. Only receipts for the exact `codeDigest` count.
- UI digest intentionally covers client sources/locale/icon, not shared types or server code; a UI change through shared imports is still caught when the client file changes. New UI roots must be added to `PAGE_EVIDENCE_UI_PATHS`.
- `research:archive` cannot choose an editorial archive-index section; it uses a neutral `新归档` table which a human can relocate later.

## Migration Plan

none — no persisted schema/product profile moves. New review packets write v3 records; existing changes without `review-binding.json` and existing page-evidence v2 records remain readable (grandfathered).
