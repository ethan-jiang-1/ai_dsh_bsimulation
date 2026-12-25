---
topic: e2e-quality
intent: 五条 Story Charter 的基线：前置状态、跨步动作、可见预期、领域真态与对抗变体
---

# Story Charter 基线（2026-12-25）

五条 Story Charter 是这轮真实 GUI 探索的输入。每条都从**当前 pack（0.7.3 / schema 12）**的
`bsim init` 及既有 spec 反推，**不读实现写预期**（oracle 只来自 `openspec/specs/`、状态文件与页面可见文案）。

| id | 故事 | 前置状态 | 跨步动作（≥2） | 前端可见预期 | 领域真态预期 | 对抗变体 |
|---|---|---|---|---|---|---|
| S1 | 已关闭的决策案，重开看结论 | `case-story-decision-closed`：decision_review，`phase=closed`，`status=closed_unpublished` | 案件列表 → 打开 → 看简报 → 切「过程」→ 回「简报」 | 结论「不进入」、可靠性行、下一步「无需你操作」、过程八阶段完成 | `state.phase=closed`；`active_decision=DEC-005`；无活跃问题卡；FINAL 存在 | 同一状态切过程再回；刷新页面后仍打开同一案件 |
| S2 | 已阻塞的案件，人怎么接手 | `case-story-blocked`：`block_disposition=block` 后 `status=blocked` | 打开 → 看「你的决定」→ 数回答控件 → 读下一步 | 「已阻塞，待人工复核」；无回答控件；next 指名 `block_disposition` | `status=blocked`；`ask.hitl.type=blocked`；refusal 含 `run is blocked: record block_disposition resume to continue` | 看是否仍渲染旧选项可点 |
| S3 | 待你决定的案件 → 在新建对话中继续回答 | `case-story-draft`：`phase=intake`，`status=draft_by_agent`，pending `frame_run`，`session_id=null` | Cases → 打开 → 点「在新建对话中继续回答」→ 等新会话 → 看 composer | 新会话出现带案件路径的 draft；composer 可编辑；只读横幅消失 | `state.session_id` 指向新会话；`__BIZSIM_CLIENT_WARNINGS__` 无 warning | 同一个案件连点两次；看是否会不断新建空白会话 |
| S4 | Cases 的筛选、搜索与「当前」标记 | 14 张 sandbox 案件卡（6 张新 fixture + 旧 fixture） | 点「待你决定」→ 数卡 → 点「进行中」→ 点「已关闭」→ 回全部；打开一案后回 Cases | 分组数量与卡片状态一致；「当前」跟随刚打开的案件 | `state.status` / `phase` 的分组谓词 | 打开另一案后「当前」是否移动；刷新后再看 |
| S5 | 在接待台改推演节奏 | 无案件会话（开始新推演 → 工作台） | 点「推演节奏：自动」→ 选「快」→ 读文件 | 按钮变「推演节奏：快」 | `runs/_run-settings.json` 的 `pace=fast`；其它 run 文件不变 | 改前自动；改后刷新读回 |

`derived_from_sut_code: false`：预期来自 `openspec/specs/cockpit/ui/spec.md` 的 strict-context requirement、
`tests/contracts/cockpit-view-model.spec.ts` 固定的 session mode 分类，以及 `bsim` 的 state 字段；不是从
`viewer-lock.ts` 的实现反写。

## 每个 charter 的来源

- S1 ← 归档 bug 的「关闭后状态真话」家族（cockpit-projection-truth / state gates）+ `J3` 的旧 journey 矩阵。
- S2 ← `openspec/specs/run/protocol/spec.md`「A block is a human-routed control state」+ 归档的 blocked-run 故事。
- S3 ← 历史 E2E 研究里「J20–J26 未系统执行」的空白 + 本仓库自己的 `resumePendingCaseInChat` whole-client 用例的承诺。
- S4 ← Cases 的 `groupCases` / `rowNeedsHuman` 合同 + `J2/J19`。
- S5 ← `J13` settings-write 的当前失败（入口已移到接待台）。
