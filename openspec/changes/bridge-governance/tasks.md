# Tasks

## 1. Red tests

- [ ] 1.1 Add a process test: an active change delta registers a new capability without a spec directory.
- [ ] 1.2 Add an archive-index test for A/M/R and a 6-block move.
- [ ] 1.3 Add an envelope test: total A+M+R > 6 fails; a pure 10-REMOVED change fails.
- [ ] 1.4 Add a doc-contract or stale-phrase test for the retired “40 archived” claim and the canonical split rule.

## 2. Implementation

- [ ] 2.1 Add `checks/openspec/delta.mjs`; use it in `checkChangeShape` and `renderArchiveIndex`.
- [ ] 2.2 Extend `process.mjs` to union `openspec/specs` with active change deltas; update its comment and negative test.
- [ ] 2.3 Change the archive index to `Added | Modified | Removed`; regenerate `INDEX.md`.
- [ ] 2.4 Add `MAX_DELTA_BLOCKS = 6`; keep `A/M ≤ 4`; add the D-line.
- [ ] 2.5 Split archive audit: v1 warnings, v2 errors; add a test.

## 3. Docs and closeout

- [ ] 3.1 Make the method the canonical split rule (capability/contract, landing, review/approval); link from AGENTS/CONTEXT/config/schema/dev-loop.
- [ ] 3.2 Replace the 40-archive sentence; add `docs/spec-trace.md` to Step 4; make the trigger scan a convention; update the config header; remove the duplicated proposal-section list.
- [ ] 3.3 Update `CHARTER §7` to “one bounded contract question / reviewable slice”; record the protected-set known limit.
- [ ] 3.4 Run `pnpm test`, `pnpm verify`, `pnpm openspec:check`, `pnpm openspec:index`; archive `bridge-governance` and close `bridge-repair`.

## Delivery Record

- 外部行为: 尚未执行；Open commit 只落 shape 与测试计划。
- 影响面: capability map、archive index、envelope、split rule、live docs、archive audit。
- 实际跑了什么: 尚未运行；Land commit 更新。
- 未执行的检查: `pnpm test`、`pnpm verify`、`pnpm openspec:check`、`pnpm openspec:index`（Land commit 执行）。

## Deviation Register

- none: no deviation at open; update at land.
