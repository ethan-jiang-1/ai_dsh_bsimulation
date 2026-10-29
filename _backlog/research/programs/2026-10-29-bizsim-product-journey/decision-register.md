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

## 尚待协议/范围决策

| ID | 决策问题 | 推荐 | 尚未决定/当前证据 |
|---|---|---|---|
| P-11 | P-06 的 H0 pending 如何落实到所有读路径？ | `frame_run` 未确认时 derived pending；CURRENT、`bsim list`、Cases、frame gate 同源 | 用户已确认可观察策略；legacy run 的兼容和 `revise` 后的 pending 规则需在 run-protocol change 设计。当前 spec 仍按 RUN question 空白/placeholder 判 pending |
| P-13 | `basis_authorize` 如何作为独立控制确认呈现？ | 明示它是针对当前 Basis digest 快照的授权/准入，不伪装为方案采纳 | 它是独立 ledger row/gate；业务 checkpoint 不受“三次交互”上限约束，但 UI、timeout 和 consent provenance 仍待核 |
| P-14 | 哪些输入硬拒绝、哪些软引导，以及敏感声明如何处理？ | 只硬拒绝明确产品越界；混合请求先由用户确认收窄；引用词不触发拒绝；语义不清时说明边界并交 H0 | scenario matrix 有预期话术；语义误判、敏感/secret 声明、真人输入仍需 review 和验证 |
| P-17 | `executive-ux`、`new-simulation-entry` 与本主 issue 如何决定后续 change set？ | `new-simulation-entry` 保留现有 case-create route owner；本主 issue owns intake/manager journey 与跨能力验收；仅按 capability/landing/review boundary 另拆 | active entry change 与 P-06、race、session link 的 gap 尚需 reconciliation；task 4.3 仍未完成 |
| P-19 | H0/H1/H2 各业务 checkpoint 的 actual Ask card / answer ids / ledger rows mapping 是什么？ | H1 单次 answer 可表达 route + comparison set，并写明对应 rows；no-candidate H1/H2 answer 写两行；timeout/skip 不产生 row | 通用 spec 要求 H0/H1/H2 各一张 card；OPERATIONS 等说 no-candidate H1/H2 合并，但 COMMUNICATION 仍有两套模板。H0 authorization carrier（P-07）及 H1 composite card 都需在 spec/skill/card schema/projection/tests 统一；no-candidate 四态 H2 已确认支持但尚未实现 |
| P-20 | 多候选的 PLAN digest/PEV iteration/verdict 与 retry 如何绑定？ | comparison set 每项有 PLAN revision identity 与独立 PEV-C history；当前 revision 全组 pass 后才 H2 | 用户已决定逐一 PEV-C；当前 state 仅有一个 active-candidate slot，PEV gate 只读一个 PLAN，是与目标不匹配的 production gap。需设计可重复、可追溯的多候选验证记录和聚合 gate；failed candidate 不得静默忽略。prototype 仅假设 failed PLAN 先由责任人发起修订、内存 revision counter 加一、然后 retry；没有修改 PLAN 文件或计算 digest。这不是用户已选择的恢复政策。revision owner、重试上限、是否可经用户决定移除候选及其 H2/FINAL 映射待 change design。 |
| P-18 | case 保存、敏感级别、留存和删除如何告知？ | 用户可读、能找到并删除其 case；提交前说明本地存储与处理限制 | P-16 已决定格式/大小；数据保留期、restricted/secret 材料策略和删除流程尚未批准/live 验证 |
| P-21 | DSH shell 的 Composer/Trajectory/token 如何说明？ | 明确这些由宿主控制，BizSim 只负责自己的 guide、case surfaces、原生 Ask 内容和业务交付 | 当前 live slots/props 尚未核验；不承诺 BizSim 可隐藏或重排宿主 UI |

## 当前冻结的非目标

- forecast、probability、Monte Carlo；
- 自动采纳/执行；
- 从零生成完整 BP；
- 法律/税务/审计意见；
- 多问题合并 case；
- 第二状态权威、第二 HITL 写路径、shell fork；
- 以静态 test、operator L4 或历史截图代替真人 UI 走查。
