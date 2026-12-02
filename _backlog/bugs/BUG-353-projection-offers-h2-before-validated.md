---
status: 调查中
opened: 2026-12-02
severity: P1
fix: none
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

<!-- 机制而非位置：trigger → mechanism → symptom；点名 owner（模块/符号），不写行号； -->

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

- 编组: <solo | cluster>
- 共同契约: <one sentence; cluster only>
- 同组: <BUG-xxx, ...; cluster only>
- 不并组: <BUG-yyy: different contract; optional>

## 修好判据

- 永久回归: <file> :: <test title>

## 红绿证据

- 先红: `node --test --test-name-pattern="<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

<!-- 必须至少命名一个存在的系统路径（代码/测试/文档/gate），用反引号。 -->
