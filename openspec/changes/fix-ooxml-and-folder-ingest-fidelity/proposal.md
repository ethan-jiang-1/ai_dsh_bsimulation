# Proposal: fix-ooxml-and-folder-ingest-fidelity

## Why

OOXML extraction (`packages/bizsim-pack/src/lib/ingest-ooxml.mjs`) and directory ingest (`packages/bizsim-pack/src/lib/ingest.mjs`) share the `run/lifecycle::Intake ingest copies and converts closed-format documents or directories into a workspace inbox` contract, yet fail in eight real-world scenarios (`BUG-440`, `BUG-441`, `BUG-449`, `BUG-465`, `BUG-474`, `BUG-476`, `BUG-438`, `BUG-446`): self-closing `<w:t .../>`/`<a:t .../>` leaks raw XML, `<mc:AlternateContent>` duplicates text boxes across `mc:Choice` and `mc:Fallback`, `<w:del>`/`<w:moveFrom>` leaks deleted revision text, hidden PPTX slides (`show="0"`) leak into output, XML comments leak commented nodes, DOCX footnotes/endnotes are silently dropped, folder ingest skips `.xlsx`/`.csv` spreadsheets as `unsupported_format` despite Quickstart UI explicitly telling users to import them in a folder, and `scanDirectoryEntries` counts unsupported image/media assets against `maxFiles`.

## 可观察断言

- 入口: `bsim ingest <file-or-dir> --workspace <dir>`（及 Lead `ImportFolderEntry`）
- 看到: DOCX/PPTX 提取干净纯文本 Markdown（含脚注/尾注，不含 XML 标签/注释/删除线修订/重复兼容框/隐藏幻灯片），目录导入将 `.xlsx`/`.csv` 提取进 `extracted/`（`.xls`/`.xlsb` 保留原件）且忽略非文档资产不误触发 `maxFiles`。
- 反例: 恢复自闭合 `<w:t xml:space="preserve" />` 贪婪正则或恢复目录跳过 `.xlsx`，对应 `tests/lib/run/ingest.spec.mjs` 用例即刻变红。

## What Changes

- Hardens `ingest-ooxml.mjs`: strips XML comments, unwraps `<mc:AlternateContent>` selecting `<mc:Choice>` over `<mc:Fallback>`, strips tracked deletions (`<w:del>`, `<w:moveFrom>`, property history `*PrChange`), parses self-closing `<w:t .../>`/`<a:t .../>` and `<w:p>`/`<a:p>` cleanly without swallowing trailing XML, skips PPTX slides with `show="0"`/`"false"`, extracts `word/footnotes.xml` and `word/endnotes.xml` (ignoring separators), and adds pure-Node `extractXlsxMarkdown(buf)`.
- Hardens `ingest.mjs`: converts `.xlsx`/`.xlsm`/`.csv`/`.tsv` tables and preserves binary `.xls`/`.xlsb` inside multi-file folder ingest (while still keeping standalone Excel refused and requiring at least one narrative document in a folder), and classifies files during directory scan so ignored non-document assets (`.png`, etc.) do not consume `limits.maxFiles`.
- Updates `openspec/specs/run/lifecycle/spec.md` scenario wording for folder spreadsheets and OOXML fidelity (`MODIFIED Requirement`).
- 明确不做：不改变独立 Excel 上传拒绝（`unsupported_standalone_excel`）与纯 Excel 无叙事文档目录拒绝（`no_readable_documents`）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run/lifecycle`: `Intake ingest copies and converts closed-format documents or directories into a workspace inbox` — accept and convert folder spreadsheets (`.xlsx`/`.xlsm`/`.csv`/`.tsv`) + preserve `.xls`/`.xlsb` raw alongside narrative BPs, ignore non-document assets when counting `maxFiles`, and fix OOXML fidelity.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/ingest-ooxml.mjs`, `packages/bizsim-pack/src/lib/ingest.mjs`
- Compatibility: backward-compatible; `tests/lib/run/ingest.spec.mjs` updated from placeholder `05-model.xlsx` `'not-standalone'` to `.png` for `unsupported_format` plus real `.xlsx` folder conversion coverage.
- Acceptance: `tests/lib/run/ingest.spec.mjs`, `tests/cli/ingest-init.spec.mjs`, `tests/lib/cockpit/intake-import.spec.mjs`, `pnpm verify:fast`.

## Decomposition

- source_issue: `BUG-440-ooxml-self-closing-wt-at-corrupts-text`
- change_count: 1
- this_change: fix-ooxml-and-folder-ingest-fidelity
- carried_issues: `BUG-438-folder-ingest-skips-excel-despite-ui-guidance`, `BUG-441-docx-alternate-content-duplicates-textbox`, `BUG-446-folder-ingest-counts-ignored-assets-in-limit`, `BUG-449-docx-tracked-del-leaks-deleted-text`, `BUG-465-pptx-extract-includes-hidden-slides`, `BUG-474-ooxml-extractors-leak-xml-commented-nodes`, `BUG-476-docx-extract-drops-footnotes-and-endnotes`
- why_this_many: All 8 bugs breach the single `run/lifecycle::Intake ingest copies and converts closed-format documents or directories into a workspace inbox` contract across `ingest-ooxml.mjs` and `ingest.mjs`.
- not_split_because: They share pure-Node ZIP/OOXML parsing and directory staging in `ingest-ooxml.mjs` + `ingest.mjs`, tested together in `tests/lib/run/ingest.spec.mjs`.
- landing_order: 1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/ingest-ooxml.mjs`
- seam: protocol
- bounded question: Does OOXML and folder ingest extract clean Markdown + supporting spreadsheets without XML corruption, duplicate fallback/deleted text, hidden slides, or asset-count false positives?
- adjacent contracts: `cockpit/ui::Blank Lead Quickstart dock and case document actions stay scoped and draft-only`
- evidence seam: `tests/lib/run/ingest.spec.mjs`
- not in scope: PDF extraction (landed in `2026-12-04-fix-pdf-extraction-fidelity`)
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/run/lifecycle/spec.md`
- discovery entry: `packages/bizsim-pack/src/lib/ingest.mjs`
- earliest capture layer: `tests/lib/run/ingest.spec.mjs`
