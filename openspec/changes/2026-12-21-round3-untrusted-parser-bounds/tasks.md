# Tasks

## 1. Red tests (10 cards, one independent regression each)

- [x] 1.1 BUG-928 — add `overlapping PDF bfrange ranges keep lookup linear` to `tests/lib/run/round2-parser-budgets.e2e.ts` (64k×320k shape with overlapping ranges; must finish under the existing bound).
- [x] 1.2 BUG-929 — add `unterminated PDF CMap blocks stay linear` (repeated `beginbfrange` with no closer; scaling bound).
- [x] 1.3 BUG-930 — add `a long PDF bfrange target cannot amplify decoded output past the budget` (128 MB child heap; must fail/truncate, not OOM).
- [x] 1.4 BUG-931 — add `readSessionHeader shares the zstd aggregate budget` (17k tiny frames; must reject at the shared budget).
- [x] 1.5 BUG-932 — add `a compressed frame larger than the tail window still yields its last committed lines` (205 KB compressed frame, 128 KiB window).
- [x] 1.6 BUG-933 — add `the PDF trailer scan stays linear in objects and trailer tokens` (64k objects × 32k trailers vs 10 trailers).
- [x] 1.7 BUG-934 — add `names the host keeps apart are not treated as a tar collision` to `tests/lib/run/round2-containment-residuals.spec.ts` (`i.md` + `ı.md`).
- [x] 1.8 BUG-935 — add `a real export ZIP with attachments is diagnosed` to `tests/lib/evidence/trajectory-diagnose.spec.ts`.
- [x] 1.9 BUG-936 — add `a 200+ row CSV records its truncation like XLSX` to `tests/lib/run/ingest.spec.ts`.
- [x] 1.10 BUG-937 — add `DOCX AlternateContent emits only the first understood Choice` (two `mc:Choice` branches).
- [x] 1.11 boundary: existing well-formed PDF/DOCX/CSV/session/tar samples stay green; benign controls for each new boundary.

## 2. Fixes

- [x] 2.1 BUG-928 — merge/index overlapping bfrange intervals; keep target-increment semantics.
- [x] 2.2 BUG-929 — replace the three lazy CMap block regexes with linear scanning.
- [x] 2.3 BUG-930 — budget per-lookup / total decoded CMap text; fail closed.
- [x] 2.4 BUG-931 — `readSessionHeader` shares the zstd aggregate budget.
- [x] 2.5 BUG-932 — tail window finds a valid frame start beyond the window (bounded) or correctly determines cwd.
- [x] 2.6 BUG-933 — interval index for trailer-in-stream checks.
- [x] 2.7 BUG-934 — narrow `foldArchiveCase` so host-distinct dotless ı/i are not collisions.
- [x] 2.8 BUG-935 — export ZIP cap counts log entries only (skip media/files attachments).
- [x] 2.9 BUG-936 — CSV/TSV truncation note + manifest flag like XLSX.
- [x] 2.10 BUG-937 — first understood `mc:Choice` only; Fallback only when no Choice.

## 3. Integration

- [x] 3.1 Run `pnpm test:spec`, `pnpm test:e2e`, `pnpm test:checks`, `pnpm verify:closeout`, `pnpm typecheck`, `pnpm build:pack`.
- [x] 3.2 Generate per-card reverse patches and fill `## 红绿证据`; `pnpm backlog:prove-red <card>` RED→GREEN for all 10; move cards to 已落修.
- [x] 3.3 Independent review (subagent) and archive the change + all 10 cards.

## 4. Sighting

- [x] 4.1 Real entry: the 10 permanent regressions plus the `runtime/round3-hunt/parser-bounds/poc-*.ts` PoCs exercise `bsim ingest` / gates / session readers / `diagnoseExportZip`.
- [x] 4.2 Falsifier: revert each card's fix hunk; its named regression must go red; restore.

## Delivery Record

- 外部行为: 10 张卡（BUG-928..937）修复：untrusted parser 在预算内线性完成、well-formed 输入无损。
- 影响面: `packages/bizsim-pack/src/lib/case-tar.ts`, `packages/bizsim-pack/src/lib/ingest-ooxml.ts`, `packages/bizsim-pack/src/lib/ingest-pdf.ts`, `packages/bizsim-pack/src/lib/ingest.ts`, `packages/bizsim-pack/src/lib/session-log.ts`, `packages/bizsim-pack/src/lib/trajectory-diagnose.ts`, `tests/lib/evidence/trajectory-diagnose.spec.ts`, `tests/lib/run/ingest.spec.ts`, `tests/lib/run/round2-containment-residuals.spec.ts`, `tests/lib/run/round2-parser-budgets.e2e.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: parser budget / quadratic time / output amplification / lossless text
- 选层理由: 预算/超时只能在子进程 `.e2e.ts` 里断言；其余 spec 级可测。`round2-parser-budgets.e2e.ts` 是既有 parser budget 资产的同一入口。
- 台阶: 2
- 实际跑了什么: `pnpm typecheck` PASS；`pnpm test:spec` 168 files / 1634 tests PASS；`pnpm test:e2e` 68 files / 643 tests PASS；`pnpm test:checks` 106 files / 878 tests PASS；`pnpm build:pack` OK；`pnpm verify` 32 gates PASS（`pnpm verify:closeout` exit 0）。
- 证据坐标: design.md Bug cluster 表；`tests/lib/run/round2-parser-budgets.e2e.ts` 等
- 先红检查: 10 条新永久回归修复前分别红（`runtime/round3-hunt/parser-bounds/RED-EVIDENCE.md`、`red-929-930.log` 等）；逐卡 `prove-red` RED→GREEN。
- 未执行的检查: none
- 归属文件: `packages/bizsim-pack/src/lib/case-tar.ts`, `packages/bizsim-pack/src/lib/ingest-ooxml.ts`, `packages/bizsim-pack/src/lib/ingest-pdf.ts`, `packages/bizsim-pack/src/lib/ingest.ts`, `packages/bizsim-pack/src/lib/session-log.ts`, `packages/bizsim-pack/src/lib/trajectory-diagnose.ts`, `tests/lib/evidence/trajectory-diagnose.spec.ts`, `tests/lib/run/ingest.spec.ts`, `tests/lib/run/round2-containment-residuals.spec.ts`, `tests/lib/run/round2-parser-budgets.e2e.ts`

## Deviation Register

- none: no deviation.
