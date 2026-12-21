---
status: 修就绪
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round3-case-truth-hardening
family: round3-case-truth-hardening
---

# BUG-917: bsim research record still writes a Sources row its own checkSources rejects: URL with <!-- or CR/LF

## 症状

openspec/specs/artifacts/basis/spec.md — "Every versioned run SHALL contain `basis/sources.json` and a `BASIS.md ## Sources` table naming identical unique `SRC-*` IDs with `kind`, `locator`, `owner`, `sha256` (or `not_available`), `readiness`, and `sensitivity`."

`bsim research record` accepts a URL containing `<!--` or a newline/CR (exit 0, writes all views), then `checkSources` fails: `G21: an HTML comment is never closed` (comment open) or `SRC-2 locator disagrees between ## Sources (https://example.com/a b) and basis/sources.json (https://example.com/a\nb)` (CR/LF). Observed `[comment-open] record ACCEPTED ... checkSources.ok=false`, `[newline] ... checkSources.ok=false`, `[cr] ...`.

## 根因

`research.ts:escapeMdCell` (line 81) added backtick/backslash for BUG-881 but is still a separate implementation from `ledger.ts:cell` / `brief-render.ts:cell`: it does not neutralise `<!--` / `-->`, and it folds CR/LF to a space only in the Markdown view while `basis/sources.json` keeps the original string. `basisWithSourceRow` inserts the raw comment opener into the ## Sources row.

## 复现

`pnpm exec tsx runtime/round3-hunt/grammar-owner-pair/poc-research-comment.ts`

## 本该红的检查

`tests/lib/run/round2-writer-roundtrip.spec.ts` only exercises backtick and backslash URLs. No `research record → checkSources` corpus for comment delimiters or CR/LF; `validatePlan`/`record` never rejects a URL carrying those characters.

## 修复编组

- 编组: cluster
- 共同契约: case truth 必须与 authored truth 一致、fail closed、失败无残留：client 投影、host 服务、CLI 生命周期、协议证据、grammar/gates 与仓库工具链只报告实际跑过/实际存在的证据，派生与判定等于权威状态。
- 同组: BUG-908-rerun-watermark-null-publish
- 不并组: Round 3 其他 2 个 cluster（shell / parser）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/run/round2-writer-roundtrip.spec.ts :: research record round-trips a comment delimiter or CRLF URL through checkSources
- 必须保持：Backtick and backslash URLs still round-trip; ordinary URLs unchanged.

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/research.ts`
- `packages/bizsim-pack/src/lib/ledger.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

