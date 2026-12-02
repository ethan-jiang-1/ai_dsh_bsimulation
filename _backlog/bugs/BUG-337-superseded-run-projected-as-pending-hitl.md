---
status: 调查中
opened: 2026-12-02
severity: P1
fix: none
---

# BUG-337: superseded run still projected as a pending HITL that bsim refuses

## 症状

一个已经是终态 `superseded` 的 run，只读投影仍把它当成"等人作答"：

- 权威（唯一写者）：`state.json` → `status: "superseded"`、`phase: "intake"`、`revision: 1`，决策账本 `DEC-001 block_disposition=supersede`。同一个 run 上 `bsim decide <run> --type block_disposition --option resume` → `bsim: run is superseded; it accepts no decisions`。
- 投影：`buildProjection(<run>)` → `ask.hitl = {"type":"frame_run","phase":"intake","options":"confirm|revise|stop"}`、`process.refusals = ["block requested: a human must record block_disposition"]`、`readiness.state = "not_ready"`。

即界面给出一个决策入口，而唯一写者明确拒绝它；`refusals` 还要求人重记一条已经记过的 disposition。

契约出处：`packages/bizsim-pack/src/cockpit/projection.mjs::pendingHitl` 自述"a run the human disposed as terminally blocked is not waiting for another answer"，以及 BUG-333 的修好判据（终态阻塞不得投影为可作答）。`superseded` 属于同一个"终态不接受决策"家族，但没有被那条分支覆盖。

## 根因

<!-- 机制而非位置：trigger → mechanism → symptom；点名 owner（模块/符号），不写行号；
     说出哪些相邻路径必须不受影响（boundary），以及什么观察能证伪它。 -->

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

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: <solo | cluster>
- 共同契约: <one sentence; cluster only>
- 同组: <BUG-xxx, ...; cluster only>
- 不并组: <BUG-yyy: different contract; optional>

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: <file> :: <test title>

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

<!-- 必须至少命名一个存在的系统路径（代码/测试/文档/gate），用反引号。
     同时点名 fix change，以及扫过或有意留下的同类位置。 -->
