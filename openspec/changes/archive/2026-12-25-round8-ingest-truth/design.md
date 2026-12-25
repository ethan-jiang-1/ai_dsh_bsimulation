# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-1161` | `goal/change` clear tombstone | summary.goal keeps the cleared goal; trace gate fails | `tests/lib/run/round8-ingest-truth.spec.ts` :: `goal/change clear tombstones clear the summary goal` |
| `BUG-1162` | `/Contents 20 0 R` → `20 0 obj [22 0 R]` | page content stream missed; text empty | `tests/lib/run/round8-ingest-truth.spec.ts` :: `an indirect /Contents array keeps page-local font maps` |
| `BUG-1163` | quoted TSV field spanning newlines | field splits / rows swallowed | `tests/lib/run/round8-ingest-truth.spec.ts` :: `multiline quoted TSV fields stay one cell` |
| `BUG-1164` | cell with backtick, `<!--`, `\|`, CR | GFM table structure breaks / comment eats text | `tests/lib/run/round8-ingest-truth.spec.ts` :: `OOXML and CSV GFM table cells escape backticks, comments, pipes and CR` |
| `BUG-1165` | >1 MiB first zstd frame | readSessionHeader returns null | `tests/lib/run/round8-ingest-truth.spec.ts` :: `a first zstd frame over 1 MiB still yields the session header` |
| `BUG-1166` | frozen summary `{}` | isFrozenTraceRecord accepts, traceRun throws TypeError | `tests/lib/run/round8-ingest-truth.spec.ts` :: `a frozen trace summary with a malformed shape is rejected instead of throwing` |
| `BUG-1167` | budget-limited BP assembly | BP.md longer than maxAssembledChars | `tests/lib/run/round8-ingest-truth.spec.ts` :: `assembled BP.md stays within maxAssembledChars` |
| `BUG-1168` | CDATA text containing `<!--` | comment stripper cuts the literal text | `tests/lib/run/round8-ingest-truth.spec.ts` :: `CDATA text keeps a literal comment marker after XML comment stripping` |

## Context

- Session evidence: `session-log.ts` (goal fold, zstd head), `trace.ts` (frozen summary).
- Ingest: `ingest.ts` (TSV/CSV/BP budget), `ingest-pdf.ts` (indirect content array), `ingest-ooxml.ts` (GFM cells, XML comments), `document.ts` (GFM parser).
- Checked rejected: none: no active route for these reader fixes.

## Goals / Non-Goals

- Read the format grammar the parser claims to support: goal tombstone, PDF indirect arrays, quoted multiline TSV, escaped table cells, fat zstd header; validate frozen shape; enforce BP budget; keep CDATA literal.
- Non-goal: changing ingest DTOs or `vendor/dsh`.

## Decisions

- `goal/change` with `operation: 'clear'` sets goal null, rounds 0 (vendor fold semantics).
- zstd header frame bound uses `MAX_HEAD_BYTES` (8 MiB) after `readHeadFrames` grows the head.
- `resolvePageContentIds(pageDict, objects)` dereferences an array object for a single `/Contents` ref.
- TSV quote recovery accepts a closing quote followed by delim/EOL, else keeps the literal `"` (BUG-1028).
- `escapeGfmCell` escapes `\\`, `|`, `` ` ``, `<!--`, `-->`, CR/LF; BP budget subtracts the note length and trims body for the note.
- `isFrozenTraceRecord` requires numeric eventCount/skippedLines and counts.turns/steps (partial old summaries still validate).
- `stripXmlComments` skips `<![CDATA[...]]>` spans.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `isFrozenTraceRecord` | schema !=1 → null | `{}` summary → null (no throw) | partial stale summary with counts → accepted | full summary → accepted | same | pure |
| `resolvePageContentIds` | no /Contents → [] | malformed array → [] | direct array → as before | indirect array → dereferenced | same | pure |
| `buildDirectoryBpMarkdown` | no files → header | over budget → trim + note | — | within limit | same | pure |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| ingest source reads | assertSafeSourceRoot containment | existing error path unchanged |
| frozen summary read | readJsonObject → null | readJsonObject → null |

## Alternatives

- Promote to openspec/rejected/: no (local reader fixes)

## Risks / Trade-offs

- TSV multiline acceptance could accept a malformed quote if a later row has a valid closing quote; the BUG-1028 unclosed-quote fixture (no later quote) still stays literal.
- BP truncation may trim into a line to make room for the note; the note still names the extracted copy.

## Migration Plan

none
