# Proposal: round8-ingest-truth

## Why

Round 8 hunting (`BUG-1161..1168`) found eight verified ingest/session-evidence reader defects: a `goal/change` clear tombstone leaves the stale goal in the summary; an indirect PDF `/Contents` array is not resolved; multiline quoted TSV fields split; OOXML/CSV GFM table cells can break on backticks/comments/`\|`/CR; a >1 MiB first zstd header frame yields null; a malformed frozen trace summary crashes `traceRun`; assembled `BP.md` exceeds `maxAssembledChars` by the truncation note; and XML comment stripping cuts CDATA text.

## 可观察断言

- 入口: `summarizeSessionLog`, `extractPdfText`, `ingestToInbox`, `extractDocxMarkdown` / `extractXlsxMarkdown`, `parseDocument` / `tableRows`, `readSessionHeader`, `readTraceSummary` / `traceRun`.
- 看到: each reader uses the format's actual grammar and budgets, and malformed shapes are rejected rather than crashing or silently dropped.
- 反例: reverting any single fix turns its named test in `tests/lib/run/round8-ingest-truth.spec.ts` red.

## What Changes

- `packages/bizsim-pack/src/lib/session-log.ts`: goal/change clear sets goal null and rounds 0; zstd header reader uses the `MAX_HEAD_BYTES` frame bound after growing the head.
- `packages/bizsim-pack/src/lib/ingest-pdf.ts`: resolve `/Contents N 0 R` to an array object when the object is `[streamRefs]`.
- `packages/bizsim-pack/src/lib/ingest.ts`: TSV multiline quoted fields allowed when the closing quote is followed by delim/EOL; shared escapeGfmCell escapes backslash, pipe, backtick, comment markers, CR/LF; BP md budget accounts for truncation note and trims body to fit.
- `packages/bizsim-pack/src/lib/ingest-ooxml.ts`: same GFM cell escape; `stripXmlComments` skips CDATA spans.
- `packages/bizsim-pack/src/lib/trace.ts`: `isFrozenTraceRecord` validates the essential summary shape (eventCount, skippedLines, counts.turns/steps).
- `tests/lib/run/round8-ingest-truth.spec.ts`, `tests/lib/README.md`.
- 明确不做：不改 `vendor/dsh/`，不改 ingest 的对外 DTO。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/session-log.ts`, `ingest-pdf.ts`, `ingest.ts`, `ingest-ooxml.ts`, `trace.ts`, `tests/lib/run/round8-ingest-truth.spec.ts`, `tests/lib/README.md`
- Compatibility: older/partial frozen summaries with counts.turns/steps still validate; every truly shape-broken summary is rejected.
- Acceptance: new ingest suite, `tests/lib/run/ingest.spec.ts`, `tests/lib/evidence/*.spec.ts`, `pnpm test:spec`, `pnpm test:e2e`, `pnpm verify:fast`, per-card `pnpm backlog:prove-red`.

## Decomposition

- source_issue: `BUG-1161-goal-change-clear-stale-goal`
- change_count: 1
- this_change: none
- carried_issues: `BUG-1162-pdf-indirect-contents-font-map`, `BUG-1163-tsv-multiline-quoted-field-split`, `BUG-1164-ooxml-csv-gfm-cell-escape`, `BUG-1165-session-header-zstd-fat-frame`, `BUG-1166-frozen-trace-summary-shape-crash`, `BUG-1167-bp-max-assembled-chars-overshoot`, `BUG-1168-ooxml-cdata-comment-strip`
- why_this_many: All eight cards share one contract family — readers of session evidence and ingest formats must read their format grammar and budgets faithfully.
- not_split_because: The session-log evidence readers (goal/zstd/frozen summary) and the ingest parsers (pdf/tsv/ooxml/BP budget) are one evidence-reader surface; splitting would duplicate the same fixture/test layer.
- landing_order: 6 of 9 in the Round 8 bug-fix wave.

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/session-log.ts`
- seam: protocol
- bounded question: Do the session-evidence and ingest readers read the documented formats and budgets truthfully?
- adjacent contracts: `run/evidence`, `run/lifecycle`, `run/gates`
- evidence seam: `tests/lib/run/round8-ingest-truth.spec.ts`
- not in scope: `vendor/dsh/`, ingestion DTO changes
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/changes/round8-ingest-truth/`
- discovery entry: `_backlog/bugs/BUG-1161..1168`
- earliest capture layer: in-process ingest/evidence specs (`tests/lib/run/`, `tests/lib/evidence/`)
