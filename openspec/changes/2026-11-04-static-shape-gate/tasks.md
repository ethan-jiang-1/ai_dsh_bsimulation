# Tasks

## 1. Red test and gate

- [x] 1.1 Add `tests/checks/static-shapes.test.mjs`: a fixture that reads an
  undeclared option, and a declared call site with an unknown key, both fail
  `checkStaticShapes`; a clean fixture passes — check: the two red fixtures fail
  before the fixes and pass after.
- [x] 1.2 Add `checks/gates/static-shapes.mjs` with `checkStaticShapes(root,
  { files, types, tscPath })`; spawn `tsc` with the explicit product list and
  lax flags — check: it reported the real 11 errors before the fixes, and a
  missing `tsc` is a gate error rather than a crash.
- [x] 1.3 Register `static-shapes` in `checks/gates/index.mjs`; add
  `checks/verify/typecheck.mjs` and `pnpm typecheck` — check: `pnpm typecheck`
  reported the 11 errors and now exits 0.

## 2. Fix the 11 shape sites

- [x] 2.1 `case-archive.mjs` `purgeCase` option shape; `archive.mjs` call site
  follows — check: `archive.mjs:34` error gone.
- [x] 2.2 `createCase` option shape and the `routes.mjs` call site — check: the
  three `new-case.mjs` errors and the `routes.mjs` error gone.
- [x] 2.3 `enterSession` option shape in `host/workspace.mjs`; `assertWorkspace`
  option shape in `lib/workspace.mjs` — check: four errors gone.
- [x] 2.4 `start.mjs` signal narrowing — check: the last error gone;
  `pnpm typecheck` is 0.

## 3. Proof and docs

- [x] 3.1 The real product passes `checkStaticShapes` in `tests/checks/` —
  check: `pnpm test` green.
- [x] 3.2 `checks/README.md` names the new gate, the entry, and the client/vendor
  exclusion; one `docs/decisions.md` row records the lax-check policy and its
  limit — check: `pnpm verify` (`docs-links`, `terms`, `process`).
- [x] 3.3 Fill the Delivery Record with what actually ran; name unrun checks.

## Delivery Record

- 外部行为: 无产品行为变化；`pnpm verify` 增加 `static-shapes`，`pnpm typecheck`
  是同一检查的快速入口。
- 影响面: `checks/gates/static-shapes.mjs`、`checks/verify/typecheck.mjs`、
  `checks/gates/index.mjs`、`package.json`、6 个产品文件的 JSDoc 声明、
  `checks/README.md`、D103；不改 schema/状态/命令输出。
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `pnpm typecheck` 0 条错误；`pnpm verify` 16 gates PASS
  （`static-shapes` 2026ms）；`pnpm test` 956/956 pass；两条负例 fixture 分别
  触发 TS2339/TS2353；missing-tsc fixture 走 gate error；修复前真实产品报 11 条。
- 未执行的检查: `pnpm test:coverage` 未跑（本 change 不改产品覆盖范围）；
  `pnpm export-dist` 未跑（无包内容/版本变化）。

## Deviation Register

- none: 无偏离；`noImplicitAny` 未打开，client/vendor 未纳入，均按 design 的
  non-goal。

- open+landing in one commit: the change references the new gate/test files, and
  `docs-links`/`pack-artifact` require them to exist and be tracked; no check was
  skipped. Basis: the pre-commit hook runs `verify` on the working tree.
