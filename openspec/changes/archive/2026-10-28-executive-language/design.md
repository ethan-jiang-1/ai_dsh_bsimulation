# Design

## Context

BizSim 的 5 个 preset 人设已经是中文，但没有任何一条规则要求模型用中文写面向用户的正文。Panel verdict 的 `rationale`、FINAL brief 的 `confidence_reason`、crux 的 `why` 都由模型自由语言生成，实际案例里大量是英文。UI 字典只管界面标签，管不到模型产出。

对话形态同样没有契约。`reference/OPERATIONS.md` 已经规定"每个检查点一次 `ask_user_question`、推荐置首、不中途问"，但那是 Agent 手册，不是 spec 要求；阶段之间也没有固定的汇报结构。

本 change 把这两件事变成 `run-protocol` 的可观察要求，并且只动 prompt/参考文件，不动状态、投影与渲染。

## Goals / Non-Goals

**Goals**

- 面向管理者的正文用中文；标识符、枚举、路径、代码保持英文。
- 每个阶段结束有一条固定 5 行简报，管理者能在 30 秒内读完。
- H0/H1/H2 各一张卡：一个问题、有限选项、推荐置首、每项有后果、不中途问。

**Non-Goals**

- 不做 UI 渲染、过程页、决策卡布局（C2）。
- 不做一页纸导出（C3）。
- 不改壳语言；壳由 profile/浏览器决定（D65）。
- 不新增状态字段、不新增 HITL 机制、不替代 `bsim decide`。
- 不做机器判分（比如用模型给"中文比例"打分）。

## Decisions

### D1 — 规则放 persona 首段，细则放进 case 的 communication reference

5 个 preset 各加一句硬规则，保证任何角色（包括一次性 subagent 的 panelist/validator）都收到。详细的 5 行模板、卡片模板、禁用词表放 `reference/COMMUNICATION.md`，由 Lead 按需加载，避免 persona 膨胀。

### D2 — 5 行简报是"人读的格式"，不是机器 schema

固定标签：`进度 / 结论 / 依据 / 待定 / 可靠性`。不要求逐字匹配，不引入 JSON。格式偏差由界面降级（C2）和走查处理，不阻塞 run。

### D3 — 一卡一检查点沿用现有 HITL 协议

不新增工具、不新增 option。H0 `frame_run`、H1 `review_route`、H2 `candidate_disposition` 的枚举保持不变；卡片只负责把枚举翻译成人话并补后果。

### D4 — keyless 测试只证明"规则在场"，行为由走查证明

`tests/contracts/executive-language.test.mjs` 检查 5 个 preset 含规则、reference 含 5 行模板与三类卡片、Lead 引用 reference。它不调用模型，因此不能声称"模型会遵守"；验收另有一条真实 run 的逐条对照。

### D5 — 旧案件不迁移

`reference/` 是 case 内的复制。旧案件保持原样，新案件在 `bsim init` 时复制新文件。不做 in-place 改写，避免破坏已冻结的 case。

## Alternatives

- **全量 i18n 框架**：把模型输出接进翻译层。否决：模型正文不是静态 UI 文案；翻译层不可审计，且会制造"原文/译文"两套真相。
- **只在 UI 层翻译 verdict**：否决：需要第二个模型或词典，增加不可追溯的改写；FINAL 文件仍是英文。
- **不约束模型，只改壳和 UI 文案**：否决：管理者读到的结论仍然是英文，核心问题没解决。
- **把 5 行简报做成严格 JSON**：否决：管理者读 JSON；模型格式失败率高；会变成新的 gate。
- **在 preset 里内联完整模板**：否决：5 个 preset 重复维护，prompt 膨胀，且 panelist 不需要全部模板。

## Risks / Trade-offs

- **模型不遵守**：概率存在。缓解：规则放首段、reference 给例子、每个 change 用一次真实 run 抽查；不把"格式正确"做成硬 gate。
- **prompt 稀释**：细则进 reference，persona 只留一句；Lead 的入口技能已经按需加载。
- **中文术语漂移**：术语表先放 COMMUNICATION.md，C2 再抽到 UI 字典；两处不一致由走查发现。
- **旧案件体验不一致**：旧案件没有 COMMUNICATION.md，Lead 会按 persona 的通用规则工作；可接受，且不破坏可复现性。
- **增加一次人工走查**：每个 change 的退出条件包含真实 run 对照，成本约 1 小时。

## Migration Plan

- 无状态迁移，无 schema 变更。
- 新案件：`bsim init` 复制 `templates/run/reference/COMMUNICATION.md` 后自动生效。
- 旧案件：不复制、不改写；需要新格式时用 `bsim migrate-case` 复制前进，或新建案件。
- 发布说明注明"新案件启用管理者沟通规范"；回滚只需还原 preset 与 reference 文件。
