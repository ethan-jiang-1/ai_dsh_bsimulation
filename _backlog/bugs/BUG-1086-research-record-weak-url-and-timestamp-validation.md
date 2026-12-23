---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: round7-gates-cli-and-unit-truth
family: none
---

# BUG-1086: bsim research record accepts bare "https://" and "1" as valid ISO-8601 timestamp

## 症状

`bsim research record` writes corrupt provenance (`url: "https://"`, `retrieved_at: "1"`) into `results.json` / `sources.json` / `BASIS.md` with exit `0`.

## 根因

`packages/bizsim-pack/scripts/bsim/commands/research.ts` (`record.run`) validates URL with `/^https:\/\//` instead of `new URL()` + hostname/control-char checks, and validates timestamp with `!Number.isNaN(Date.parse(retrievedAt))` (V8 parses `"1"` as year 2001). Boundary: valid HTTPS URLs and strict ISO-8601 timestamps stay accepted.

## 复现

`cliMain(["research", "record", runA, "--url", "https://", "--sha256", "a".repeat(64), "--retrieved-at", "1", "--license", "MIT", "--freshness", "2026", "--quality", "high"])` → exit `0`, stored `url: "https://"`, `retrieved_at: "1"`.

## 本该红的检查

`research record` 测试缺少畸形 URL 与宽松 `Date.parse` 字符串反例。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: tests/cli/research.e2e.ts（待修时落测） :: `rejects hostless URLs and non-ISO timestamps in research record`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/scripts/bsim/commands/research.ts` (`record.run`)
- 来源：Round 7 Hunter #2。
