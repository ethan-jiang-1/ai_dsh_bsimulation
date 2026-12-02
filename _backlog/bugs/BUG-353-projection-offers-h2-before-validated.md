---
status: 已落修
opened: 2026-12-02
severity: P1
fix: projection-decision-authority
---

# BUG-353: projection offers candidate_disposition at reviewed while the writer requires validated on the candidates route

## 症状

候选路线上，`review_route=candidates` 之后 H2 只能在 `validated` 记录；但 run 还停在 `reviewed` 时，投影已经把 H2 摆出来：

- 权威（唯一写者）：`state.json` `phase=reviewed`、`status=human_review_needed`、`revision=8`；账本 `DEC-003 review_route=candidates`、`DEC-004 candidate_selection=select A1,B1,C1`。同一 run 上
  `bsim decide <run> --type candidate_disposition --option adopt` → **rc=2**
  `bsim: candidate_disposition on the candidates route is recorded at validated (current: reviewed)`
- 投影：`/bizsim/projection?run=…` → `ask.hitl={"type":"candidate_disposition","phase":"reviewed","options":"adopt|revise|alternative|reject"}`；`/bizsim/cases` 行 `pending=candidate_disposition`（落地页案件卡显示"待你决定：采纳决定"）。

即 BUG-036 收窄了 writer（accept 后不能在 reviewed 落 H2），reader 没有复刻同一条 phase 规则。同族：BUG-333/BUG-337（终态 status 的 reader 没跟上 writer）。

## 根因

**触发**：`decision_review` run，`review_route=candidates`，`phase=reviewed`。

**机制**：`ledger.mjs::appendDecision` 在写入前用三道闸判"这个决策能不能记"：`DECISION_PHASES`（类型 × phase）、`assertDispositionPhase`（candidates 路线把 H2 收窄到 `validated`）、以及 status 终态闸。投影侧 `projection.mjs::pendingHitl` 不调用其中任何一道，而是用一条手写 phase 阶梯（`reviewed` → `due('review_route')` → `due('candidate_selection')`；落空后 `reviewed|validated` → `due('candidate_disposition')`）重新表达"该问什么"。阶梯只编码了通用窗口，没有复刻路线收窄，于是 reader 给 H2、writer 拒 H2。

**症状**：`bsim decide --type candidate_disposition` rc=2；`/bizsim/projection.ask.hitl` 与 `/bizsim/cases` 的 `pending` 仍是它。

**边界**：`research_approve` 从不在阶梯里（投影从不为它提问）；`finalize` 路线的 H2 仍须在 reviewed 出现；`blocked` 分支不受影响。

**证伪**：把 `assertDispositionPhase` 的路线收窄删掉，若这条永久回归仍绿，则"reader 缺席 writer 的闸"这个判断是错的。

## 复现

```sh
R=<decision_review run，推进到 reviewed 且 route=candidates>
pnpm -s bsim decide "$R" --type candidate_disposition --option adopt
#   rc=2 bsim: candidate_disposition on the candidates route is recorded at validated (current: reviewed)
node -e "import('./packages/bizsim-pack/src/cockpit/projection.mjs').then(m=>console.log(JSON.stringify(m.buildProjection(process.argv[1]).ask.hitl)))" "$R"
#   {"type":"candidate_disposition","phase":"reviewed","options":"adopt|revise|alternative|reject"}
```

我的独立复跑（`runtime/explore/c1-2026-12-02/ws/runs/case-multi-3`）：state = `human_review_needed/reviewed rev 8`；CLI rc=2；投影仍给 H2。
证据：`runtime/explore/c1-2026-12-02/evidence/multi-3.*`、`reconcile.json`。

## 本该红的检查

- **写读对账**：没有测试把 `ledger.mjs::assertDispositionPhase` 的接受条件与 `projection.mjs::pendingHitl` 的呈现条件做同一断言。
- **空间**：`probes/e2e/consistency.mjs` 只看终态 `blocked`（另见 BUG-354），phase 规则从未被它检查。

## 修复编组

- 编组: cluster
- 共同契约: 投影只能给出 writer 会接受的决策；"这个决策能不能记"只有一个 owner（`ledger.mjs`），reader 与一致性 oracle 都必须问它，不得各自复刻。
- 同组: BUG-353-projection-offers-h2-before-validated, BUG-337-superseded-run-projected-as-pending-hitl, BUG-355-block-disposition-never-clears-feedback-request, BUG-354-consistency-probe-misses-terminal-and-legacy
- 不并组: BUG-351-projection-400-on-escaped-ledger-symlink: 同一文件，但"不可读 artifact 只坏自己那一段"是另一条规则
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/cockpit/cockpit-blocked.spec.mjs :: a candidates-route H2 is not offered at reviewed, where the writer refuses it
- 边界: `finalize` 路线的 reviewed H2、`due()` 的 artifact 降级、以及 `cockpit.e2e.mjs` 既有 pending 断言必须保持绿。

## 红绿证据

- 先红: `node --test --test-name-pattern="candidates-route H2" tests/lib/cockpit/cockpit-blocked.spec.mjs` -> `error: 'projection offered candidate_disposition that the writer refuses'`, actual `'candidate_disposition'`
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

- fix change: `openspec/changes/projection-decision-authority`
- 落地: `packages/bizsim-pack/src/lib/ledger.mjs::decisionRejection`（writer 的唯一接受谓词）、`packages/bizsim-pack/src/cockpit/projection.mjs::pendingHitl`（每个 offer 先问它）
- 扫过的同类位置: `pendingHitl` 的 intake/basis/reviewed/validated 四个分支全部改走 `offer()`；`refusal()` 同样改为先算 exhausted
