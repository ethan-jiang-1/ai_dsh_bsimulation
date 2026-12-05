---
status: 调查中
opened: 2026-12-05
severity: P1
fix: none
family: none
---

# BUG-579: 未就绪案件的 Cockpit 简报不渲染 pending HITL（frame_run），只说『简报还没准备好』

## 症状

- **契约要求**：`openspec/specs/cockpit/ui/spec.md`（"Unified right-sidebar tab is read-only, discoverable, and session-local"）要求右侧栏 **surfaces the start entry and next pending HITL ask**；`docs/architecture/cockpit.md`（Client surfaces）要求统一的 `BizSim Cockpit` 呈现下一步 HITL；`openspec/specs/cockpit/ui/spec.md`（Decision view and brief）要求未就绪简报「explain human gaps, fold technical fields, and offer a draft CTA」，即应向人说明**人该做什么**。
- **实际观察**（真实 Chromium 打开 `case-notready` / `case-intake` 只读查看器）：
  1. 右侧栏 `简报` 只显示：`简报还没准备好` / `当前停在推演早期，决策简报尚未生成，可先补充以下内容：` / `决策简报（待完成模拟与评估阶段后自动产出）` / 折叠的 `技术明细（原始缺失字段）`。
  2. 同一时刻宿主 projection 的真实读数：`readiness.state = "not_ready"`，`ask.hitl = { type: "frame_run", phase: "intake", options: "..." }`，即**存在一个等待人类确认的 H0/立项决策**；`Cases` 列表也把该案放在 `待你决定` 分组。
  3. 但 `briefNotReady` 完全忽略 `p.ask.hitl`（`surfaces/brief.mjs` 的 `briefNotReady` 没有 HITL 分支），因此用户看不到「H0 待确认」、看不到选项与后果，也没有任何「去对话回答」的明确指引（只读 viewer 下连 `带到对话去补齐` 按钮都被去掉）。
  4. 用户从 Cases 打开 `case-notready`，得到的结论是「等系统产出简报」；真实阻塞却是「等你确认 H0」。二者直接矛盾。
- **真实运行复现（2026-12-05，case-germany-entry）**：同一份投影在 `readiness=not_ready` 时返回 `ask.hitl={type:"basis_authorize", phase:"basis", options:"approve|revise|stop"}`，`ask.options` 为「继续采纳并交付简报 / 先补德国预算/管道 / 提出替代路线 / 停」；右侧 `简报` 仍然只有「简报还没准备好 + 证据来源与依据摘要 + 带到对话去补齐 + 技术明细」，**没有任何 `基准授权`、选项或 `下一步: 待你决定`**。同时 `POST /bizsim/cases` 已返回 `pending:"basis_authorize"`，说明 Cases hub 知道待办，只有 Cockpit 不知道。
- **同屏对照（2026-12-05 追加）**：同一份 `basis_authorize` 现场里，输入框上方的 `CaseProgressDock` **显示 `基准授权` 标签**，而顶部 `SessionHeaderChip` 只显示 `BizSim 未就绪`（无待办类型）、右侧 `简报` 无任何 HITL。三处消费同一份 `p.ask.hitl`，只有 dock 呈现了它；Cockpit 作为主要阅读面反而缺失。
- **证据**：`runtime/explore/evidence/BUG-579/evidence.json`（含 live_confirmation）、`runtime/explore/case-case-notready-brief.png`、`runtime/explore/evidence/BUG-579/live-basis-authorize.png`、`runtime/explore/r4-1-dock.png`。

## 根因

- `surfaces/brief.mjs` 的 `briefNotReady` 只处理 `missing[]` 与 `final`，没有读取 `p.ask.hitl`；而就绪分支 `briefDocument` 才会渲染 `hitl` 标签与 `hitlFocus` 高亮。投影在早期阶段（intake / basis）返回的是 `readiness=not_ready` + `ask.hitl=frame_run|basis_authorize`，因此恰好是该渲染 HITL 的阶段走了不渲染的分支。
- 必须不受影响的相邻路径：就绪案件的 `hitl` 标签与 `下一步` 不变；`case-notready` 的 `技术明细（原始缺失字段）` 折叠仍可展开；只读 viewer 不应出现写 CTA；`run-set`/legacy/malformed 分支不变。
- 证伪观察：若 `briefNotReady` 在 `p.ask.hitl` 非空时确实渲染了决策类型与选项（或明确的「去对话回答」指引），则本卡不成立。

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
- 共同契约: 任何 readiness 分支都必须把 `ask.hitl` 当作下一步动作呈现，不得只在 ready 分支消费。
- 不并组: BUG-562（只读 viewer 的写 CTA）不同：那是 CTA 范围；本卡是 HITL 缺失。

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: `tests/contracts/cockpit-documents.spec.mjs` :: `not-ready brief with a pending frame_run HITL names the decision and its options`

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
