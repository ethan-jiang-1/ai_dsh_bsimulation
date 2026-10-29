# BizSim 产品定义待拍板项

未标记“已确认”的项目都是研究建议，不是已批准的产品契约；只有决策人确认后，才应进入 OpenSpec change 的 proposal/spec。

## 已确认

| ID | 决策 | 确认方式 |
|---|---|---|
| P-01 | 首版主任务为 Decision Review：围绕已有业务材料和一个经营决策，评审单方案或比较有限路径；不是预测器、BP 生成器或自动决策器 | 用户选择 Decision Review 作为首版主任务 |
| P-02 | 没有用户候选时允许单方案评审，但必须明示“未进行候选比较” | 用户明确选择允许单方案评审 |
| P-03 | Lead 仅在 H0 获得用户明确授权后才可起草有限候选；候选为 draft，不能自动变成已确认候选或采纳对象 | 用户确认候选起草必须经 H0 明确授权 |
| P-04 | 每次最多比较 3 个用户候选；基准/不行动路径另计；超出时要求用户选子集或拆分 case，不得静默截断 | 用户明确选择最多 3 个候选 |
| P-05 | 决策关键缺口未解决时，允许 `conditional_go` 仅当它带可验证前置条件，且条件未满足前不得执行/采纳；无可核验条件时必须为 `insufficient_evidence` | 用户明确选择允许条件推荐并要求验证条件 |
| P-06 | 新建表单问题先写入现有 `RUN.md## Decision question`；Cases 显示待 H0；Lead 在 H0 确认/改写同一字段，确认前不推进；不另建 `REQUEST.json` | 用户明确选择 `RUN.md` 单载体 |

## 待确认

| ID | 决策问题 | 推荐 | 尚未证明/原因 |
|---|---|---|---|
| P-07 | H0 候选草拟授权如何记录？ | 在 H0 原生 Ask 中明确显示授权选项/确认语句，并以可审计、不可由默认值推导的 decision evidence 保存 | 现有 `frame_run` 只有 `confirm|revise|stop`；用户确认了“必须授权”，未确认 ledger field/option、session-only record 或卡片布局。不得默认新增 enum |
| P-08 | 已确认的 1–3 个候选如何真正“比较”，与单个 PEV-C active candidate 的关系是什么？ | 先确认完整 comparison set，再对各候选提供同一组 criteria/scenario 对照；PEV-C 明确只验证哪个方案及为何 | 现有 `state.active_candidate` / PEV-C 每次只绑定一个候选 PLAN；规范没有 comparison set 的数据载体、统一评分/criteria projection 或 max-3 gate。另有 `review_route` 在 reviewed、`candidate_selection` ledger/spec 允许 reviewed 写而 projection 只在 candidates 提示，且未发现对应 Ask producer。先确定比较 vs 验证的分工，再定 H1/候选确认卡。 |
| P-09 | 单方案 `decision_review` finalize 的 H2 disposition 限制是什么？ | 允许 `adopt|revise|alternative|reject`，并让 FINAL 与 H2 保持一致 | 当前 ledger 对无 active candidate 只接受 H1 finalize + H2 adopt；但 deliver skill / FINAL outcome enum 宣称四种 disposition 都支持。需决定修代码/spec，或缩小无候选用户承诺并给 revise/reject 合法恢复路径 |
| P-10 | `conditional_go` 和 H2/行动执行如何绑定？ | 将 guard 与可验证来源、owner、核验时点及未满足前禁止的动作明确关联；只有满足 guard 才能执行动作 | 当前 brief schema 仅有 recommendation enum 与普通 conditions 列表，没有专门的结构 gate 验证 guard，也不证明外部执行被阻断 |
| P-11 | Proposed question 的 pending status 如何成为规范？ | `RUN.md` 保存单一 question；H0 confirmation 由 `frame_run` row 派生，CURRENT、`bsim list`、Cases 和 frame gate 一致遵守 | 与当前规范“非空非 placeholder 即正式题目/H0 替换 question”冲突；必须作为未来 run-protocol change，且 H0 confirm 前禁止推进 |
| P-12 | H0/H1/H2 与 run type/route 的 Ask 卡数如何定义？ | 一张 user decision card 可以写入多个对应 ledger rows 时，规范明确其 mapping；candidate path 不在 checkpoint 中间隐式追加卡 | 通用 spec 要求 H0/H1/H2 各一张卡；OPERATIONS/synthesize/deliver 说无候选 finalize 合并 H1+H2，COMMUNICATION 仍给两张模板。无候选 candidate_disposition revise/alternative/reject 还有 CLI 不支持问题 |
| P-13 | `basis_authorize` 如何向用户表达？ | 解释为对当前 Basis digest 快照的授权/准入，不伪装成方案采纳；如需要人同意，应显示独立控制动作和后果 | `basis_authorize` 是独立 ledger row 和 gate，当前 phase 在 `basis`；“三个 checkpoint”文案易误计 |
| P-14 | 哪些请求硬拒绝、哪些软引导？ | 只硬拒绝明确产品越界；混合请求让用户确认收窄；引用词不触发拒绝；语义不明时说明边界并交 H0 | 规则须由 scenario matrix 和真人输入验证；不能把关键词分类误作完备语义能力 |
| P-15 | DSH Goal 和 Agent Team 能否对用户承诺？ | 首版不把 Goal 或 Team UI 作为必要工作流；Lead/session 与 subagent 是执行架构，Process 只展示经过验证的摘要 | 当前 Config/Client 组合未 live 确认这些 UI surface；不能把源代码存在说成当前 profile 已挂载 |
| P-16 | 首版文件输入格式、容量、敏感信息提示和保存/删除路径是什么？ | 提交前明确可读取文本类型、UTF-8/1 MiB 边界、失败恢复、case 保留与用户可删路径；暂不承诺 PDF/DOCX/OCR | 当前入口实现与完整 case lifecycle 尚未通过 live walkthrough 验证 |
| P-17 | 三张历史 issue 与 active `new-simulation-entry` 如何拥有 Changes？ | `new-simulation-entry` 继续拥有 case-create route；主 issue 拥有 intake/manager journey review；仅按 capability/landing/review boundary 另拆 change | active change proposal/tasks 与新统一 journey 尚未 reconciliation；改动前先核对唯一 owner |
| P-18 | DSH shell 的 Composer/Trajectory/token 如何说明？ | 明确宿主控制的 UI 不归 BizSim 隐藏/重排承诺；BizSim 只负责自身 guide、case surfaces、native Ask 内容和业务结果 | 这是 integration UX 约束；当前 live slots/props 未完成验证 |

## 当前冻结的非目标

- forecast、probability、Monte Carlo；
- 自动采纳/执行；
- 从零生成完整 BP；
- 法律/税务/审计意见；
- 多问题合并 case；
- 第二状态权威、第二 HITL 写路径、shell fork；
- 以静态 test、operator L4 或历史截图代替真人 UI 走查。
