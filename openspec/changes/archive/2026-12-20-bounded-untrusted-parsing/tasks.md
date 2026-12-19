# Tasks

## 1. Bounded-untrusted-parsing red→green

- [x] 1.1 Add six named parser-bound regressions in `tests/lib/run/round1-untrusted-input-containment.e2e.ts` for BUG-823..828 before fixes.
- [x] 1.2 Bound zstd reads, lazily represent PDF CMap ranges with correct UTF-16 targets, linearize XML comment/object scans and area-map redos, harden OOXML namespace/CDATA/dedup & CSV NUL, and fix export ZIP dedupe/attempt usage/own-property counts.
- [x] 1.3 Keep existing ingest/session-log/trajectory/case legal-input suites green.

## 2. Sighting

- [x] 2.1 Real entry: zstd/PDF/OOXML/ZIP/ingest functions were invoked with the exact Round 1 adversarial buffers in isolated temp dirs; every failure was observed before the fix.
- [x] 2.2 Falsifier: removing a `maxOutputLength`, restoring CMap enumeration, lazy regex scans, recursive AlternateContent, raw lower-case ZIP keys or direct object-prototype assignment makes the matching named regression red.

## Delivery Record

- 外部行为: untrusted archives/documents/session logs stay within fixed parser budgets, malformed structure fails or truncates, and valid text/UTF-16/CJK/namespace input remains correct.
- 影响面: `packages/bizsim-pack/src/lib/ingest-ooxml.ts`, `packages/bizsim-pack/src/lib/ingest-pdf.ts`, `packages/bizsim-pack/src/lib/ingest.ts`, `packages/bizsim-pack/src/lib/session-log.ts`, `packages/bizsim-pack/src/lib/trajectory-diagnose.ts`, `packages/bizsim-pack/src/lib/paths.ts`, `packages/bizsim-pack/src/lib/case-archive.ts`, `packages/bizsim-pack/src/lib/case-export.ts`, `packages/bizsim-pack/src/lib/case-tar.ts`, `tests/lib/run/round1-untrusted-input-containment.e2e.ts`
- 验收面: none
- 证据等级: deterministic test
- 失败类: unbounded decompression / algorithmic DoS / text-corruption / ZIP accounting drift
- 选层理由: direct parser calls on in-memory adversarial buffers exercise the lowest deterministic seam; CLI/model paths would only repeat the same function calls.
- 台阶: 2
- 实际跑了什么: `pnpm exec vitest run --config vitest.config.ts tests/lib/run/round1-untrusted-input-containment.e2e.ts` 9/9 passed; `pnpm exec vitest run --config vitest.config.ts tests/hitl tests/lib/host` 21 files / 214 tests passed; `pnpm typecheck` PASS; `pnpm verify` 32 gates PASS (1 archive-count warning); related existing suites `tests/lib/run/ingest.spec.ts`, `tests/lib/evidence/session-log.spec.ts`, `tests/lib/evidence/trajectory-diagnose.spec.ts`, `tests/lib/case/case-export.spec.ts`, `tests/lib/case/case-archive.spec.ts`, `tests/lib/case/case-tar.spec.ts`, `tests/lib/run/paths.spec.ts` 7 files / 117 tests passed.
- 证据坐标: `tests/lib/run/round1-untrusted-input-containment.e2e.ts`, `tests/lib/evidence/session-log.spec.ts`, `tests/lib/evidence/trajectory-diagnose.spec.ts`, `tests/lib/run/ingest.spec.ts`, `tests/lib/case/case-export.spec.ts`
- 先红检查: before fix the six parser-bound cases failed on the named assertions (tail length 16 MiB, 81,946 Map.set calls, missing AlternateContent depth error, 50 ZIP sessions, scanned PDF instead of ok, empty namespaced XLSX); the new file was 9/9 RED at first run.
- 未执行的检查: `pnpm test:spec`, `pnpm test:client:whole`, `pnpm test:checks`, `pnpm test:coverage`, `pnpm test:mutants` and the full `pnpm test` all-lanes sweep were not run for this cluster (claims no acceptance face).

## Deviation Register

- none: six card members share one bounded untrusted-input parser contract; containment is a separate change.
