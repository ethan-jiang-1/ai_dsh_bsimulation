---
status: 调查中
opened: 2026-12-23
severity: P0
source: contract
fix: none
family: round6-pdf-parser-bounds
---

# BUG-1018: Triple PDF `/Encrypt` detection bypass (no-space dict, hex name escape, >64B trailer gap)

## 症状

`extractPdfText` 应该将所有加密 PDF 分类为 `encrypted_pdf`。但以下三种合法 PDF 写法均绕过加密检测并返回正文：
1. `/Encrypt` 与 `<<` 之间无空白：`trailer<</Size 5/Root 1 0 R/Encrypt<</Filter/Standard/V 2/R 3>>>>`
2. PDF 规范允许的十六进制名称转义：`trailer << /Size 6 /Root 1 0 R /Encr#79pt 5 0 R >>`
3. `trailer` 关键字与 `<<` 之间存在超过 64 字节空白：`trailer` + 70 个空格 + `<</Size 5 /Root 1 0 R /Encrypt 5 0 R>>`

三者实测均返回 `{ status: 'ok', text: 'Secret Revenue', pageCount: 1, charCount: 13 }`，而非 `{ status: 'encrypted_pdf', text: '', pageCount: 0, charCount: 0 }`。

## 根因

`hasEncryptedTrailerOrDict` 与 `ENCRYPT_ENTRY_RE`（`packages/bizsim-pack/src/lib/ingest-pdf.ts`）存在三处脆弱假设：
1. `ENCRYPT_ENTRY_RE = /\/Encrypt\s+(?:\d+\s+\d+\s+R|<<)/` 强制要求 `\s+`，导致紧贴的 `/Encrypt<<` 不匹配。
2. 直接使用 `latin.includes('/Encrypt')` 与字面量正则，未对 PDF 名称对象执行 `#XX` 十六进制解码（ISO 32000-1 §7.3.5）。
3. `dictAt = latin.slice(pos, pos + 65).indexOf('<<')` 且 `dictAt < 64` 限制了 `trailer` 后的空白/注释距离。

边界：流内容内部出现的字面量 `trailer` 或 `/Encrypt` 字符串仍必须被 `insideStreamRange` 忽略，不能误报为加密 PDF。`BUG-933` 仅限制了 trailer 扫描的字典读取长度，未修复上述三种绕过。

## 复现

构造最小 PDF 含流 `BT (Secret Revenue) Tj ET`，分别附加上述三种 trailer 形式并调用 `extractPdfText(buf)`：
- Observed (all 3): `{ status: 'ok', text: 'Secret Revenue', pageCount: 1, charCount: 13 }`
- Expected (all 3): `{ status: 'encrypted_pdf', text: '', pageCount: 0, charCount: 0 }`

## 本该红的检查

现有加密 PDF 回归用例仅覆盖标准格式 `trailer << /Encrypt 5 0 R >>`，未测试紧贴分隔符、名称 `#XX` 转义和超长空白间隔。

## 修复编组

- 编组: cluster
- 共同契约: PDF 解析器（`packages/bizsim-pack/src/lib/ingest-pdf.ts`）必须对 untrusted 输入保持线性时间、正确拒绝加密文档并避免静默丢弃合法正文流。
- 同组: BUG-1016, BUG-1018, BUG-1019, BUG-1027
- 不并组: round6-ooxml-zip-ingest / round6-whatif-math-parity / round6-session-trace-fidelity（不同 owner 与契约）

## 修好判据

- 永久回归: `tests/lib/run/ingest.e2e.ts :: PDF detects /Encrypt without space, with hex escape, and after >64B trailer whitespace`
- 必须保持：未加密 PDF 正文内包含字面量 `trailer` 或 `/Encrypt` 时仍正常返回 `status: 'ok'`；trailer 扫描保持 O(N)。

## 红绿证据

- 待调查/修复后填写（`status: 调查中`）。

## 修复关联

- `packages/bizsim-pack/src/lib/ingest-pdf.ts`（`ENCRYPT_ENTRY_RE`, `hasEncryptedTrailerOrDict`）
- 本轮来源：Round 6 Lane D（PDF fuzzing）。
