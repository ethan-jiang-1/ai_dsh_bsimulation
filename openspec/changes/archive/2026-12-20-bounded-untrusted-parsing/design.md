# Design

## Context

- Checked rejected: R-019 (state one writer), R-023 (human-owned artifacts), R-024 (Markdown parsing via document.ts); no new rejected route.
- This change repairs bounded/unlossy untrusted input parsers. Canonical case containment is a separate change.

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-823 | 588 B zstd → 16 MiB session log | `readSessionTailText` ignores the 128 KiB window and header decompresses unbounded | `tests/lib/run/round1-untrusted-input-containment.e2e.ts` :: readSessionTailText and header bound zstd decompression output |
| BUG-824 | 100 bfrange lines + Flate/ASCII85 stream | CMap map explosion and number-array memory amplification | `tests/lib/run/round1-untrusted-input-containment.e2e.ts` :: PDF CMap ranges expand lazily and ASCII85 decoding stays memory-bounded |
| BUG-825 | nested mc:AlternateContent, duplicate sldId/sheet, `<!--`/`1 0 obj ` prefixes | cubic/quadratic CPU and slide/sheet output amplification | `tests/lib/run/round1-untrusted-input-containment.e2e.ts` :: OOXML nesting, repeated slide/sheet ids, and ReDoS prefixes stay bounded |
| BUG-826 | overlapping central-directory ZIP entries; v3+v4 child; assistant/attempt; toString tool | 50 sessions, double-count, dropped usage, prototype pollution | `tests/lib/run/round1-untrusted-input-containment.e2e.ts` :: export ZIP diagnosis dedupes overlapping entries and counts attempts with own-property maps |
| BUG-827 | Info title contains literal `stream\n`; wide CJK bfrange; multi-unit UTF-16BE target | scanned PDF, dropped CJK chars, `"AN"` instead of `"A一"` | `tests/lib/run/round1-untrusted-input-containment.e2e.ts` :: PDF extraction keeps CJK ranges, UTF-16 targets, and a literal stream title |
| BUG-828 | x: prefixed XLSX, DOCX CDATA, CSV containing NUL | empty markdown, XML leakage, binary BP rejected by init | `tests/lib/run/round1-untrusted-input-containment.e2e.ts` :: OOXML prefixed namespaces, CDATA, and NUL-bearing CSV are handled without poisoning init |

## Goals / Non-Goals

- Goal: bounded, linear, lossless untrusted parsing for session logs, PDF CMap/text, OOXML, trajectory ZIP and ingest.
- Non-Goal: changing the accepted document formats or adding OCR; changing path containment in this change.

## Decisions

1. **Bounded zstd (`BUG-823`)**: one `zstdDecompressBounded(frame,maxOutputLength)` helper; tail uses window bytes, headers 1 MiB; user-facing readers fail gracefully/null.
2. **CMap lazy ranges (`BUG-824`, `BUG-827`)**: bfrange stored as lazy min/max/width/target; lookup computes target by full-width hex increment (preserves multi-codeunit targets); keyLengths includes range width; ASCII85 builds a pre-sized Buffer and enforces total filter limit with corrupt_pdf. `stream` keyword scanner skips PDF literal strings; PDF pre-scan uses linear indexOf instead of lazy regex.
3. **OOXML bounds (`BUG-825`, `BUG-828`)**: linear comment stripper; AlternateContent depth cap (64) and choice-only semantics; slide/sheet paths deduped; XLSX strips tag namespace prefixes; CDATA content kept literal; CSV source uses `assertSafeTextBpBuffer` so NUL input is skipped.
4. **Trajectory ZIP (`BUG-826`)**: reject repeated local offsets/over-large entry count/bytes before inflate; highest `.vN` per child wins; `assistant/attempt` stream usage is added; count maps increment through `Object.defineProperty` to keep `toString` a numeric own field.

## Alternatives

- Promote to openspec/rejected/: no (existing lifecycle/evidence requirements already demand bounded safe parsing)
- Alternative not chosen: only lower parser timeouts; the adversarial growth is in expansion ratios and Map allocation, not fixed limits.

## Risks / Trade-offs

- Limits may reject extreme legitimate files; thresholds use existing 16/64 MiB PDF stream budgets and 128 MiB export budget, while ordinary docs/logs remain far below.
- Prefix normalization is scoped to XLSX parsing and does not change file content; CDATA literal handling preserves business text `&`/`<` without entity double-decoding.

## Migration Plan

none
