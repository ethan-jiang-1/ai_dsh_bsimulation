---
status: 调查中
opened: 2026-12-21
severity: P2
source: contract
fix: none
family: none
---

# BUG-936: CSV/TSV conversion silently drops rows after 200 without a truncation note

## 症状

openspec/specs/run/lifecycle/spec.md:112 — folder spreadsheets are "copied and converted into extracted/ ... and assembled into bounded BP.md"; XLSX conversion records `> Truncated to first 200 rows; full workbook preserved in raw/.`.

A 250-row CSV yields 199 data rows in extracted/02-data.md (row 250 missing), no truncation note, and `record.truncated === undefined`; the XLSX path adds the note. Observed csv data rows=250 extractedDataRows=199 hasRow250=false hasTruncationNote=false recordTruncated=undefined.

## 根因

`parseDelimitedTextRows` (ingest.ts:290) breaks at `rows.length >= 200`; the CSV/TSV path (`convertFolderSpreadsheetBuffer`) emits no `> Truncated ...` note and the manifest record has no truncation flag (the XLSX path adds one at ingest-ooxml.ts:625).

## 复现

`node --import tsx runtime/round3-hunt/parser-bounds/poc-09-csv-row-truncation.ts`

## 本该红的检查

Ingest tests only use 2–3 row CSV; add a 200+ row CSV boundary (keep all rows, or record the truncation like XLSX).

## 修复编组

- 编组: solo
- 不并组: none

## 修好判据

- 永久回归: tests/lib/run/ingest.spec.ts :: a 200+ row CSV records its truncation like XLSX
- 必须保持：Small CSV parsing stays unchanged.

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/ingest.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

