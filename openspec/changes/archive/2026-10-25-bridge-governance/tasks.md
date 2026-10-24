# Tasks

## 1. Red tests

- [x] 1.1 Add a process test: an active change delta registers a new capability without a spec directory.
- [x] 1.2 Add an archive-index test for A/M/R and a 6-block move.
- [x] 1.3 Add an envelope test: total A+M+R > 6 fails; a pure 10-REMOVED change fails.
- [x] 1.4 Add a doc-contract or stale-phrase test for the retired “40 archived” claim and the canonical split rule.

## 2. Implementation

- [x] 2.1 Add `checks/openspec/delta.mjs`; use it in `checkChangeShape` and `renderArchiveIndex`.
- [x] 2.2 Extend `process.mjs` to union `openspec/specs` with active change deltas; update its comment and negative test.
- [x] 2.3 Change the archive index to `Added | Modified | Removed`; regenerate `INDEX.md`.
- [x] 2.4 Add `MAX_DELTA_BLOCKS = 6`; keep `A/M ≤ 4`; add the D-line.
- [x] 2.5 Split archive audit: v1 warnings, v2 errors; add a test.

## 3. Docs and closeout

- [x] 3.1 Make the method the canonical split rule (capability/contract, landing, review/approval); link from AGENTS/CONTEXT/config/schema/dev-loop.
- [x] 3.2 Replace the 40-archive sentence; add `docs/spec-trace.md` to Step 4; make the trigger scan a convention; update the config header; remove the duplicated proposal-section list.
- [x] 3.3 Update `CHARTER §7` to “one bounded contract question / reviewable slice”; record the protected-set known limit.
- [x] 3.4 Run `pnpm test`, `pnpm verify`, `pnpm openspec:check`, `pnpm openspec:index`; archive `bridge-governance` and close `bridge-repair`.

## Delivery Record

- 外部行为: 新 capability 可由 active delta 注册；archive index 显示 A/M/R；envelope 计总块数（A/M ≤ 4，A+M+R ≤ 6）；split rule 只在 method 有一份；v1 archive closeout 变 warning，v2 仍 error。
- 影响面: `checks/openspec/delta.mjs` 新共享计数、`checks/gates/process.mjs` 的 specs ∪ active delta、`checks/openspec/archive-index.mjs` 的列、`checks/gates/openspec.mjs` 的 envelope/audit、method/config/schema/CHARTER/READMEs/decisions。
- 实际跑了什么: `node --test tests/checks/repo-gates.test.mjs`（10/10）；`node --test tests/checks/archive-index.test.mjs`（4/4）；`node --test tests/checks/openspec-flow.test.mjs`（37/37）；`node --test tests/checks/archive-audit.test.mjs`（4/4）；`node --test tests/contracts/stale-phrases.test.mjs`（1/1）；`pnpm test` 387/387；`pnpm verify` 9/9 PASS；`pnpm openspec:check` PASS；`pnpm openspec:index` 已重生成。
- 未执行的检查: v1 warning 路径只测了 version 分类，没有在真实不完整 v1 archive 上跑端到端；没有 product run。

## Deviation Register

- none: no deviation; the one definitional change (RENAMED is not counted as a contract block) is recorded in the design.
- deviation: the process/index/envelope tests were written during implementation; the pre-change counts were observed but no red run was captured. Basis: this is not a red-first record. Landing: `tests/checks/repo-gates.test.mjs`, `tests/checks/archive-index.test.mjs`, `tests/checks/openspec-flow.test.mjs`; recorded at closeout.
