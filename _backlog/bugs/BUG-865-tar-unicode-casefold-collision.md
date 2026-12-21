---
status: 调查中
opened: 2026-12-21
severity: P1
source: contract
fix: none
family: none
---

# BUG-865: tar duplicate guard uses JS lowercase, not full case-fold (ß/ss, ς/σ collide on APFS)

## 症状

`readTar` 同时接受 `notes/aß.md` 与 notes/ass.md（以及 `ς`/`σ`）；在 macOS APFS 上它们是同一个 inode。`importCase` 按内存 Map 校验两条哈希后写盘，结果目录只剩 `aß.md`，内容变成 `CONTENT-FOR-SS\n`（eszett 条目被覆盖），manifest 却仍列出两条不同哈希的条目 → 导入后静默丢文件。

## 根因

BUG-829 的碰撞守卫用 `rel.normalize('NFC').toLowerCase()`；JS 的 toLowerCase 不做完整 Unicode case-fold：`ß` 仍 `ß`（≠ `ss`），`ς` 仍 `ς`（≠ `σ`）。宿主 APFS 的大小写不敏感比较认为它们相同，写入时后者覆盖前者。需要在写盘前按宿主实际折叠（或 full case-fold）拒绝，而不是仅 NFC/lowercase。

## 复现

`node --import tsx runtime/round2-hunt/parsers-containment/poc-04-tar-unicode-casefold-collision.ts`

```text
readTar accepted both entries: true true
imported dir entries ["aß.md"]; notes/aß.md => "CONTENT-FOR-SS\n"
manifest lists notes/aß.md and notes/ass.md (different hashes)
```

## 本该红的检查

Round 1 只覆盖 café 的 NFC/NFD；没有 `ß`/`ss`、`ς`/`σ` 的 full case-fold 矩阵，也没有「导入后 manifest 列出的每个文件都存在且哈希等于 manifest」的读回断言。

## 修复编组

- 编组: solo
- 不并组: BUG-829: 旧 NFC/NFD 冲突已修；此卡是完整 case-fold 缺口

## 修好判据

- 永久回归: tests/lib/run/round2-containment-residuals.spec.ts :: `tar import rejects entries that collide under host case folding`
- 必须保持：NFC/NFD 冲突拒绝、合法 tar 导入哈希校验。

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/case-tar.ts`（重复/碰撞守卫）
- `packages/bizsim-pack/src/lib/case-export.ts`（`importCase` 写盘与 manifest 校验）
- 契约：`openspec/specs/run/lifecycle/spec.md` 归档导入 · BUG-829 契约
