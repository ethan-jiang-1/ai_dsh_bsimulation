# Proposal: fix-pdf-extraction-fidelity

## Why

Pure-Node PDF text extraction (`packages/bizsim-pack/src/lib/ingest-pdf.mjs`) failed or corrupted text on eight standard PDF syntax and stream patterns (`BUG-437`, `BUG-442`, `BUG-443`, `BUG-444`, `BUG-445`, `BUG-450`, `BUG-466`, `BUG-473`):
- `BUG-437` [P0]: `extractTextFromContentStream` used regex `/\bBT\b([\s\S]*?)\bET\b/g`, truncating `BT..ET` blocks whenever `ET` appeared inside a literal string.
- `BUG-442`: `resolvePageFontCMaps` skipped `/Parent` `/Pages` `/Resources` inheritance and collided per-page `/F1` font CMaps.
- `BUG-443`: `parseToUnicodeCMap` parsed `beginbfrange` line-by-line (dropping multiline `[...]` arrays) and `Tf` rejected trailing-dot font sizes (`12.`).
- `BUG-444`: `applyTextOperator` ignored horizontal `Td`/`TD`/`Tm` advances, gluing adjacent words and table columns.
- `BUG-445`: `extractPdfText` scanned raw stream bytes for `/Encrypt <<` and `parsePdfObjects` searched `endobj` before stream `/Length`, misclassifying unencrypted PDFs and truncating streams.
- `BUG-450`: `decodeHexPayload` stepped `i += 2` on unmapped 2-byte CID glyphs, desynchronizing subsequent Type0 characters.
- `BUG-466`: `resolvePageFontCMaps` only matched indirect `/F1 N 0 R` font entries and ignored inline `/F1 << ... >>` font dictionaries.
- `BUG-473`: `decompressStream` ignored `/DecodeParms /Predictor` (PNG `10..15` and TIFF `2`) and `decodeLiteralString` dropped unmapped printable ASCII bytes in 1-byte `/ObjStm` `/ToUnicode` fonts.

Shared contract: `run/lifecycle::Intake ingest copies and converts closed-format documents or directories into a workspace inbox` — pure-Node PDF extraction must faithfully extract text across standard PDF syntax and streams without misclassifying extractable PDFs as `scanned_pdf` or `encrypted_pdf`.

## 可观察断言

- 入口: `bsim ingest <file.pdf> --workspace <ws>`（及 `ingestToInbox` / `extractPdfText`）
- 看到: 包含字符串内 `ET`/`BT`、`/Pages` 继承资源、多行 `beginbfrange`、尾随点 `Tf`、水平 `Td`/`Tm` 词距、流内 `/Encrypt`/`endobj` 字面量、未映射 2 字节 CID、内联 `/Font` 字典、PNG/TIFF `Predictor` 与 `ObjStm` 部分 1 字节 CMap 的合法 PDF 均返回 `status: 'ok'` 并准确保留完整文本。
- 反例: 若回退上述任一解析修复，对应回归用例在 `tests/lib/run/ingest.spec.mjs` 立即转红，且 `pnpm backlog:prove-red` 在反向补丁下失败。

## What Changes

- Replace regex `BT..ET` splitting in `extractTextFromContentStream` with a single-pass lexical scanner skipping comments, literal strings, hex strings, and balanced dicts (`BUG-437`), supporting trailing-dot `Tf` sizes (`BUG-443`) and horizontal `Td`/`TD`/`Tm` word-space insertion without breaking inline kerning (`BUG-444`).
- Add PNG (`10..15`) and TIFF (`2`) inverse predictors to `decompressStream` (`BUG-473`) and `/Length`-bounded stream slicing before `endobj`/`endstream` search plus trailer/dict-scoped `/Encrypt` detection (`BUG-445`).
- Walk `/Parent` `/Pages` `/Resources` inheritance root-down (`BUG-442`) and parse inline `/Font << ... >>` dictionaries (`BUG-466`).
- Parse multiline `beginbfrange` arrays and `begincodespacerange` widths (`BUG-443`, `BUG-450`), step unmapped CID codes by their CMap code width (`BUG-450`), and preserve unmapped printable ASCII in 1-byte literal string `ToUnicode` decoding (`BUG-473`).
- 明确不做：不引入第三方 PDF 解析依赖，不改变真实加密 PDF（`encrypted_pdf`）、纯扫描件（`scanned_pdf`）或 16MB/64MB 解压防爆限制。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/ingest-pdf.mjs`, `tests/lib/run/ingest.spec.mjs`, `checks/test/suite-census.json`
- Compatibility: Zero external dependencies preserved; all existing PDF/OOXML/security tests remain green.
- Acceptance: `node --test tests/lib/run/ingest.spec.mjs`, `node --test tests/cli/ingest-init.spec.mjs`, `node --test tests/lib/cockpit/intake-import.spec.mjs`, `pnpm backlog:prove-red` on all 8 cards, and `pnpm verify:fast`.

## Decomposition

- source_issue: `BUG-437-pdf-et-in-string-truncates-text`
- change_count: 1
- this_change: none
- carried_issues: `BUG-442-pdf-inherited-resources-and-font-collision`, `BUG-443-pdf-multiline-bfrange-and-tf-dot-fail`, `BUG-444-pdf-horizontal-td-glues-words`, `BUG-445-pdf-raw-encrypt-and-endobj-stream-truncation`, `BUG-450-pdf-cid-cmap-unmapped-glyph-desync`, `BUG-466-pdf-ignores-inline-font-dictionary-in-resources`, `BUG-473-pdf-ignores-flate-predictor-and-objstm`
- why_this_many: one contract family — pure-Node PDF extraction fidelity in `packages/bizsim-pack/src/lib/ingest-pdf.mjs` under `run/lifecycle`.
- not_split_because: all 8 defects sit in the single PDF extraction module and share one `extractPdfText` parser pipeline.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/ingest-pdf.mjs`
- seam: protocol
- bounded question: Does `extractPdfText` faithfully extract text across standard PDF stream, resource, CMap, and positioning syntaxes without false `scanned_pdf` or `encrypted_pdf` refusals?
- adjacent contracts: `packages/bizsim-pack/src/lib/ingest.mjs`
- evidence seam: `tests/lib/run/ingest.spec.mjs`, `pnpm backlog:prove-red`
- not in scope: OOXML/folder ingest (`BUG-438/440/441/446/449/465/474/476`), `bsim init`, cockpit UI
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/ingest-pdf.mjs`
- discovery entry: `bsim ingest <file.pdf> --workspace <ws>`
- earliest capture layer: `tests/lib/run/ingest.spec.mjs`
