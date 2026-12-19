# Tasks

## 1. Canonical containment and archive integrity red→green

- [x] 1.1 Add named containment regressions in `tests/lib/run/round1-untrusted-input-containment.e2e.ts` for BUG-821/822/829 before fixes.
- [x] 1.2 Fix `assertContainedPath` canonical target, `importCase` mode/log sanitization, safe restore leaf derivation and NFC-normalized tar duplicate detection.
- [x] 1.3 Keep case read/import/restore and tar legal-input suites green while adding the three regressions.

## 2. Sighting

- [x] 2.1 Real entry: `caseFiles.read/list('jump/../../outside-secret.txt')`, `importCase(evil.tar)`, tampered `restoreCase(archived)` and `readTar(nfd.tar)` were reproduced in isolated temp dirs.
- [x] 2.2 Falsifier: restoring the lexical `target` return, imported 0o755/session extraction, pre-fix restore basename logic or raw lower-case tar key makes the matching named regression red.

## Delivery Record

- 外部行为: case boundary reads/listings stay canonical; imported archives cannot carry executable permission or DSH session logs; restore stays in the workspace; NFC/NFD tar duplicates are rejected.
- 影响面: `packages/bizsim-pack/src/lib/paths.ts`, `packages/bizsim-pack/src/lib/case-export.ts`, `packages/bizsim-pack/src/lib/case-archive.ts`, `packages/bizsim-pack/src/lib/case-tar.ts`, `packages/bizsim-pack/src/lib/ingest-ooxml.ts`, `packages/bizsim-pack/src/lib/ingest-pdf.ts`, `packages/bizsim-pack/src/lib/ingest.ts`, `packages/bizsim-pack/src/lib/session-log.ts`, `packages/bizsim-pack/src/lib/trajectory-diagnose.ts`, `tests/lib/run/round1-untrusted-input-containment.e2e.ts`
- 验收面: none
- 证据等级: deterministic test
- 失败类: path containment escape / archive import-export integrity / filesystem normalization
- 选层理由: direct `caseFiles`, `importCase`, `restoreCase`, `readTar` calls on isolated temp files exercise the lowest real boundary; no CLI/model loop needed.
- 台阶: 2
- 实际跑了什么: `pnpm exec vitest run --config vitest.config.ts tests/lib/run/round1-untrusted-input-containment.e2e.ts` 9/9 passed; `pnpm exec vitest run --config vitest.config.ts tests/hitl tests/lib/host` 21 files / 214 tests passed; `pnpm typecheck` PASS; `pnpm verify` 32 gates PASS (1 archive-count warning); related existing suites `tests/lib/run/ingest.spec.ts`, `tests/lib/evidence/session-log.spec.ts`, `tests/lib/evidence/trajectory-diagnose.spec.ts`, `tests/lib/case/case-export.spec.ts`, `tests/lib/case/case-archive.spec.ts`, `tests/lib/case/case-tar.spec.ts`, `tests/lib/run/paths.spec.ts` 7 files / 117 tests passed.
- 证据坐标: `tests/lib/run/round1-untrusted-input-containment.e2e.ts`, `tests/lib/case/case-export.spec.ts`, `tests/lib/case/case-archive.spec.ts`, `tests/lib/case/case-tar.spec.ts`, `tests/lib/run/paths.spec.ts`
- 先红检查: before the fix, read via symlink+dotdot returned TOP_SECRET, import produced mode 0o755 and extracted session log, restore escaped outside workspace, and readTar returned two NFC/NFD keys; the new file was 9/9 RED at first run.
- 未执行的检查: `pnpm test:spec`, `pnpm test:client:whole`, `pnpm test:checks`, `pnpm test:coverage`, `pnpm test:mutants` and the full `pnpm test` all-lanes sweep were not run for this cluster (claims no acceptance face).

## Deviation Register

- none: three cards share one canonical-containment boundary family; parser budgets are a separate change.
