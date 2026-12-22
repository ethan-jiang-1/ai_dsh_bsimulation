# Proposal: closeout-metabolism-and-budget-guard

## Why

Between 2026-11-25 and 2026-12-22, the same closeout-latency failure recurred at least six times because quality had hard ratchets while closeout speed, governance-doc weight, single-spec runtime regressions, and router single-truth consistency had zero telemetry, budgets, or rejected-route memory. This final wave installs permanent immunity.

## 可观察断言

- 入口: `pnpm probe:closeout`、`checks/gates/process.ts`、`tests/checks/verify/verify-entry.test.ts`、`openspec/rejected/repo.md`（`R-061`）
- 看到: `pnpm probe:closeout` 只读报告收尾墙钟、收据命中率、`verify` 耗时与慢 `.spec.ts` 软预算、纯流程提交占比（默认 exit 0，`--strict` 仅超软预算 exit 1）；`process.ts` 强制限制 `bug-fix.md` / `issues-to-openspec.md` 披露预算；`verify-entry.test.ts` 锁死单一 `lane-router.ts` 路由；退役手拼英文数字计数测试并瘦身方法文档；晋升 `R-061`。
- 反例: 超软预算合成 fixture 下 `probe:closeout` 报告违例（`--strict` exit 1）；`bug-fix.md` 超 260 非空行或 `issues-to-openspec.md` 超 200 非空行时 `checkProcess` 变红。

## What Changes

- Create `probes/analyze/closeout.ts` (`package.json#scripts.probe:closeout`, pure `show` surface per `R-051`) and `tests/checks/analyze/closeout-probe.test.ts` (incl. `known-bad` over-budget fixture).
- Add disclosure budgets in `checks/gates/process.ts` (`openspec/methods/bug-fix.md <= 260` non-empty lines, `openspec/methods/issues-to-openspec.md <= 200` non-empty lines) with negative tests in `tests/checks/gates/repo-gates.test.ts`, and add single-truth `lane-router.ts` parity guard in `tests/checks/verify/verify-entry.test.ts`.
- Retire the spelled-out English suite counter (`twenty`..`seventy`) in `tests/contracts/doc-structure.spec.ts` and count-free phrasing in `tests/contracts/README.md`.
- Slim `openspec/methods/bug-fix.md` (`<= 250` non-empty lines), `openspec/methods/issues-to-openspec.md` (`<= 190` non-empty lines), and `docs/engineering/testing.md` while keeping all contract markers and zero contradictions.
- Promote `R-061` in `openspec/rejected/repo.md` (staying well under 35 KB).
- Update `probes/analyze/README.md`, `tests/checks/README.md`, and Wave 3 archived link in `_backlog/research/2026-12-22-closeout-tail-anatomy/README.md`.
- 明确不做：不修改 `vendor/dsh/`，不修改 `packages/bizsim-pack/`，不放松任何质量基线 JSON 文件，不新增站立台账或门禁。

## Capabilities

### New Capabilities

- none: repository telemetry, governance budgets, and rejected-route memory (`skip_specs: true`; no external product capability contract changes)

### Modified Capabilities

- none: repository governance layer only

## Impact

- Owner files: `probes/analyze/closeout.ts`, `tests/checks/analyze/closeout-probe.test.ts`, `package.json`, `checks/gates/process.ts`, `tests/checks/gates/repo-gates.test.ts`, `tests/checks/verify/verify-entry.test.ts`, `tests/contracts/doc-structure.spec.ts`, `tests/contracts/README.md`, `openspec/methods/bug-fix.md`, `openspec/methods/issues-to-openspec.md`, `docs/engineering/testing.md`, `openspec/rejected/repo.md`, `probes/analyze/README.md`, `tests/checks/README.md`, `_backlog/research/2026-12-22-closeout-tail-anatomy/README.md`
- Compatibility: existing gates, lane SSOT, and contract assertions remain green; `probe:closeout` is read-only and exits 0 unless `--strict` is requested.
- Acceptance: `pnpm verify --strict-warnings`, `pnpm test:checks`, `pnpm test:docs`, `pnpm openspec:rejected --domain repo`, `pnpm probe:closeout`, independent review, and archive via `pnpm closeout -- --apply`.

## Decomposition

- source_issue: `2026-12-22-closeout-metabolism-and-budget-guard`
- change_count: 1
- this_change: `closeout-metabolism-and-budget-guard`
- carried_issues: none
- why_this_many: Telemetry probe, disclosure/parity guards, doc slimming, and `R-061` form one cohesive anti-recurrence immunity layer.
- not_split_because: All four pieces prevent the same closeout-bloat recurrence and close in one `pnpm closeout -- --apply` pass.
- landing_order: 1/1

## Change Focus

- primary owner: `probes/analyze/closeout.ts`
- seam: gate
- bounded question: How do we keep closeout fast, slim, and single-truth over time without creating another standing ledger or weakening any quality gate?
- adjacent contracts: `checks/gates/process.ts`, `openspec/rejected/repo.md`, `tests/checks/verify/verify-entry.test.ts`, `tests/contracts/doc-structure.spec.ts`
- evidence seam: `tests/checks/analyze/closeout-probe.test.ts`, `tests/checks/gates/repo-gates.test.ts`, `tests/checks/verify/verify-entry.test.ts`
- not in scope: `vendor/dsh/`, `packages/bizsim-pack/`, baseline JSON relaxation
- triggered policies: none (`CHARTER.md` §7, §8, §13, `R-049`, `R-051`, `R-052`, `R-053`, `R-058` respected)

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `probes/analyze/closeout.ts`
- discovery entry: `pnpm probe:closeout`
- earliest capture layer: `tests/checks/analyze/closeout-probe.test.ts`
