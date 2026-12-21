---
status: 修就绪
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round3-case-truth-hardening
family: round3-case-truth-hardening
---

# BUG-926: coverage:gate --update accepts a partial lcov, drops 120 per-file ledger entries, exits 0; baseline-guard does not flag it

## 症状

checks/verify/coverage.ts:13 — "`--update` # record host floors (never lower)"; docs/engineering/testing.md:262 — the baseline anti-relaxation guard must guard `coverage-baseline.json` "against silent loosening (lowered branch floors, raised uncovered limits, …)".

`checks/verify/coverage.ts --update` with a 1-file lcov rewrites `checks/quality/coverage-baseline.json` from 121 host entries to 1, prints "coverage: host baseline updated with 1 file(s)" and exits 0. The next gate run fails with 123 errors ("no coverage record"), and `baselineRelaxationProblems` returns [] for the 120-entry deletion. Observed before=121 after=1, gate exit 1.

## 根因

`coverage.ts` L48-62 (`--update`) calls `baselineFrom(records, previous, { scope, productFiles: files })` with whatever lcov it was given and writes the result. `baselineFrom` (coverage-gate.ts L186-194) builds files only from the report records and copies no previous entry for a missing file; no check that the lcov covers every product file. `baseline-guard.ts` L255-259 does `if (!currEntry) continue` for missing base entries.

## 复现

`bash runtime/round3-hunt/dev-tooling/probe-coverage-update-partial.sh`; `node_modules/.bin/tsx runtime/round3-hunt/dev-tooling/probe-coverage-update-guard.ts`

## 本该红的检查

`tests/checks/quality/coverage-gate.test.ts` only calls baselineFrom with records that cover the asserted files; no --update with an lcov that omits product files (or is empty), and no relaxation test deleting a files entry.

## 修复编组

- 编组: cluster
- 共同契约: case truth 必须与 authored truth 一致、fail closed、失败无残留：client 投影、host 服务、CLI 生命周期、协议证据、grammar/gates 与仓库工具链只报告实际跑过/实际存在的证据，派生与判定等于权威状态。
- 同组: BUG-908-rerun-watermark-null-publish
- 不并组: Round 3 其他 2 个 cluster（shell / parser）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/checks/quality/coverage-gate.test.ts :: coverage --update refuses a partial lcov and leaves the ledger intact
- 必须保持：Full-lcov --update and the normal coverage gate stay green.

## 红绿证据

未修（调查中）。

## 修复关联

- `checks/verify/coverage.ts`
- `checks/quality/coverage-gate.ts`
- `checks/quality/baseline-guard.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

