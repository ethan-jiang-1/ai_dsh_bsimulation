---
status: 修就绪
opened: 2026-12-21
severity: P0
source: contract
fix: 2026-12-21-round2-case-truth-hardening
family: round2-case-truth-hardening
---

# BUG-862: PDF object scan re-scans endstream to EOF for every object (O(n²))

## 症状

40,000 个最小对象（`1 0 obj\n<< /Length 0 >>\nstream\nX\n` 重复，1,320,009 B）的 PDF 让 `extractPdfText` 跑 57 秒；20,000 对象 / 660,009 B 为 3.8 s，5,000 → 228 ms，10,000 → 950 ms，呈二次方。Round 1 移除 lazy regex 后该扫描路径仍存在。

## 根因

`parsePdfObjects` → `resolveStreamBounds` 对每个对象做 `latin.indexOf('endstream', streamStart)`，找不到时再 `latin.indexOf('endobj', streamEnd)`。`/Length 0` 且文件里没有 `endstream`/`endobj` 时，每个对象都从自己的位置扫到文件末尾；对象头 regex 只向前推进一个对象头。

## 复现

`node --import tsx runtime/round2-hunt/parsers-containment/poc-06-pdf-object-scan-quadratic.ts 40000`

```text
20000 objs / 660009 B = 3.8s    40000 objs / 1320009 B = 57s
5000=228ms  10000=950ms
```

## 本该红的检查

Round 1 的 PDF ReDoS 回归只用了 `'1 0 obj '.repeat(200000)`（没有 `stream` 关键字），`resolveStreamBounds` 的 `indexOf` 从未被计时；没有无 `endstream`/`endobj` 的缩放用例。

## 修复编组

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/run/round2-parser-budgets.e2e.ts :: `PDF object bounds do not rescan the file per object`
- 必须保持：合法 PDF 对象/流文本抽取。

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/ingest-pdf.ts`（`parsePdfObjects` / `resolveStreamBounds`）
- 契约：`openspec/changes/archive/2026-12-20-bounded-untrusted-parsing/proposal.md`
