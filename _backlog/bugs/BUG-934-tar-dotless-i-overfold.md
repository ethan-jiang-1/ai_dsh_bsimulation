---
status: 调查中
opened: 2026-12-21
severity: P2
source: contract
fix: none
family: none
---

# BUG-934: tar full case-fold over-collides dotless ı with i (valid archive rejected)

## 症状

Round-2 BUG-865 — tar import rejects entries that collide under host case folding (and must still accept names the host keeps apart).

An archive containing `i.md` and `ı.md`: the host keeps both names (APFS), but `readTar` throws `case-insensitive duplicate tar entry: ı.md`. Observed host names (both coexist) ["i.md","ı.md"] / readTar THREW.

## 根因

`foldArchiveCase` (case-tar.ts:132-134) is `rel.normalize('NFC').toLowerCase().toUpperCase().toLowerCase()`. `toUpperCase('ı')` is `I`, so `ı.md` folds to `i.md`. BUG-865's fix made the guard over-broad for this host.

## 复现

`node --import tsx runtime/round3-hunt/parser-bounds/poc-07-tar-dotless-i-overfold.ts`

## 本该红的检查

No positive test that two names the host keeps apart stay importable; the round-2 test only asserts colliding pairs.

## 修复编组

- 编组: solo
- 不并组: BUG-865 (same case-fold guard, over-collision boundary)

## 修好判据

- 永久回归: tests/lib/run/round2-containment-residuals.spec.ts :: names the host keeps apart are not treated as a tar collision
- 必须保持：The BUG-865 ß/ss and ς/σ collision cases stay rejected.

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/case-tar.ts` (`foldArchiveCase`)
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

