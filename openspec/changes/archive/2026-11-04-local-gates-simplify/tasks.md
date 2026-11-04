# Tasks

## 1. One commit gate

- [x] 1.1 `dev/hooks/pre-commit`: remove the staged-path classifier; keep the
  vendor guard and run `pnpm verify:fast` — check: hook output has 15 gates +
  `SKIP pack-artifact, pack-install`.
- [x] 1.2 `checks/verify/verify.mjs`: remove `stagedTree`, the `tree` field, and
  the `execFileSync` import; keep `skipped` — check: report has no `tree`.
- [x] 1.3 `tests/checks/local-gates.test.mjs`: keep only the `runAllGates` skip
  behavior; delete hook-text/install-cache assertions — check: the test passes.

## 2. Direct install proof

- [x] 2.1 `tests/checks/install-gate.test.mjs`: restore the direct
  `checkPackInstall(ROOT)` test; delete `freshGate`/30-minute reuse — check:
  the test runs the gate when `pnpm test` runs.

## 3. Remove duplicate proofs

- [x] 3.1 `.github/workflows/release-canary.yml`: drop `pnpm test`; keep
  `pnpm verify` + `pnpm test:coverage` — check: the workflow still runs the
  suite once via coverage.
- [x] 3.2 Remove the real-tree assertions from `tests/checks/static-shapes.test.mjs`
  and `tests/checks/complexity.test.mjs`; keep their fixtures — check:
  `node --test tests/checks/static-shapes.test.mjs tests/checks/complexity.test.mjs`
  green.

## 4. Docs and decision

- [x] 4.1 `AGENTS.md`, `dev/README.md`, `docs/guides/60-dev-loop.md`,
  `docs/guides/64-repo-hygiene.md`, `checks/README.md`, `tests/README.md`:
  one fast commit command; pre-push/CI full; install direct — check:
  `pnpm verify` (`docs-links`, `terms`, `process`) and AGENTS ≤140 lines.
- [x] 4.2 D107 supersedes D106's classifier/reuse clauses; add the supersession
  line — check: `pnpm verify`.
- [x] 4.3 Measure: fast verify 3.2s, full verify 21.1s, full test 34.6s/983; name the unrun checks.

## Delivery Record

- 外部行为: 无产品行为；commit 统一 `verify:fast`，push/CI 全量；CI 少一次重复
  suite；install 测试直接跑 gate。
- 影响面: `dev/hooks/pre-commit`、`checks/verify/verify.mjs`、install/local-gates/
  static-shapes/complexity 测试、CI、6 处文档、D107；无 schema/产品变化。
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `pnpm verify:fast` **3.2s**（15 gates，SKIP pack）；`pnpm verify`
  **21.1s**（17 gates PASS）；`pnpm test` **34.6s / 983 pass**（install 24.3s，
  与 suite 并发）；`pnpm openspec:check` PASS；目标测试 12/12。
- 未执行的检查: CI workflow 本体未在 GitHub 上跑（只改了重复行）；
  `test:coverage` 未跑（无产品代码变化）；pre-push 的首次执行在最终 push。

## Deviation Register

- install duplicate at push/CI: accepted for this change; removing it needs a
  spec-trace `gate:` proof format. Basis: keep the `distribution` proof intact.
