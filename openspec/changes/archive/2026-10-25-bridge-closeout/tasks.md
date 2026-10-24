# Tasks

## 1. Red tests

- [x] 1.1 Add a dated-archive close case to `tests/checks/backlog-move.test.mjs`; confirm it fails with `change not found`.
- [x] 1.2 Add a three-change card case; confirm the first link is currently overwritten.
- [x] 1.3 Add an idempotency case and an existing-archive-target case.
- [x] 1.4 Add a temp-root wrapper case for check → archive → index → link/close (or a pure closeout function if the CLI is unavailable in the fixture).

## 2. Implementation

- [x] 2.1 Add `resolveChange` to `checks/gates/lib.mjs`; use it in `checks/gates/openspec.mjs` and `checks/backlog/move.mjs`.
- [x] 2.2 Replace `setChangeLink` with an identity-based link writer; support repeated/comma `--change`.
- [x] 2.3 Guard the archive rename against an existing target.
- [x] 2.4 Add `checks/openspec/archive-change.mjs` and the `openspec:archive` package script.
- [x] 2.5 Write status from location (`proposed` / `applied` / `archived <date>`).

## 3. Docs and closeout

- [x] 3.1 Update method Step 5 to use the wrapper, the dated archive name, and `--skip-specs`.
- [x] 3.2 Run `pnpm test`, `pnpm verify`, `pnpm openspec:check`; regenerate the archive index.
- [x] 3.3 Fill the Delivery Record with the commands that actually ran.
- [x] 3.4 Archive `bridge-closeout` with `--skip-specs`; close `BUG-003` as `已落修`/`已修`.

## Delivery Record

- 外部行为: 归档后的 change 可由 stem 解析（含 `YYYY-MM-DD-` 前缀）；多 change 卡片按 id 更新链接且不覆盖；archived 目标已存在时拒绝；`pnpm openspec:archive` 串起 check → archive → index → card link/close。
- 影响面: `checks/gates/lib.mjs` 的共享 resolver、`checks/backlog/move.mjs` 的链接/归档路径、`checks/openspec/archive-change.mjs` 新 wrapper、method Step 5、`checks/README.md`、dev-loop 命令。
- 实际跑了什么: `node --test tests/checks/backlog-move.test.mjs tests/checks/archive-change.test.mjs`（15/15 pass）；`pnpm openspec:check` PASS；`pnpm verify` 9/9 PASS；`pnpm test` 368/368 pass。
- 未执行的检查: 没有真实 archived product change 需要 wrapper 归档；本次只验证 temp-root 与测试夹具。

## Deviation Register

- deviation: the first archive attempt ran with task 3.4 still open; the closeout audit caught it. Fixed by checking 3.4, adding an open-task guard to `checks/openspec/archive-change.mjs`, and adding a negative test. Basis: archive closeout must not be incomplete. Landing: wrapper + `tests/checks/archive-change.test.mjs`.
- none: otherwise; the red tests failed as expected before the fix (dated archive: `change not found`; multi-change: first link overwritten; target guard: missing).

