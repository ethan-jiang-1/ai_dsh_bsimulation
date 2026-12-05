---
status: 调查中
opened: 2026-12-05
severity: P1
fix: none
family: none
---

# BUG-585: status=human_review_needed 的运行在 Cases 被归到『进行中』、预览只说等系统产出；不提示需人工回答

## 症状

- **契约要求**：`openspec/specs/cockpit/ui/spec.md`（Cases hub）要求按「manager action」分组并让用户看到需要自己处理的事项；`docs/architecture/cockpit.md`（Cases）规定行分组为 `待你决定`、`进行中`、`已关闭`，且右侧栏要 surfacing 下一步 HITL；`docs/architecture/run-state.md` 定义 `status=human_review_needed`（`advance --to reviewed` / `decide` 后）为**等待人工复核**的运行状态。
- **实际观察**（真实 Chromium + 真实运行 `case-germany-entry`，`runtime/concierge-clean-ws`）：
  1. 状态：`state.status = "human_review_needed"`，phase=`framed`；Lead 在聊天里提出了研究授权问题（`DEC-002 research_approve` 已确认，analyst 又要求精确 URL 清单），正在等用户回答。
  2. `POST /bizsim/cases` 返回该行：`status:"human_review_needed"`，但 **`pending: null`**。
  3. `Cases` 页面因此把它放进 **`进行中`**（不是 `待你决定`），标签为 `已框定 / 未就绪 / 会话已挂接`；没有「待人工」提示。
  4. 右侧预览写：「简报还没准备好 … 可先补充以下内容：决策简报（**待完成模拟与评估阶段后自动产出**）」——明确暗示「等系统自动产出」，与「等人回答」相反。
  5. 同一时刻左侧会话行显示 `等待回答`，说明宿主知道有待回答问题；但 Cases hub 与 Cockpit 都不提示该运行在等人。
- **后果**：管理者从 Cases 页面巡检时会把一个**卡在等人回答**的运行当成「进行中」，不会打开会话回答，运行可无限期停住；而 Cockpit 还告诉用户「等系统产出」。
- **证据**：`runtime/explore/evidence/BUG-585/evidence.json`、`cases-page.png`。

## 根因

- `POST /bizsim/cases` 的 `pending` 只从协议 HITL（`ask.hitl`：frame_run / basis_authorize / review_route / candidate_*）推导；`status=human_review_needed` 以及聊天式的 research_approve 问题没有映射。客户端 `surfaces/cases.mjs` 的分组/标签也只消费 `row.pending`、`phase`、`ready`，不读取 `row.status`。
- 投影对 not_ready 运行的 `readiness`/`ask` 也只看 brief 与协议 HITL；聊天中的待回答问题不在投影里，因此 Brief 只能给出泛化的「等系统产出」。
- 必须不受影响的相邻路径：正常 `draft_by_agent` 的运行仍留在 `进行中`；协议 HITL（如 `case-pev-live` 的 blocked）仍显示 `已阻塞`/待你决定；已关闭运行仍在 `已关闭`；不得把「刚停止/空闲」也标成待人工。
- 证伪观察：若 `status=human_review_needed` 且无协议 HITL 的运行在 Cases 被分到 `待你决定` 或带有「待人工」标签并可一键打开会话，则本卡不成立。

## 复现

<!-- 最小、确定、走真实入口（CLI/tarball/client）。`runtime/` 下的脚本只是便利，
     不是复现：把命令/输入写进卡里，或让永久回归测试成为复现。 -->

## 本该红的检查

<!-- P0/P1：这次漏掉了哪条检查面（空间/执行/类型/入口/断言/可见性），为什么它没红；
     没有就写 `none: this is a new face`。 -->

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: solo
- 共同契约: 任何「等人」的运行都必须在 Cases/Cockpit 上可辨认并给出去处（打开会话回答），不得归入「进行中/等系统产出」。
- 不并组: BUG-579（not_ready Brief 不渲染协议 HITL）不同：本卡是 chat-only 待回答 + status 映射；BUG-576/581 无关。

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: `tests/contracts/cockpit-documents.spec.mjs` :: `human_review_needed without a protocol HITL is grouped as needing the human`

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
