---
status: 修就绪
opened: 2026-12-23
severity: P0
source: contract
fix: round6-parser-and-math-hardening
family: round6-pdf-parser-bounds
---

# BUG-1016: PDF `bfrange` unclosed `[` regex triggers quadratic ReDoS bypassing `MAX_PDF_PARSE_STEPS`

## 症状

共享解析契约要求所有 untrusted 文档解码器对输入规模保持线性并在超预算时 fail closed。构造一个仅几百字节压缩流的 PDF ToUnicode CMap，在 `beginbfrange ... endbfrange` 内重复 `<0001> <0002> [` 时，`extractPdfText` 耗时随重复次数呈二次方增长且绕过 `MAX_PDF_PARSE_STEPS`：
- `n=1000` (103B compressed): `6.8ms`
- `n=2000` (132B compressed): `13.7ms`
- `n=4000` (188B compressed): `49.9ms`
- `n=8000` (305B compressed): `246.7ms`
- `n=16000` (537B compressed, 936B PDF): `818.1ms`

预期：解析耗时对输入线性，或在超出 `MAX_PDF_PARSE_STEPS` 时立即以 `corrupt_pdf` fail closed。

## 根因

`parseToUnicodeCMap`（`packages/bizsim-pack/src/lib/ingest-pdf.ts`）中的 `rangeRe = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(?:\[([\s\S]*?)\]|<([0-9a-fA-F]+)>)/g` 在遇到未闭合的 `[` 时，懒惰量词 `[\s\S]*?` 会回溯扫描至 `body` 末尾以确认不存在 `]`。该回溯完全发生在单次 `body.matchAll(rangeRe)` 正则引擎调用内部，不会触发 `budget.chargeSteps()`。

边界：正常闭合的 `bfrange` 数组形式（`[<0041> <0042>]`）和区间形式（`<0041>`）必须保持原有映射语义；`BUG-928`（重叠区间索引）、`BUG-929`（`cmapBlocks` 外层正则）、`BUG-930`（长目标字符串放大）未覆盖 `rangeRe` 内层 `[...]`。

## 复现

将以下内容经 FlateDecode 压缩作为字体的 `/ToUnicode` 流传入 `extractPdfText(pdf)`：

```text
begincmap
beginbfrange
<0001> <0002> [<0001> <0002> [...（重复 8000 或 16000 次）
endbfrange
endcmap
```

实测输出：
- Observed: `n=8000: 246.7ms (compressed=305B, totalPdf=704B)`；`n=16000: 818.1ms (compressed=537B, totalPdf=936B)`
- Expected: 线性耗时（< 5ms）或抛出 `corrupt_pdf` 预算错误。

## 本该红的检查

现有 `tests/lib/run/round2-parser-budgets.e2e.ts` 仅验证了重叠 `bfrange` 与外层 `cmapBlocks` 未闭合块，未对 `beginbfrange` 内重复未闭合 `[` 做时间缩放断言。

## 修复编组

- 编组: cluster
- 共同契约: PDF 解析器（`packages/bizsim-pack/src/lib/ingest-pdf.ts`）必须对 untrusted 输入保持线性时间、正确拒绝加密文档并避免静默丢弃合法正文流。
- 同组: BUG-1016, BUG-1018, BUG-1019, BUG-1027
- 不并组: round6-ooxml-zip-ingest / round6-whatif-math-parity / round6-session-trace-fidelity（不同 owner 与契约）

## 修好判据

- 永久回归: tests/lib/run/round2-parser-budgets.e2e.ts :: PDF bfrange with repeated unclosed brackets stays linear
- 必须保持：正常闭合的 array/range 形式 `bfrange` 映射结果不变，重叠区间仍为线性。

## 红绿证据

- 待调查/修复后填写（`status: 调查中`）。

## 修复关联

- `packages/bizsim-pack/src/lib/ingest-pdf.ts`（`parseToUnicodeCMap`）
- `tests/lib/run/round2-parser-budgets.e2e.ts`
- 本轮来源：Round 6 Lane D（parser fuzzing）。
