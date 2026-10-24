# Tasks

## 1. Red tests

- [ ] 1.1 Add a dated-archive close case to `tests/checks/backlog-move.test.mjs`; confirm it fails with `change not found`.
- [ ] 1.2 Add a three-change card case; confirm the first link is currently overwritten.
- [ ] 1.3 Add an idempotency case and an existing-archive-target case.
- [ ] 1.4 Add a temp-root wrapper case for check → archive → index → link/close (or a pure closeout function if the CLI is unavailable in the fixture).

## 2. Implementation

- [ ] 2.1 Add `resolveChange` to `checks/gates/lib.mjs`; use it in `checks/gates/openspec.mjs` and `checks/backlog/move.mjs`.
- [ ] 2.2 Replace `setChangeLink` with an identity-based link writer; support repeated/comma `--change`.
- [ ] 2.3 Guard the archive rename against an existing target.
- [ ] 2.4 Add `checks/openspec/archive-change.mjs` and the `openspec:archive` package script.
- [ ] 2.5 Write status from location (`proposed` / `applied` / `archived <date>`).

## 3. Docs and closeout

- [ ] 3.1 Update method Step 5 to use the wrapper, the dated archive name, and `--skip-specs`.
- [ ] 3.2 Run `pnpm test`, `pnpm verify`, `pnpm openspec:check`; regenerate the archive index.
- [ ] 3.3 Fill the Delivery Record with the commands that actually ran.
- [ ] 3.4 Archive `bridge-closeout` with `--skip-specs`; close `BUG-003` as `已落修`/`已修`.

## Delivery Record

- 外部行为: 尚未执行；Open commit 只落 shape 与测试计划。
- 影响面: close resolver、多 change link 写入、archive wrapper、method Step 5。
- 实际跑了什么: 尚未运行；Land commit 更新。
- 未执行的检查: `pnpm test`、`pnpm verify`、`pnpm openspec:check`（Land commit 执行）。

## Deviation Register

- none: no deviation at open; update at land.
