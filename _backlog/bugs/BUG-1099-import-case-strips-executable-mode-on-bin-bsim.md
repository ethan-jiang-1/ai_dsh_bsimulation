---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: round7-gates-cli-and-unit-truth
family: none
---

# BUG-1099: importCase hardcodes 0o644 and strips executable bit from bin/bsim

## 症状

Every case restored via `exportCase` → `importCase` loses the executable permission bit on `bin/bsim` (`0o755 → 0o644`), breaking `./bin/bsim`.

## 根因

`packages/bizsim-pack/src/lib/case-export.ts` (`importCase`) hardcodes `const mode = 0o644` for every extracted entry instead of preserving executable mode on `bin/bsim`. Boundary: regular data files remain `0o644`.

## 复现

`initRun` → `exportCase` → `importCase`:
- `bin/bsim` mode before/after: `755 -> 644`.

## 本该红的检查

缺少 `exportCase` → `importCase` 往返可执行位测试（RE-31 Roundtrip PBT）。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/case/case-export.spec.ts` :: `preserves executable bit on bin/bsim across export/import roundtrip`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/src/lib/case-export.ts` (`importCase`)
- 来源：Round 7 Hunter #3。
