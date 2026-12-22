---
status: 调查中
opened: 2026-12-23
severity: P1
source: contract
fix: none
family: round6-ooxml-zip-ingest
---

# BUG-1029: ZIP readers accept encrypted flag (returning ciphertext), bogus CRC, wrong `uncompSize`, and duplicate entry names

## 症状

仓库内两个 ZIP 解析器（`readZipEntries` 与 `diagnoseExportZip` 的 `readZipJsonlEntries`）均未校验关键归档完整性与安全字段：
1. `readZipEntries` 接受含加密标志位（`flag=0x0001`）、伪造 CRC（`0xdeadbeef`）、不匹配 `uncompSize`（1 vs 实际字节数）及重复条目名 `a.txt` 的归档，静默返回后者 `[ [ 'a.txt', 'shadowed-second' ] ]`。
2. `diagnoseExportZip` 接受含加密标志位（`method=0, flag=0x0001`）的 `session.v4.jsonl`，将密文当作有效条目解析并返回 `[ { id: 's1', events: 1 } ]`。

## 根因

`packages/bizsim-pack/src/lib/ingest-zip.ts` 与 `packages/bizsim-pack/src/lib/trajectory-diagnose.ts` 的 `extractZipEntry` / `readZipJsonlEntries` 均未检查：
- 通用标志位 bit 0（加密条目，必须 fail closed 拒绝）；
- CRC32 与解压后字节校验；
- 实际解压长度与 central directory `uncompSize` 一致性；
- 重复规范化条目名（`entries.set(name, data)` 静默覆盖前项）。

边界：合法未加密的 `.docx`/`.pptx`/`.xlsx`/export ZIP（含标准 method 0/8）必须继续正常解析。

## 复现

1. 构造含两个 `a.txt` 条目的 ZIP（首项 `flag=0x0001, crc=0xdeadbeef, uncompSize=1`，次项 `a.txt` 覆盖），调用 `readZipEntries(badZip)`：
   - Observed: `[ [ 'a.txt', 'shadowed-second' ] ]`（无错误）
   - Expected: 抛出 `corrupt_archive` 错误。
2. 构造含 `session.v4.jsonl`（`method=0, flag=0x0001`）的 ZIP，调用 `diagnoseExportZip(encZip)`：
   - Observed: `encrypted export ZIP accepted: [ { id: 's1', events: 1 } ]`
   - Expected: 拒绝加密条目并抛出错误。

## 本该红的检查

现有 ZIP 测试仅验证路径穿越、条目数与解压总字节上限，未对加密标志、CRC、尺寸一致性及重名条目做负例测试。

## 修复编组

- 编组: cluster
- 共同契约: OOXML / ZIP / 文本表格解析器（`ingest-ooxml.ts`、`ingest-zip.ts`、`ingest.ts`）必须 bounded、fail-closed 拒绝不安全归档，且不得静默篡改或错位数据。
- 同组: BUG-1017, BUG-1026, BUG-1028, BUG-1029
- 不并组: round6-pdf-parser-bounds / round6-whatif-math-parity / round6-session-trace-fidelity（不同 owner 与契约）

## 修好判据

- 永久回归: `tests/lib/run/ingest.e2e.ts :: readZipEntries rejects encrypted entries, CRC/size mismatch, and duplicate names`
- 永久回归: `tests/lib/run/trajectory-diagnose.e2e.ts :: diagnoseExportZip rejects encrypted ZIP entries`
- 必须保持：正常未加密 OOXML 与 export ZIP 解析不受影响。

## 红绿证据

- 待调查/修复后填写（`status: 调查中`）。

## 修复关联

- `packages/bizsim-pack/src/lib/ingest-zip.ts`（`readZipEntries`, `extractEntryData`）
- `packages/bizsim-pack/src/lib/trajectory-diagnose.ts`（`readZipJsonlEntries`, `extractZipEntry`）
- 本轮来源：Round 6 Lane D（ZIP fuzzing）。
