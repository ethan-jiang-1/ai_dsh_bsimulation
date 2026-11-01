# BizSim 产品定义待拍板项

未标记“已确认”的项目都是研究建议或协议实现决策；已确认的用户策略不代表当前 schema、ledger、gate、CLI 或 UI 已实现。

## 已确认

| ID | 决策 | 确认方式 |
|---|---|---|
| P-01 | 首版主任务为 Decision Review：围绕已有业务材料和一个经营决策，评审单方案或比较有限路径；不是预测器、BP 生成器或自动决策器 | 用户选择 Decision Review 作为首版主任务 |
| P-02 | 没有用户候选时允许单方案评审，但必须明示“未进行候选比较” | 用户明确选择允许单方案评审 |
| P-03 | Lead 仅在 H0 获得用户明确授权后才可起草有限候选；候选为 draft，不能自动变成已确认候选或采纳对象 | 用户确认候选起草必须经 H0 明确授权 |
| P-04 | 每案最多比较 3 个用户候选；baseline/no-action 另计；超出时用户选子集或分批处理，不得静默截断 | 用户明确选择最多 3 个候选 |
| P-05 | 关键缺口不允许无条件 `go`。有可核验的行动前置 guard 且 BizSim 必须在 guard 满足前阻止其内部采纳/推进时可 `conditional_go`；否则为 `insufficient_evidence`。BizSim 不承诺阻止外部系统/人员执行 | 用户明确选择 BizSim 内部 hard gate、外部执行不承诺 |
| P-06 | 新建表单问题写入唯一 `RUN.md## Decision question`；Cases 显示待 H0；H0 原位确认/修订同一字段，确认前不推进；不新增 `REQUEST.json` | 用户明确选择 `RUN.md` 单载体 |
| P-07 | 候选草拟授权与问题/范围确认在同一个 H0 Ask answer 中作出；回答需留下可审计授权事实，不加单独授权 Ask；未明确授权不得起草 | 用户选择“同一 H0 回答 + 可审计字段” |
| P-08 | H1 确认完整 comparison set；对全部已确认候选使用同一 criteria/scenarios 做并排比较，随后每个候选逐一 PEV-C。PEV-C 是验证，不替代全组比较或人的 H2 决定 | 用户选择 H1 确认全组、统一比较后逐一 PEV-C |
| P-09 | 单方案 `decision_review finalize` 的 H2 支持 `adopt|revise|alternative|reject` 四种结果，FINAL 与 H2 一致 | 用户选择修复 CLI/protocol 以支持四种结果 |
| P-10 | guard 是 BizSim 内部硬 gate：未核验满足 guard 前，BizSim 不得记录/通过 H2 adoption 或允许其控制范围内的后续推进；不承诺拦截外部业务系统或人员执行 | 用户选择内部 hard gate，不承诺外部执行阻断 |
| P-12 | H0/H1/H2 是三类业务决策 checkpoint；不承诺 Basis authorization、research approval、异常恢复等所有人工 Ask 合计不超过三次 | 用户选择区分业务与控制确认 |
| P-15 | Goal UI 与 Agent Team UI 按当前 composition 实际挂载情况表达；首版不承诺二者为必需或必然可见的 UI，Team/Goal 可作为内部执行能力 | 用户选择“按 composition 实际挂载” |
| P-16 | 首版文件输入限可读文本/Markdown，UTF-8、≤1 MiB；不可读内容明确失败并给粘贴/文本提取恢复；不承诺 PDF/DOCX/OCR | 用户选择“可读文本/Markdown，UTF-8 + 1 MiB” |
| P-20 | 每项 PLAN revision 均有可追溯 PEV-C history；fail 阻断 H2。Owner 修订后同一 run 退回新 H1，由用户重确认原完整 comparison-set membership，再全组重比/逐项重验；每候选最多两次 retry，不允许重试时静默移项。超限时将 candidate route 持久化为 terminal-blocked，不产生 H2/FINAL；只允许人工复核或另开 case | 用户明确批准失败恢复、重确认、全组重比重验和两次 retry cap |
| P-11 | 所有 run（含 legacy、H0 revise 后）只要没有明确 H0 confirm row 就显示 pending 并阻断推进 | 用户选择一律 pending 到明确 confirm |
| P-13 | 当前 Basis digest/材料摘要后使用独立原生 Ask 明确 approve；pending/timeout 不写授权 row | 用户选择单独原生 Ask |
| P-14 | 按 16 个 intake + 3 个 recommendation/guard 场景矩阵执行；越界才硬拒绝、混合请求须用户收窄、引用词不触发拒绝、secret 不入案、restricted 本地处理禁用 web | 用户批准 scenarios 的输入/敏感材料矩阵；真人最小场景数另纳入验证计划 |
| P-17 | case-entry 与 run-protocol 是两个 capability changes：现有 `new-simulation-entry` owns form/create/race/session link；BizSim run-protocol owns question/H0 status、decision rows 与 gates | 用户选择两个 capability changes，入口仍只有一个 route owner |
| P-18 | case 用户可查看并显式删除；说明本地存储与 DSH/model processing 边界；不自动 TTL/prune | 用户选择用户管理、不自动删除 |
| P-19 | 每个 H0/H1/H2 checkpoint 独立一张 Ask；candidate H1 answer 同卡确认 route + 完整 set；无候选 H1 route 和 H2 四态 disposition 分卡；Basis authorization 独立 Ask | 用户选择每 checkpoint 独立卡与 candidate composite H1 answer |
| P-21 | BizSim 按当前 Host composition 实际挂载说明宿主 UI surfaces；不承诺隐藏/重排，且不作为 BizSim 首版必备 surfaces | 用户选择按 Host 实际挂载说明 |

## 尚待协议/范围决策

| ID | 决策问题 | 推荐 | 尚未决定/当前证据 |
|---|---|---|---|
| P-22 | 如何将已确认的 PEV history 和 H1 retry-round 映射到持久化 rows/phase transitions？ | 每候选保存完整 PLAN revision/digest + PEV iteration/verdict history；retry count 由记录可派生或持久化且一致 | 产品语义已由 P-20 确认。待定仅是 schema/ledger row identity、revision digest 更新和 retry counter 是显式字段还是从 history 派生，以及 `blocked`→新 H1 的合法 transition。当前实现只有一个 active slot。Prototype 只有内存递增 revision/history，没有写 PLAN 或算真实 digest。 |
## 当前冻结的非目标

- forecast、probability、Monte Carlo；
- 自动采纳/执行；
- 从零生成完整 BP；
- 法律/税务/审计意见；
- 多问题合并 case；
- 第二状态权威、第二 HITL 写路径、shell fork；
- 以静态 test、operator L4 或历史截图代替真人 UI 走查。
