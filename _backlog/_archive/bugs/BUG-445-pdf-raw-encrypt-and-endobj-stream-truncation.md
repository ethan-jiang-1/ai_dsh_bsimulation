---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-pdf-extraction-fidelity
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:d5191591-9102-4fbe-a16f-f29d914e6827
review_note: backlog:prove-red BUG-445-pdf-raw-encrypt-and-endobj-stream-truncation RED then GREEN; archived in 2026-12-04-fix-pdf-extraction-fidelity
---

# BUG-445: PDF parser false-triggers encrypted_pdf on text /Encrypt and truncates streams on endobj/endstream bytes

## 症状

`extractPdfText` 在两类未加密合法 PDF 上发生结构性误判/截断：
1. 当正文或元数据文本包含 `/Encrypt <<`（如安全架构文档探讨 TLS 与 `/Encrypt <<` 时），全局正则直接误判为加密 PDF（`status: 'encrypted_pdf'`）。
2. 当内容流或二进制流中包含字面量 `endobj` 或 `endstream` 字节序列时，对象/流扫描在流内部提前截断，丢弃文本并误报 `scanned_pdf`。

违反契约：
- `openspec/specs/run/lifecycle/spec.md`（未加密可提取 PDF 不得误判为 `encrypted_pdf` 或在流内部截断丢文）

## 根因

- **Trigger**：未加密 PDF 的流/文本中含有 `/Encrypt <<`、`endobj` 或 `endstream`。
- **Mechanism**：`packages/bizsim-pack/src/lib/ingest-pdf.mjs` 对全文 `latin` 直接做 `/\/Encrypt\s+(?:\d+\s+\d+\s+R|<<)/.test(latin)` 检查（未限定在 `trailer`/对象字典）；同时 `parsePdfObjects` 先于 `/Length` 长度判断直接用 `latin.indexOf('endobj', start)` 和 `body.indexOf('endstream', ...)` 查找结束标记，未用流 `/Length` 跳过二进制流体。
- **Owner**：`packages/bizsim-pack/src/lib/ingest-pdf.mjs`（`extractPdfText`、`parsePdfObjects`）。
- **Boundary**：真实在 PDF `trailer` 中含 `/Encrypt` 字典/引用的加密 PDF 仍须返回 `encrypted_pdf`。
- **Falsifier**：对流内含 `/Encrypt <<` 或 `endobj`/`endstream`（且 `/Length` 覆盖完整流长）的未加密单页 PDF 调用 `extractPdfText`，均须返回 `status: 'ok'` 并保留完整正文。

## 复现

1. 内容流含 `(This business plan explains TLS and /Encrypt << architecture for enterprise) Tj` -> 实测返回 `{"status":"encrypted_pdf","text":"","pageCount":0,"charCount":0}`。
2. 内容流含 `(Frontend and backendobj and endstream handling in enterprise SaaS 2026) Tj` -> 实测返回 `{"status":"scanned_pdf","text":"","pageCount":1,"charCount":0}`。

## 本该红的检查

`tests/lib/run/ingest.spec.mjs` 仅在加密测试用例里检查 `/Encrypt`，未测试流内文字包含 `/Encrypt <<`、`endobj` 或 `endstream` 的情况。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-437-pdf-et-in-string-truncates-text
- 同组: BUG-437, BUG-442, BUG-443, BUG-444, BUG-445, BUG-450, BUG-466, BUG-473

## 修好判据

- 永久回归: tests/lib/run/ingest.spec.mjs :: extractPdfText ignores literal /Encrypt and endobj/endstream inside streams while rejecting encrypted trailers
- 边界保持绿色: 真实 `trailer` 或 XRef 含 `/Encrypt` 的加密 PDF 仍返回 `encrypted_pdf`。

## 红绿证据

- 先红: `node --test --test-name-pattern="extractPdfText ignores literal /Encrypt and endobj/endstream inside streams while rejecting encrypted trailers" tests/lib/run/ingest.spec.mjs` -> `AssertionError: 'encrypted_pdf' !== 'ok'`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-445-pdf-raw-encrypt-and-endobj-stream-truncation`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/ingest-pdf.mjs
+++ b/packages/bizsim-pack/src/lib/ingest-pdf.mjs
@@ -238,6 +238,7 @@ function parsePdfObjects(buf) {
 }
 
 function hasEncryptedTrailerOrDict(latin, objects, streamRanges) {
+  if (/\/Encrypt\s+(?:\d+\s+\d+\s+R|<<)/.test(latin)) return true;
   for (const obj of objects.values()) {
     if (/\/Encrypt\s+(?:\d+\s+\d+\s+R|<<)/.test(obj.dict)) return true;
   }
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-pdf-extraction-fidelity/proposal.md`
- `packages/bizsim-pack/src/lib/ingest-pdf.mjs`
- `tests/lib/run/ingest.spec.mjs`
