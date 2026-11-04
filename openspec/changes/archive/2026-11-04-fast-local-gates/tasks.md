# Tasks

## 1. Fast verify

- [x] 1.1 `runAllGates(root, gateList, { skip })` filters named gates and returns
  `skipped`; `verify.mjs --skip-pack` selects only `pack-artifact` and
  `pack-install` — check: the new test proves the filter and the full list is
  unchanged.
- [x] 1.2 `pnpm verify:fast` script; report records `skipped`; CLI prints `SKIP`
  — check: `pnpm verify:fast` prints `SKIP pack-artifact, pack-install` and the
  report has the same array.

## 2. Tiered hooks

- [x] 2.1 `dev/hooks/pre-commit` classifies staged paths: docs/intent/archive →
  `pnpm verify:fast`; everything else → full `verify` + `test` — check:
  `tests/checks/local-gates.test.mjs` asserts both branches and the executable
  bit.
- [x] 2.2 `dev/hooks/pre-push` runs full `pnpm verify` + `pnpm test` — check:
  the test asserts the file is executable and names both commands.
- [x] 2.3 Keep `tests/checks/install-gate.test.mjs` and make it reuse a fresh
  `pack-install` result for the same tree (30-minute window); update
  `tests/README.md` and `checks/README.md` so the execution is named once —
  check: the test asserts the reuse path and the real fallback.

## 3. Internalize

- [x] 3.1 `dev/README.md` + `docs/guides/60-dev-loop.md` + `AGENTS.md` +
  `docs/guides/64-repo-hygiene.md` describe the tiers and the one install owner
  — check: `pnpm verify` (`docs-links`, `terms`, `process`).
- [x] 3.2 One `docs/decisions.md` row (D106) — check: `pnpm verify`.
- [x] 3.3 Measure and record: fast verify, full test (install reused), full
  verify; name the unrun checks.

## Delivery Record

- 外部行为: 无产品行为变化；`pnpm verify:fast` 是文档提交的快速门，pre-push/CI
  仍跑完整 verify + test。
- 影响面: `checks/verify/verify.mjs`、`checks/gates/index.mjs`、`package.json`、
  `dev/hooks/pre-commit`、新 `dev/hooks/pre-push`、
  `tests/checks/local-gates.test.mjs`、复用化的 `tests/checks/install-gate.test.mjs`、
  `tests/README.md`、`checks/README.md`、`dev/README.md`、`docs/guides/60-dev-loop.md`、
  `docs/guides/64-repo-hygiene.md`、`AGENTS.md`、D106。
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `pnpm verify:fast` **7.1s**（15 gates，SKIP pack-artifact/install）；
  `pnpm verify` **25.6s**（17 gates PASS）；`pnpm test` **39.8s / 987 pass**，
  install 测试 **66ms**（复用 verify report 的 pack-install）；
  `tests/checks/local-gates.test.mjs` 通过。
- 未执行的检查: pre-push hook 的首次真实执行在下一次 push；`pnpm test:coverage`
  未跑（本 change 无产品代码变化，coverage baseline 不受影响）。

## Deviation Register

- none: 无偏离；未按路径选测试文件，未缓存 gate 结果。
