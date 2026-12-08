---
status: 已修
opened: 2026-12-02
severity: P1
fix: projection-decision-authority
review: agent
reviewed: 2026-12-02
reviewer: subagent:af2a071c-9ad1-415f-b431-d6a51d11c7c4
review_note: backlog:prove-red BUG-337-superseded-run-projected-as-pending-hitl RED then GREEN (superseded no longer offers frame_run)
---

# BUG-337: superseded run still projected as a pending HITL that bsim refuses

## 症状

一个已经是终态 `superseded` 的 run，只读投影仍把它当成"等人作答"：

- 权威（唯一写者）：`state.json` → `status: "superseded"`、`phase: "intake"`、`revision: 1`，决策账本 `DEC-001 block_disposition=supersede`。同一个 run 上 `bsim decide <run> --type block_disposition --option resume` → `bsim: run is superseded; it accepts no decisions`。
- 投影：`buildProjection(<run>)` → `ask.hitl = {"type":"frame_run","phase":"intake","options":"confirm|revise|stop"}`、`process.refusals = ["block requested: a human must record block_disposition"]`、`readiness.state = "not_ready"`。

即界面给出一个决策入口，而唯一写者明确拒绝它；`refusals` 还要求人重记一条已经记过的 disposition。

契约出处：`packages/bizsim-pack/src/cockpit/projection.mjs::pendingHitl` 自述"a run the human disposed as terminally blocked is not waiting for another answer"，以及 BUG-333 的修好判据（终态阻塞不得投影为可作答）。`superseded` 属于同一个"终态不接受决策"家族，但没有被那条分支覆盖。

同族：BUG-353（同一 reader 未复刻 writer 接受条件的另一分支）、BUG-355（同一 `process.refusals` 的另一个来源）。

## 根因

**触发**：`block_disposition supersede` 之后，`status=superseded`，`phase` 停在 `intake`。

**机制**：`projection.mjs::pendingHitl` 的终态闸只写了 `state.status === 'blocked'`；`ledger.mjs::appendDecision` 的终态闸是三条：`phase === 'closed'`、`status === 'superseded'`、以及 blocked 对非 disposition 决策的拒绝。reader 只复刻了 blocked 一条，`superseded` 于是落到 phase 阶梯，在 intake 给出 `frame_run`。`refusal()` 同样只看 blocked 与 `pendingBlockRequest`，于是一条已经记过的 disposition 又被要求重记。

**症状**：唯一写者回 `run is superseded; it accepts no decisions`，投影仍给四个可作答选项。

**边界**：blocked 的两种终态原因（retry cap / resume）必须保持；`closed` 因 phase 不在阶梯里而恰好正确，不得因此被改动。

**证伪**：反向补丁把 `superseded` 从终态闸移除，这条永久回归必须红。

## 复现

```sh
WS=$(mktemp -d)
pnpm -s bsim init --workspace "$WS" --slug sup --bp tests/fixtures/bp/sample.md --type stress_test
R="$WS/runs/case-sup"
pnpm -s bsim block "$R" --reason probe
pnpm -s bsim decide "$R" --type block_disposition --option supersede

# 权威：唯一写者拒绝一切决策
pnpm -s bsim decide "$R" --type frame_run --option confirm
#   bsim: run is superseded; it accepts no decisions

# 投影：仍然给出可作答 HITL（绝对路径是 buildProjection 的前置）
node -e "import('./packages/bizsim-pack/src/cockpit/projection.mjs').then(m=>console.log(JSON.stringify(m.buildProjection(process.argv[1]).ask.hitl)))" "$R"
#   {"type":"frame_run","phase":"intake","options":"confirm|revise|stop"}
```

会话证据：`runtime/explore/c1-2026-12-02/evidence/`（隔离 host 的 `/bizsim/projection` 原始响应）。

## 本该红的检查

- **断言空间**：`pendingHitl` 的"终态不待作答"分支只有 `status === 'blocked'` 一个负例；`superseded` 没有。
- **现成断言面**：`probes/e2e/consistency.mjs` 就是"终止状态不得投影为待作答"的检查，但它的 fixture 里没有 `superseded` run，所以从未红过。
- **入口**：CLI 与投影各测各的；没有一条测试把"CLI 拒绝的决策"和"投影给出的决策入口"对照起来。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-353-projection-offers-h2-before-validated
- 同组: BUG-353-projection-offers-h2-before-validated, BUG-337-superseded-run-projected-as-pending-hitl, BUG-355-block-disposition-never-clears-feedback-request, BUG-354-consistency-probe-misses-terminal-and-legacy
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/cockpit/cockpit-blocked.spec.mjs :: a superseded run projects no answerable hitl and no block request
- 边界: blocked 的 retry-cap 与 resume 两条文案必须保持；`closed` 投影保持现状。

## 红绿证据

- 先红: `node --test --test-name-pattern="superseded run projects" tests/lib/cockpit/cockpit-blocked.spec.mjs` -> `assert.equal(pendingHitl(...), null)` failed; actual `{type:"frame_run",phase:"intake",options:"confirm|revise|stop"}`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card>`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/cockpit/projection.mjs
+++ b/packages/bizsim-pack/src/cockpit/projection.mjs
@@ -270,7 +270,7 @@
       return false;
     }
   });
-  const offer = (type) => (due(type) && acceptable(type)
+  const offer = (type) => (due(type)
     ? { type, phase, options: DECISION_OPTIONS[type].join('|') }
     : null);
   if (phase === 'intake') {
```

## 修复关联

- fix change: `openspec/changes/archive/2026-12-02-projection-decision-authority`
- 落地: `packages/bizsim-pack/src/cockpit/projection.mjs`（`pendingHitl` 的终态由 writer 谓词给出）、`refusal()`（exhausted 先于 resume 文案）
- 扫过的同类位置: `refusal()` 的 blocked 早退分支此前遮蔽了 retry-cap 文案，同一 change 内一并修好（`cockpit.e2e.mjs` 的 retry-exhausted 用例由红转绿）
