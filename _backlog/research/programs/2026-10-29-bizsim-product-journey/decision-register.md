# BizSim 产品定义待拍板项

这些是研究结论中的推荐，不是已批准的产品契约。只有决策人确认后，才应进入 OpenSpec change 的 proposal/spec。

| ID | 决策问题 | 推荐 | 尚未证明/原因 |
|---|---|---|---|
| P-01 | 首版唯一主任务是什么？ | Decision Review：一个经营决策 + 已有材料 + 有界条件评审 | 静态契约已支持，真实新人走查未做 |
| P-02 | 没有用户提供候选时能否完成评审？ | 允许单方案评审，但明确“未进行候选比较”；不自动制造 A/B/C | 现有 `decision_review` 下游 candidate 路径需要与单方案路径对齐 |
| P-03 | Agent 能否起草候选？ | 仅 H0 显式授权；候选标 `draft`，H1 前由人确认 | 需要统一 candidate、H1、H2 的行为契约 |
| P-04 | 候选比较上限是多少？ | 最多 3 个用户候选 + 可选 1 个基准/不行动路径 | 现有规范没有“有限”的数字，需产品确认后才写 gate/UI |
| P-05 | 关键缺口何时阻塞？ | 决策关键 missing/conflicting -> `human_now`/`hard_stop`；普通缺口可带 owner/route 继续 | Basis/spec 已有大部分规则，但用户表达和推荐条件需统一 |
| P-06 | “三次打扰”是什么意思？ | 三个业务 checkpoint，不把 basis digest/research approval/异常修复误称为 H0/H1/H2；面向用户必须明确额外授权 | OPERATIONS、COMMUNICATION、run-protocol 当前口径不完全一致 |
| P-07 | question 的身份是什么？ | 创建输入叫 `proposed_question`；H0 确认后的 `RUN.md` 才是正式问题身份；可留 `input/REQUEST.json` 原始请求快照 | 需要与 active `new-simulation-entry` change 统一 owner，避免第二 state authority |
| P-08 | 哪些请求硬拒绝？ | 只拒绝明确的产品边界；混合请求要求人收窄；材料正文中的引用词不触发拒绝 | 关键词/语义边界需测试和真人验证，不能用分类器假装完备 |
| P-09 | 新问题创建和体验改造如何拆 change？ | Case identity/root/session link 由 `new-simulation-entry` owner；intake/preflight 与 manager surfaces 依据独立 capability/landing/review boundary 再拆 | 当前三张 issue 有重复所有权，先不要开第二个并行 create change |
| P-10 | DSH Goal 是否进入首版入口？ | 不作为 BizSim case state 或 UI 必需；仅在连续多轮自动目标确有价值时使用 | 当前 Config 显示 Goal UI absent，不能把未挂载能力写成现状承诺 |
| P-11 | Agent Team UI 是否对用户承诺？ | 不对外承诺；Agent Team/analyst/panelist/validator 属执行过程，Process/技术层可呈现摘要 | Host rows 已有，但当前 Client graph 是否启用 Team UI 未 live 验证 |
| P-12 | 文件输入范围和材料生命周期？ | 首版明确可读取文本/Markdown及上限；不可读 PDF/DOCX/扫描件给恢复路径；case 是用户可读可删材料 | 当前表单 `FileReader` 可读文本，但没有对用户说明格式和保留边界 |

## 当前冻结的非目标

在这些 P 项拍板前，不新增：

- forecast、probability、Monte Carlo；
- 自动采纳/执行；
- 从零生成完整 BP；
- 法律/税务/审计意见；
- 多问题合并 case；
- 第二状态权威、第二 HITL 写路径、shell fork；
- 以静态 test、operator L4 或历史截图代替真人 UI 走查。
