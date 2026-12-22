# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-1016` | repeated unclosed `[` in PDF `bfrange` | quadratic ReDoS bypassing `MAX_PDF_PARSE_STEPS` | `tests/lib/run/round2-parser-budgets.e2e.ts` :: `PDF bfrange with repeated unclosed brackets stays linear` |
| `BUG-1017` | XLSX cell ref `ZZZZ1` | 6,631× Markdown expansion / OOM | `tests/lib/run/ingest.spec.ts` :: `XLSX rejects or truncates unbounded sparse column refs` |
| `BUG-1018` | `/Encrypt<<` no space, `/Encr#79pt` hex escape | bypassed encryption check | `tests/lib/run/ingest.spec.ts` :: `PDF detects /Encrypt without space and with hex name escapes` |
| `BUG-1019` | page content stream mentioning `beginbfchar` | dropped as `scanned_pdf` | `tests/lib/run/ingest.spec.ts` :: `PDF preserves page text mentioning begincmap or beginbfchar` |
| `BUG-1020` | 4000-level nested `tool/result.content` | `RangeError` stack overflow | `tests/lib/evidence/trajectory-diagnose.spec.ts` :: `extractText survives deeply nested tool/result content` |
| `BUG-1021` | `澳大利亚元`/`加拿大元`/... or bare `¥` | misclassified as `CNY` or silent `null` | `tests/lib/method/round1-numeric-truth.spec.ts` :: `rejects multi-char non-CNY CJK currency names and handles yen symbol explicitly` |
| `BUG-1022` | `EUR per thousand`, `customers: 'USD'`, `arpu: 'EUR/year'` | inverted scale / blind spots | `tests/lib/method/round1-numeric-truth.spec.ts` :: `rejects per-magnitude denominator scaling and mismatched count/stock units` |
| `BUG-1023` | `-1.005`, `35.855`, `10.075`, `10000.005` | asymmetric half-cent rounding | `tests/lib/method/multi-period-cashflow.spec.ts` :: `roundCashflow2 rounds half-cents symmetrically across signs and magnitudes` |
| `BUG-1024` | `constructor`/`toString` basis refs or inherited params | prototype leak in Studio / `computeMetric` | `tests/lib/method/round1-numeric-truth.spec.ts` :: `rejects prototype keys in buildWhatIfStudioModel and inherited params in computeMetric` |
| `BUG-1025` | `['B-1']` array or `'cust_raw'` basis ref | `checkWhatIfScenario` vs `runWhatIfCalc` drift | `tests/lib/method/round1-numeric-truth.spec.ts` :: `checkWhatIfScenario and runWhatIfCalc agree on non-string and non-B-* inputs` |
| `BUG-1026` | `inlineStr` `<rPh>`, empty `<v></v>`, `<c/>`, `SharedStrings.xml` | 4 XLSX silent corruptions | `tests/lib/run/ingest.spec.ts` :: `XLSX strips inlineStr rPh, keeps formula on empty v, preserves sparse col cursor, resolves SharedStrings case-insensitively` |
| `BUG-1027` | >4096B PDF object dict or unclosed `ActualText BDC` | silent text loss | `tests/lib/run/ingest.spec.ts` :: `PDF extracts stream after >4096B dict and handles unclosed ActualText BDC` |
| `BUG-1028` | CSV leading space before `"`, TSV unclosed leading `"` | split columns / swallowed rows | `tests/lib/run/ingest.spec.ts` :: `CSV trims leading space before quoted field and TSV recovers from unclosed leading quote` |
| `BUG-1029` | encrypted flag / bad CRC / wrong size / dup name in ZIP | silently accepted ciphertext or shadowed entry | `tests/lib/run/ingest.spec.ts` :: `readZipEntries rejects encrypted entries, CRC/size mismatch, and duplicate names` |
| `BUG-1030` | UTF-8 BOM header and flat `data.isError: true` | dropped session header / missed tool error | `tests/lib/evidence/session-log.spec.ts` :: `handles UTF-8 BOM header and flat data.isError tool results` |
| `BUG-1031` | `ZSTD_MAGIC` bytes inside raw frame payload | `readSessionTailText` returned `""` | `tests/lib/evidence/session-log.spec.ts` :: `readSessionTailText skips false ZSTD_MAGIC collisions inside frame payload` |
| `BUG-1032` | corrupt, missing, or BOM-header cataloged child | silently omitted in `diagnoseRun` / `childSessionsForRun` | `tests/lib/evidence/trajectory-diagnose.spec.ts` :: `diagnoseRun flags corrupt and missing cataloged children` |
| `BUG-1033` | ISO timestamps, dup `callId`, `data.error.code` without `isError` | `llmMs=0`, clobbered call, `toolErrors=0` | `tests/lib/evidence/trajectory-diagnose.spec.ts` :: `parses ISO timestamps, handles duplicate callId, and aligns errorCode with toolErrors` |

## Context

- Plane: deterministic parser/math/diagnostic plane (`packages/bizsim-pack/src/{lib,shared}/`).
- Checked rejected: R-022, R-024, R-025 (child discovery stays strictly catalog-bound; case reads remain contained).

## Goals / Non-Goals

- Goal: Eliminate quadratic ReDoS, unbounded column expansion, ZIP/PDF integrity bypasses, silent XLSX/CSV/TSV corruption, math/unit drift, and session-log/trace omissions.
- Non-goal: Preserve existing pinned `BUG-933` `< 64` trailer window (`round2-parser-budgets.e2e.ts:540`) and `BUG-850` `calc.runway.v1` invariant (`round1-numeric-truth.spec.ts:64`).

## Decisions

1. **Linear single-pass scans**: replaced lazy `rangeRe` in `ingest-pdf.ts` with sticky `pairRe` + `indexOf(']')`, and replaced regex cell capture in `ingest-ooxml.ts` with a balanced linear `<c>` token scanner handling self-closing `<c/>` cleanly.
2. **Preserve pinned existing regressions**: kept `< 64` trailer window (`BUG-933`) while adding `#XX` hex escape decoding and no-space `/Encrypt<<`; kept `calc.runway.v1` period check (`BUG-850`) while rejecting per-magnitude denominators, ambiguous `¥`, multi-char CJK non-CNY names, currency-typed counts, and `calc.revenue.v1` period mismatches.
3. **Real CRC32 checks**: added CRC32, `uncompSize`, encryption bit `0x0001`, and duplicate-name checks to both `readZipEntries` and `readZipJsonlEntries`, updating the two synthetic test ZIP builders that left CRC at 0.
4. **Catalog-bound unavailable child reporting**: kept `readParentCatalog` skipping `mode: 'external'`, added optional `{ includeMissing: true }` to `childSessionCandidates` for `trace.childSessionsForRun`, and returned `unavailableChildren` from `loadBucketTree` so `diagnoseRun` emits `unreadable-session` smells.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `readZipEntries` / `readZipJsonlEntries` | empty/short throws `corrupt_archive` | bad CRC, wrong `uncompSize`, dup name, encrypted flag fail closed | valid method 0/8 unchanged | rejects encrypted & shadowed entries | stateless | deterministic |
| `extractPdfText` / `extractXlsxMarkdown` | empty yields `scanned_pdf` / empty md | unclosed `[` linear, `ZZZZ1` capped at 128 cols | `< 64` trailer window preserved (`BUG-933`) | `#XX` escape, `/Encrypt<<`, `SharedStrings.xml` | stateless | deterministic |
| `shared/what-if.ts` + `lib/methods/what-if.ts` | missing unit allowed per schema | ambiguous `¥`, per-magnitude, non-`B-*`, prototype keys rejected | `BUG-850` `calc.runway.v1` kept | symmetric half-away-from-zero `roundCashflow2` | stateless | deterministic |
| `session-log.ts` / `trace.ts` / `trajectory-diagnose.ts` | missing home yields empty/smell | corrupt zstd / missing child / deep nesting handled | ms timestamps & `data.message.isError` unchanged | BOM, flat `data.isError`, ISO time, FIFO `callId`, `errorCode` | catalog-bound (`R-022`) | deterministic |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `session-log.ts` / `trace.ts` / `trajectory-diagnose.ts` | contained via `insidePath` | corrupt/missing/BOM-header local cataloged children surface as `unavailable` / `unreadable-session` |

## Alternatives

- Promote to openspec/rejected/: no (local hardening fixes within existing parser/math/trace invariants)

## Risks / Trade-offs

- Stricter ZIP CRC32 verification surfaced two synthetic test ZIP builders leaving CRC at 0 (`round2-parser-budgets.e2e.ts`, `round1-untrusted-input-containment.e2e.ts`); both now compute real `zlib.crc32`.

## Migration Plan

none
