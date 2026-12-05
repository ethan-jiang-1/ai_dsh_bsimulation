# tests/fixtures/ingest — real-producer golden corpus

Compact (<150 KiB total; ~49 KiB on disk) golden documents for `tests/lib/run/ingest.spec.mjs` proving zero-dependency PDF and OOXML extraction fidelity against real producer output rather than synthetic byte arrays alone:

- `bp-zh-en-chrome.pdf` (~45 KiB): 2-page bilingual (ZH + EN) Business Plan rendered by real headless Chrome (`--headless=new --print-to-pdf`, Skia PDF producer, FlateDecode streams, real CJK `/ToUnicode` CMaps, financial table with `$2.4M` and `2026`, multi-page layout).
- `bp-rich.docx` (~2 KiB): spec-rich OOXML Word archive containing nested `<w:tbl>`, self-closing `<w:t xml:space="preserve"/>`, `<mc:AlternateContent><mc:Choice>/<mc:Fallback>`, tracked `<w:del>` deletions, XML comments, and `word/footnotes.xml`.
- `bp-deck.pptx` (~3 KiB): spec-rich OOXML PowerPoint archive containing `<a:br/>` line breaks, a hidden slide (`show="0"`), and linked speaker notes (`ppt/notesSlides/notesSlide3.xml`).

Consumed by [tests/lib/run/ingest.spec.mjs](../../lib/run/ingest.spec.mjs) (`extractPdfText`, `extractDocxMarkdown`, `extractPptxMarkdown`, and `ingestToInbox`).
