---
status: 调查中
opened: 2026-12-02
severity: P2
fix: none
---

# BUG-355: a recorded block_disposition leaves the FEEDBACK request pending, so bsim status keeps asking for it

## 症状

人工先 `bsim block --reason`，再 `block_disposition block`，再 `block_disposition resume`：

- `state.json` 回到 `draft_by_agent`，账本里两条 disposition 都是 `confirmed`；
- 但 `human/FEEDBACK.md` 的请求行仍是 `pending`，于是 `bsim status` 每次都打印
  `block requested: …; a human must record block_disposition block|resume|supersede`；
- 照它再执行 → `bsim: run is not blocked`；
- 同一原因让 `/bizsim/projection` 的 `process.refusals` 在**非 blocked** 的 run 上常驻
  `block requested: a human must record block_disposition`。

即产品同时说"你必须记录 disposition"和"你已经记过了，别再记"。

补充（限制影响面）：`process.refusals` 在客户端没有消费者（`grep -r refusals packages/bizsim-pack/src/client` 为空），所以投影侧是 API-only；用户可见的是 `bsim status` 的警告。

契约出处：`openspec/specs/run/protocol/spec.md`「only a human `block_disposition` decision SHALL clear or redirect a blocked run」——记下 disposition 之后请求就不该再 pending；`bsim status` 的文案本身承诺 "a human **must** record block_disposition"，而事实是已经记录。

## 根因

<!-- 机制而非位置：trigger → mechanism → symptom；点名 owner（模块/符号），不写行号； -->

## 复现

```sh
S=runtime/explore/c1-2026-12-02; WS=$PWD/$S/ws
pnpm -s bsim init --workspace "$WS" --slug repro-block --bp tests/fixtures/bp/sample.md --type quick_review
R="$WS/runs/case-repro-block"
pnpm -s bsim block "$R" --reason demo
pnpm -s bsim decide "$R" --type block_disposition --option block
pnpm -s bsim decide "$R" --type block_disposition --option resume
pnpm -s bsim status "$R"          # 仍警告 block requested；state.status=draft_by_agent
pnpm -s bsim decide "$R" --type block_disposition --option resume   # bsim: run is not blocked
```

证据：`runtime/explore/c1-2026-12-02/evidence/blocked-resumed.*`（state 摘要、DECISIONS.md、FEEDBACK.md、
`status.out` 首行、`projection.json` 的 `process.refusals`）。

## 本该红的检查

- **账本生命周期**：没有任何测试断言"记下 `block_disposition` 后 `pendingBlockRequest` 必须为空"。
- **读数一致**：`bsim status` 与 `bsim decide` 对同一个 run 给出互相矛盾的指令，没有对账测试。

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
