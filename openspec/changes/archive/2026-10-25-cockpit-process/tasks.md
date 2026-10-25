# Tasks

## 1. Contract first

- [x] 1.1 Red test: `buildProcessDetail` returns the eight phases, the gate
      result, three verdicts with dissent, the PEV summary, HITL owners, checks,
      scope, and `truncated`; a broken file lands in `errors[]`.
- [x] 1.2 Red test: the route serves the detail only with `detail=process`; the
      base projection keeps its shape; two reads leave the run byte-identical.
- [x] 1.3 Red test: the client registers `bizsim-process` (order 42, localized
      chip/guide) and fetches the detail only for the visible tab.

## 2. Data

- [x] 2.1 `buildProcessDetail(runDir, state)` with bounds and truncation.
- [x] 2.2 `?detail=process` on `/bizsim/projection`; 404 for non-run, degraded
      on bad JSON, no writes.
- [x] 2.3 Fixtures: closed, simulated, quick_review, legacy.

## 3. Surface

- [x] 3.1 Tab type + guide entry, order 42, chip `过程`/`Process`.
- [x] 3.2 Rail: eight phases, current expanded, gate/artifacts/HITL per phase.
- [x] 3.3 Credibility board: lenses + dissent, PEV, HITL, checks history, scope,
      gaps/triggers, FINAL.
- [x] 3.4 Lazy store entry: fetch on mount/focus/manual, not the 2s poll.
- [x] 3.5 States: loading skeleton, error block, legacy, truncated.

## 4. Proof

- [x] 4.1 `pnpm verify`, `pnpm test`, `pnpm openspec:check`.
- [x] 4.2 Live: 320/390/575/920, light/dark, keyboard, reduced motion; two runs.
- [x] 4.3 Evidence README + `docs/design/40-cockpit.md`; archive + close the card.

## Delivery Record

- 外部行为: 右栏新增只读 `过程`/`Process` tab（order 42，16px mark + 本地化 chip）：8 阶段 rail（finalize 的 candidates/validated 显示未走、quick_review 的 panel/PEV 显示不适用）、gate 结果与 attempts/fails、3 lens verdict/dissent、PEV verdict + findings、7 条 HITL、checks 历史、口径 tag（模拟/人工/混合）、缺口与重开条件、FINAL。数据来自同一 `/bizsim/projection` 的 `?detail=process`，有界（200 checks / 12 verdicts / 50 PEV / 1MB）并带 `truncated`。
- 影响面: `src/cockpit/process.mjs`（新增）、`src/cockpit/routes.mjs`（detail 分支）、`src/client/client.js`（第三个 tab + 懒加载 hook + 字典/样式）、`tests/lib/cockpit-process.test.mjs`（新增 11 项）、`tests/contracts/*`（注册与 shell 计数）、`docs/design/40-cockpit.md`、证据目录。不改 run bundle、状态、写路径或 vendor。
- 实际跑了什么: `pnpm verify`（9 gates PASS）、`pnpm test`（407 pass / 0 fail）、`pnpm openspec:check` PASS。活体（3110 + CDP）：1280/920/575/390/320 + dark，8 phases / 3 verdicts / 6 sections，body scroll 2077–2890 / 681，`overflowX: 0`；键盘 Tab 到 FINAL，2px outline；`prefers-reduced-motion` 下 skeleton `animation-name: none`；payload base 31.7 KB / detail 15.9 KB；0 console errors。
- 未执行的检查: 真实模型运行与 publish 不在本 change 范围；没有 5+ option ask 样本（ask 折叠由 surface 的 keyless 测试覆盖）；floating 面板仍无入口。

## Deviation Register

- none: 无偏差。footer 从渐变改为实底（避免 sticky FINAL 压在 prose 上），属于同一视觉系统内的可读性修正。
- deviation: a concurrent portable-repo hygiene migration was in flight in the same work tree; landing and archive landed as one commit (the open commit stays separate). The change content is unchanged.
