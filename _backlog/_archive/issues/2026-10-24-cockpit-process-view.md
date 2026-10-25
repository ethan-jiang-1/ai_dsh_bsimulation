# Issue: 推演过程 tab — 把 workflow 变成可审计界面
> 立卡: 2026-10-24 | 状态: 已结 | 类型: Feature

## 问题与期望结果

BizSim 的一次 simulation 内部是一条受治理的 workflow：

```text
intake → framed → basis → simulated → reviewed → candidates → validated → closed
```

中间有 gate、HITL、3 个独立 panel lens、红队、PEV-A/PEV-C、校验记录、FINAL。这是产品真正的“生产过程”，也是可信度的来源。

但现在的 cockpit 只把 `projection.process.steps` 压成几行 `basis: ran / panel: ran` 的文字；用户看不到：

- 实际走了哪条路，哪些阶段跳过了，为什么；
- 每一步靠哪些 B-* / SRC-* / D-* / 文件；
- 3 个 lens 分别怎么判、哪里不同意；
- PEV 验了什么、验出什么；
- 哪些是模拟操作席位，不是真实决策；
- 哪些缺口/条件会让结论翻转。

期望：新增一个只读 **「过程」** tab，把 run 的实际路径、证据、分歧、验证和口径摊开。它不是流程图，是 **decision provenance**：从“结论是什么”到“这个结论怎么被生产出来”。

## 当前情况

以 `runs/case-acme-lead`（截图里的 run）为例，run bundle 里已经有足够的事实：

- 69 条 `B-*`，2 个 `SRC-*`，15 条 `D-*`；
- 3 个 panel lens：finance conditional 4、operations conditional 3、outsider conditional 4；各自有 dissent；
- 红队 `work/red-team.md`；
- PEV-A `iter-1`：`validation_verdict: pass`，10/10 hooks pass，3 个 minor findings；
- 7 条 HITL：`frame_run`、`basis_authorize ×3`、`review_route finalize`、`candidate_disposition adopt`；
- 86 条 check / advance 记录，最终 gate 6/6 PASS，published；
- FINAL 存在；状态是 `simulated operator`，不是真实董事会。

当前 UI 只用了其中很小一部分：

- `projection.process.steps` 只有 5 个 `ran/missing`；
- `decisions/`、`panel/verdicts/`、`pev/`、`logs/checks.md` 没有被投影；
- 现有 `/bizsim/projection` 只有 5 个 `ran/missing` 和一段文字；没有 process detail，也不需要第二 route。
- 既没有“实际路径”也没有“分歧/验证/口径”，所以看起来像“一个模型给了一个答案”，而不是“一个受治理的推演”。

## Base note (2026-10-25, refreshed after the surface landing)

- `cockpit-surface` and the two BUG fixes have landed. Reuse `CockpitShell`, the
  token-only `bsim-*` stylesheet (`SURFACE_CSS`), `Tag`/`Section`/`relativeTime`,
  and D56/D57. Do not add a second style system, a `ui-primitives` require edge,
  or a vendor UI import: `StateDot` becomes a token dot plus text, and
  `ui-workflow-run` is a design reference only.
- `/bizsim/projection` is the one read path and is `Cache-Control: no-store`,
  polled every 2s by the Brief/Decision store. The process detail must be lazy:
  `?detail=process` on the same route, fetched only while the process tab is
  visible or focused, never on the 2s poll.
- `run-protocol` is 37 requirements; `legacy-runs` owns 12. `run-gates` and
  `case-artifacts` have not landed; do not block on them. Cite whichever
  capability owns the gate contract when it lands.
- `buildProjection(runDir)` is the builder; `runGates`/`phaseGates` live in
  `src/lib/check.mjs` and are pure (they never write `logs/checks.md`).
- Snapshot counts elsewhere in this card (e.g. `checks.md` 86) have drifted;
  W0 derives every count from the bundle at read time, never hardcodes it.

## 未决问题

这里不再把产品选择丢回给人；先定：

- **名字/位置**：chip `过程`，guide `推演过程`，en `Process`；右栏第三个 tab，不新增 conversation view。全屏时同一 tab 用宽版，不另开入口。
- **形态**：vertical rail + disclosure，不做 DAG 画布。官方 `ui-workflow-run` 就是 run → phase → member 的 disclosure 行；社区 Runbook 也明确“one evidence thread，no competing graph pages”。图只在需要表达 `reviewed → candidates/closed` 分支时用一条缩进分支，不引入 graph library。
- **深度**：默认 summary + 3 lens + PEV 摘要 + HITL；校验历史、全部 findings、完整 dissent 折叠。**不隐藏失败/缺口**，但不在首屏刷 86 条。
- **口径**：`simulated operator` 必须在首屏可见；不展示模型身份，只展示角色（run bundle 里可靠的是角色，不是模型）。
- **只读**：没有 approve/reject/answer 控件；HITL 仍然只在对话里回答。
- **MVP**：W0 数据 + W1 侧栏 compact + W2 credibility board；全屏宽版和文件链接放 W3。

## 下一步

1. **W0（1.5–2d）**：新增只读 `src/cockpit/workflow.mjs` 作为现有 projection 的 helper；扩展现有唯一 `/bizsim/projection` 返回 `process` detail；解析 state / decisions / checks / panel / PEV / basis / assessment / FINAL；用纯 `runGates()` 算当前 gate，不调用会写日志的 CLI；限流/截断/errors。**不新增 `/bizsim/workflow` 第二 route。**
2. **W1（1.5–2d）**：新增 `bizsim-process` tab type；compact 纵向 rail + 状态/gate/HITL；窄栏 accordion，宽版两栏。
3. **W2（1–1.5d）**：credibility board：角色条、3 lens + dissent、PEV findings、校验历史、缺口/trigger、模拟口径警示、FINAL。
4. **W3（0.5–1d）**：a11y、dark、reduced motion、320px、CDP 探针、文档；再评估是否值得做 conversation view。

毕业时开 **1 个** OpenSpec change `cockpit-process`，修改 `openspec/specs/cockpit/spec.md`，加“read-only process projection”和“可审计 process tab”的要求；不拆成多个 change。

## 方案与取舍

### 界面

- **compact（侧栏）**：header + 8 阶段纵向 rail；当前阶段展开；每个阶段显示 gate / 关键产物 / HITL；候选/验证在 finalize 路径上显示“未走”，不是失败。
- **wide（全屏）**：左 rail + 右 detail；detail 顶部角色条（Lead / analyst ×3 / panel ×3 / red team / PEV validator / HITL operator），下面 3 lens 卡、PEV、HITL、校验历史、缺口/trigger、结论/FINAL。
- **状态语义**：done / current / pending / skipped / blocked / n/a；用 `StateDot` + 文字，不只靠颜色。
- **时间**：只显示 `logs/checks.md` 中真实记录的 `advance:*` / `publish` 时间；没有就只显示顺序，不编 duration。
- **gate**：显示最后结果 + attempts；历史默认折叠。最终 6/6 PASS 与 86 条记录并存，不把失败刷在首屏，也不藏。

### 可信度规则

可信度不是把流程画绿，而是敢把 friction 画出来：

- 3 个 lens 可以全是 conditional；显示 dissent，不 average；
- PEV pass 也显示 `3 minor findings`；
- `basis_authorize ×3` 显示 digest 变过、重新批过；
- `B-064 / B-049 / B-067 missing` 显示为缺口；
- `simulated operator` 显示为口径，不暗示真实董事会；
- 显示 `call.trigger` / `brief.change` 的“什么会改变判断”。

如果只画绿勾，这个 tab 不值得做。反过来，这些 friction 正是可信度的证据。

### 数据

- 只读、一个 host projection：扩展现有 `/bizsim/projection`；不新增第二 route；读传入的 run 目录；不扫 `runs/`；不写任何文件。
- `runGates(runDir, phaseGates(...))` 是纯函数，不调用 `bsim check`（后者失败会写 `logs/checks.md`）。
- 有界：200 条 check、12 个 verdict、50 个 PEV 目录、单文件 1MB；超出标 `truncated`。
- `schema: "bizsim-workflow/1"`；客户端按版本降级；错误进 `errors[]`，不 500。
- 不投影长 prose；lens 只取 verdict/confidence/短 dissent；PEV 只取 verdict/findings 计数/短 finding。

### 外部分析与取舍

- DSH 官方 `ui-workflow-run` 用 **run → phase → member 的 disclosure 行 + StateDot + status tail**，明确不展示 topology/scripts/outputs。这支持“rail + disclosure”，而不是自造图。
- Workflow One 用 DAG 画布做 *编排*，但运行详情是右侧 **过程 / 成果 / 问题** 面板 + 节点输入/输出/trace。BizSim 需要的是后者，不是编排画布。
- Runbook 的 “one evidence thread, no competing graph pages” 直接支持“一个 rail，证据原地展开”。
- `agent-saga` / `PaneTera` / `loongsuite/dsh-plugin` 分别用 WAL replay、provenance ledger、OTel span tree 表达 run 的事实链。BizSim 的事实源是 run bundle，不是 session log，所以以 bundle 为准，session 只做辅助链接。
- 不采用：React Flow/Mermaid/DAG 画布、模型身份、在过程 tab 里做 approve、把 86 条 check 全量首屏。

## 验收标准

- 现有 `/bizsim/projection?run=` 仍是唯一读路径；`process` detail 只读；非 run 404；坏文件返回 degraded + `errors[]`；前后 run 文件 byte-identical。
- 8 个阶段状态与 `state.phase` 一致；`finalize` 路径上 candidates/validated 显示 skipped，不是 failed；quick_review 的 panel/PEV 显示 n/a。
- 每个阶段有 gate 结果、关键产物、HITL（如有）；HITL owner 区分 `operator` / `user`。
- 3 个 lens 的 verdict/confidence/dissent 可见；不出现 average score。
- PEV verdict + finding count 可见；展开后有 findings。
- 校验历史可展开；最终 gate 结果和记录数都可见。
- 首屏有 `simulated operator` 口径；不出现“真实董事会批准”之类措辞。
- `call.trigger` / `brief.change` / `gaps` 可见；缺口用 warning/neutral，不用 success。
- 320 / 390 / 575 / 920 宽无横向溢出；键盘可达；dark / reduced motion 通过。
- 过程 tab 无写控件；不改变 HITL 路径。
- 契约测试 + projection fixture（closed / simulated / quick_review / legacy）+ CDP 探针；`pnpm verify`、`pnpm test`、`pnpm openspec:check` 绿。

## Change map

- change_count: 1
- changes: `cockpit-process`
- why_this_many: 1 个 `cockpit` change 承载 one-projection 的 `process` detail + process tab + 验收；不按 UI 小块拆。
- not_split_because: route、阶段模型、credibility board 共用同一份 projection 数据契约；拆开会让“流程/证据/口径”各自漂移。
- landing_order: 现在（BUG-001/002 与 `cockpit-surface` 均已落地）；不等 `run-gates`/`case-artifacts`，gate 展示引用当时的 owner。

## 落地关联

- change: `cockpit-process` (archived 2026-10-25)
- 队列: 1/3（process → run-gates → case-artifacts 收口）

## 外部参考

- DSH 官方 workflow-run UI：https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/client/ui-workflow-run/README.md
- Workflow One（DAG 编排 + 过程/成果/问题面板）：https://github.com/chumingjun/dsh-harness-one
- Runbook（one evidence thread，不做 competing graph pages）：https://github.com/zhan-tz/dsh-plugin-runbook
- LoongSuite OTel（span tree / trace 事实链）：https://github.com/loongsuite/dsh-plugin
- Awesome DSH（社区 plugin/UI 索引）：https://github.com/Zoria-Lind/awesome-deepseek-harness
