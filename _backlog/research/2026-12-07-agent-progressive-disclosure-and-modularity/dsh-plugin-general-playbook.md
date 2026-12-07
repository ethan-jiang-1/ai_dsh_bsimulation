---
topic: 2026-12-07-agent-progressive-disclosure-and-modularity
intent: 跨仓通用的 DSH 插件/智能体仓渐进披露与模块化治理手册，合流 Matt 工程 Skill 套件与 vendor/dsh 原生治理方法及宿主运行时原语
---

# DSH 插件仓渐进披露与模块化治理通用手册

> 适用范围：**跨仓泛化层（Portable）**——适用于所有基于 DSH 宿主构建的插件/智能体仓库。本文档**零前置对话上下文假设、零单仓专有规则绑定**，完整合流 **Matt Pocock 工程 Skill 套件**与 **`vendor/dsh` 原生治理方法及宿主运行时原语**；其他 DSH 仓可直接整篇借鉴，再按第 8 节填入目标仓本地槽位。

---

## 1. 背景与双智能体消费者模型（为什么 DSH 插件仓不能照搬传统软件仓）

**DSH 插件/智能体仓同时服务两类智能体消费者**，面对长文档与长代码交织，“每次加载不长不短（渐进式披露）”必须在两条消费者链路上分别衡量：

| 消费者 | 它是谁 | 消费哪些面 | “太长”的真实代价 |
|---|---|---|---|
| **Consumer B：运行时产品智能体** | 跑在 DSH 会话中的插件角色预设（presets）与子代理 | 角色 `preset`、按需 `SKILL.md`、注入型工作区手册与参考册、插件 CLI / 工具返回 | **常驻字节每轮计入 KV-cache 与注意力预算**；按需手册与技能过密混装，会诱发跳步或过早收尾 |
| **Consumer A：开发维护智能体** | 维护本仓库的编程智能体 | 根 `AGENTS.md`、二跳工程文档、规格/决策层、仓级开发 skills、插件源码、门禁/探针/运维脚本与回归测试 | **高频变更热点 × 文件体量 × 多职责混装（缺乏 Locality）** 吃爆有限工作窗口，增加跨文件误改率 |

---

## 2. 双来源方法工具箱（零前置上下文完整清单）

### 2.1 来源 A：Matt Pocock 通用工程 Skill 套件（本机全局安装，非仓自带）

通常安装在维护者本机的全局 skill 目录（`~/.agents/skills/` 或 `~/.gemini/config/skills/`），**不是仓库自带文件**。使用前须区分两种权限：**Model-invoked**（模型可自主读取 `SKILL.md` 执行）与 **User-invoked**（`disable-model-invocation: true`，必须由人类显式输入 `/skill-name` 触发）。

#### 阶段 A — 调研与诊断直接依赖的 Skills

| Skill | 触发方式 | 来源文件 | 我们借用了什么核心标尺 |
|---|---|---|---|
| `ask-matt` | User-invoked | `SKILL.md` + `PHASE-BOUNDARIES.md` | **总路由与阶段边界树**：推荐前必先读 `SKILL.md`；~150k tokens **smart zone** 概念与阶段切换五选一（Continue / Clear / Handoff / Subagent / Compact） |
| `writing-for-agents` | Model-invoked | `SKILL.md` + `SKILL-MECHANICS.md` | **文档/提示词设计力学**：三层信息梯（`In-file step → In-file reference → Disclosed reference`）、**分支测试（branching）**与 **Context pointer**、**Context load vs Cognitive load**、**Co-location**、防 **Sprawl**、清晰 **Completion criteria** 防 premature completion、**Leading words**、**Pruning**（清环境可查缓存/过时 **sediment**/**no-ops**/重复），以及 `SKILL-MECHANICS.md` 的 invocation 切分与路由模式 |
| `codebase-design` | Model-invoked | `SKILL.md` + `DEEPENING.md` + `DESIGN-IT-TWICE.md` | **代码与测试架构标尺**：**Deep Module（小接口 + 深实现）** vs **Shallow Module**、**Seam**、**Adapter**、**Leverage**、**Locality**、**Deletion test**、**Interface is the test surface（replace-don't-layer）**、4 类依赖测试法及并行接口比选 |

#### 阶段 B — 架构选点、深度拷问与会话复盘要用的 Skills

| Skill | 触发方式 | 内部联动 | 什么时候调用 & DSH 仓关键用法 |
|---|---|---|---|
| `improve-codebase-architecture` | User-invoked | `codebase-design` + `grilling` + `domain-modeling` | **先出图再定接口（不直接改代码）**：干净上下文扫摩擦点 → 生成临时 HTML 报告（含 Before/After 图）→ 选中后访谈定 seam。**注意：调用时必须显式点名热测试巨石和门禁/探针巨石，防止只扫业务源码** |
| `retro` | User-invoked | 第 1 步拉起 `writing-for-agents` | 刚结束一次真实研发会话或拿到运行期 trace 后执行，定位缺导航指针、过大 `AGENTS.md`、无效 `no-ops`、以及**能下沉成自动门禁而直接从文档删掉的规则** |
| `grill-with-docs` | User-invoked | `grilling` + `domain-modeling` | 方案拍板前在仓库内深度访谈并沉淀术语/决策（无仓库上下文改用 `grill-me`） |

#### 阶段 C — 拍板后落地改代码与验收要用的 Skills

| Skill | 触发方式 | 什么时候调用 & 核心机制 |
|---|---|---|
| `to-spec` → `to-tickets` | User-invoked | 跨文件、多会话重构转为单窗口垂直切片票（含阻塞边）；大范围机械重构直接用 `to-tickets` 内置的 **expand–contract** 分批保持每批绿灯 |
| `implement` / `implement-spec` | User-invoked | 小改用 `implement`；多票图用 `implement-spec`（按阻塞前沿并行派生 worktree 子代理，代理间仅传 **context pointers**） |
| `tdd` + `code-review` | Model-invoked | 公共接口红-绿测试；`code-review` 用两个干净上下文并行子代理做 Standards（含 Fowler 坏味道基线）vs Spec 双轴审 |

**无 Matt 套件时的自包含兜底**：如果来借鉴的仓库未安装上述全局套件，本文档第 4–7 节已将核心判据、四维盘点协议与拆留规则完整内联，零外部依赖即可执行。

### 2.2 来源 B：`vendor/dsh` 上游原生治理 Skills 与工程门禁（仓内只读借鉴）

所有基于 DSH 宿主的仓库都在 `vendor/dsh/` 子模块里自带了一整套经过上游大规模验证的治理标准（只读借鉴，严禁改动）：

| DSH 原生方法 / 门禁 | 上游真源位置 | 它补齐了 Matt 套件的什么盲区 |
|---|---|---|
| **`dsh-doc-writing` + `vendor/dsh/docs/AGENTS.md`** | `vendor/dsh/.agents/skills/dsh-doc-writing/SKILL.md`<br>`vendor/dsh/.agents/skills/dsh-doc-writing/references/structure-hierarchy.md`<br>`vendor/dsh/docs/AGENTS.md` | **仓库级分层与页内渐进结构**：**One home per fact**（父页只写直接子级职责与链接）；页内按 `Summary`（英文包 README ≤ 100 词）→ `TOC` → 用户基本用法 → 高级配置 → `<details>` 折叠的概念/Source Map（禁枚举 API）→ 末尾唯一非权威 `Dev Note`；**slop checklist** 清重复与过程历史 |
| **窄词数预算门禁（拒绝对全仓设上限）** | `vendor/dsh/scripts/verify-doc-budgets.ts`<br>`vendor/dsh/scripts/doc-budgets.manifest.json`<br>`vendor/dsh/.agents/notes/archived/process/2026-07-04-doc-tiers-and-budgets.md` | 只卡易膨胀的常驻入口文档（留 ≥5% 余量，红灯顺序 **Relocate → Condense → Raise**），明确否决“对完整参考文档设统一字数上限”；大参考页按“单次查找需扫多少无关组”与既定 domain owner 拆分（`vendor/dsh/.agents/notes/proposed/process/2026-08-20-audience-first-documentation-quality.md`） |
| **`agent-experience`** | `vendor/dsh/.agents/skills/agent-experience/SKILL.md` → `vendor/dsh/packages/preset/agent-preset/skills/dsh-doc/references/tool-design.md` | **上下文效率 6 原则**（极小起步、显式发现、关键约束前置、有界输出、局部邻接上下文、**`Evaluate total work`——省上下文不能以增加多轮搜索/重复读/犯错为代价**）+ **工具定义 5 原则**（删显见约束、描述行为不描述实现、参数规则放参数上、每条事实只说一次、改动前后量首轮 prompt token） |
| **`dsh-prose-standard` + `dsh-trim-cot-leakage`** | `vendor/dsh/.agents/skills/dsh-prose-standard/SKILL.md`<br>`vendor/dsh/.agents/skills/dsh-trim-cot-leakage/SKILL.md` | **保命题完整（Preserve the complete proposition）**——强调“字数变短本身不是改进”，删过程废话但不删行为/时机/失败/所有权边界；用“仅凭 HEAD 能否独立核实”清洗思维链与评审历史沉积 |
| **`dsh-find-simplifications` + 克隆/行宽门禁** | `vendor/dsh/.agents/skills/dsh-find-simplifications/SKILL.md`<br>`vendor/dsh/.jscpd.json`<br>`vendor/dsh/.oxlintrc.json` | **先做减法再做重组**：猎杀无闭环字段、不影响动作的伪区分、重复缓存与把组合当策略；用 `.jscpd.json` 抓跨文件克隆，用 `@stylistic/max-len`（140 字符，排除字符串/URL）防横向压行，且**故意不设全仓单文件 `max-lines` 硬上限** |
| **`dsh-doc` 渐进路由样板** | `vendor/dsh/packages/preset/agent-preset/skills/dsh-doc/SKILL.md`<br>`vendor/dsh/.agents/notes/implemented/architecture/2026-09-27-progressive-office-skills.md` | **Skill 自身的渐进披露范式**：主 `SKILL.md` 仅 41 行，把 16 份专题放 `references/` 并附完整任务路由表，直接指示模型“**这是完整清单，不要枚举目录，按需只读对应文件**” |

---

## 3. `vendor/dsh` 宿主运行时的 6 大原生渐进披露原语（绝不重复造轮子）

在解决 Consumer B（运行时智能体）上下文压力前，**先核查插件宿主是否已经挂上了原生能力**。`vendor/dsh/packages/bundle/base/cordis.patch.yml`（`dsh-base`）默认已包含下面绝大多数插件，宿主层自带的能力不应在插件业务层自建第二套：

| 原生插件 / 原语 | 真源参考 | 解决什么问题 & 关键机制 |
|---|---|---|
| **`dsh-agent-instructions`** | `vendor/dsh/packages/context/agent-instructions/README.md` | **on-touch 子目录 `AGENTS.md` 延迟注入**：只有当 `read`/`write`/`edit` 触达更深子目录时，才按 **append-only** 注入该目录 `AGENTS.md`（不破坏 KV-cache 前缀），并对全局链/项目链分别按 `maxBytes` 先删宽泛父级再截断最具体文件 |
| **`dsh-tool-skill`** | `vendor/dsh/packages/skill/tool-skill/README.md` | **目录常驻 + 正文按需加载**：常驻只发限长摘要（`catalogDescriptionMaxLength: 500`），调用 `skill` 或 `/name` 才注入完整正文；支持 `disable-model-invocation` 零常驻负载 |
| **`ctx.tools.restrict()`（ToolSearch）** | `vendor/dsh/docs/cookbook/extension-cookbook.md` | 按阶段或范围动态替换可见工具集合，注册表自动保持展示、查找与执行对齐 |
| **`dsh-spill-policy` + `dsh-spill-local`** | `vendor/dsh/.agents/notes/implemented/architecture/2026-07-08-tool-output-spill-files.md` | 工具最终文本超 `maxInlineTokens` 时自动保留有界预览并把完整内容落入 session 私有文件，返回不透明 `locator` + `retrievalHint` 供模型按需 `read`/`grep` |
| **`dsh-compaction-tool-result-pruner`** | `vendor/dsh/packages/compaction/compaction-tool-result-pruner/README.md` | 承压触发时**零模型调用**剪枝旧工具结果中段（默认超 `8,192` 字符留头 `4,096` + 尾 `1,024`），完整原文仍保留在 session log 中可供回放 |
| **`dsh-tool-fs` / `dsh-tool-lsp` / `dsh-ptc-runtime`** | `vendor/dsh/packages/fs/tool-fs/README.md`<br>`vendor/dsh/packages/lsp/tool-lsp/README.md`<br>`vendor/dsh/packages/ptc-runtime/README.md` | `read` 原生分页流式读（`offset`/`limit`、`readMaxBytes: 51200`）；`lsp` 做定义/引用精准跳转免全文 grep；PTC 用 `run_code` 把大体积数据加工留在代码侧不进上下文 |

---

## 4. DSH 插件仓共有的六类载荷面与典型病灶

| 载荷面 | 典型目录形态 | 最常见病灶 |
|---|---|---|
| **1. 运行时常驻层** | `<pack>/presets/*/preset.patch.yml`、skill 目录摘要、注入 `AGENTS.md` | 常驻预算贴顶（>90%）、规则只增不减、跨载体重复声明 |
| **2. 运行时按需层** | `<pack>/presets/*/skills/*/SKILL.md`、工作区参考册与模板 | 过密单行挤压诱发 premature completion、多语言/多分支内容混装 |
| **3. 开发入口与二跳文档** | 根 `AGENTS.md`、`docs/`、规格与决策层、仓级开发 skills、历史归档 | 顶层很瘦但二跳操作文档发胖、抄写环境缓存、归档膨胀拖慢检索 |
| **4. 热测试巨石** | 整端装配、客户端集成、大型契约 spec | 复杂度门禁只管源码不管测试，每次修 bug 往末尾追加用例 |
| **5. 控制面与探针巨石** | 门禁检查（gates）、E2E/CDP 探针、开发启动脚本 | 游离于产品复杂度预算之外，堆成千行级多职责脚本 |
| **6. 插件源码** | `host/`、`client/`、`core/`、`lib/`、`cli/` | 一边是多职责混装（Divergent Change），另一边是行数一刀切逼出的 Goodhart 压行与浅碎片 |

---

## 5. 四维交叉盘点协议（其他 DSH 仓 5 分钟复刻体检）

**严禁只按“单文件行数 Top N”做拆分清单**。任何 DSH 仓做基线体检时，应排除依赖目录、构建生成物、本地运行态与已归档历史，同时采集四维交叉信号：

1. **维 1 — 分消费者 × 分载荷面体量**：统计各面的文件数、总行数、总字节、CJK 加权粗估 token（`汉字×1.5 + ASCII×0.25`）、`>=300L` / `>=500L` 分布；单独统计历史归档区体积并检查 `.rgignore` 是否屏蔽历史归档。
2. **维 2 — 行密度与单行峰值（抓 Goodhart 压行）**：对设有行数上限的目录额外统计 `Bytes/Line`、`>160ch` 行数与 `maxLine`。参考 `vendor/dsh/.oxlintrc.json` 的 `@stylistic/max-len`（140 字符）定位被行数上限逼出的横向压行畸变。
3. **维 3 — Git 近期热点 × 体积（算热点上下文税）**：拉取近 60–100 次提交的文件改动频次，按 `改动频次 × 当前字节数` 排序，把真正高频吃上下文的“热点 × 大体积 × 多变更原因”文件推到 P0。
4. **维 4 — 运行时常驻余量与技能密度**：核对常驻 preset/指令字节占比（>90% 即告警）、skill catalog 占比、单个 `SKILL.md` 的平均字节/行与完成判据清晰度、参考册是否按语种/阶段分支披露，以及宿主原语（`dsh-agent-instructions`、`dsh-spill-policy` 等）是否被真正复用。

---

## 6. Matt × `vendor/dsh` 合流分面路由表

| 治理面 | 起手 Skill（合流配方） | 下游接力 | 执行护栏 |
|---|---|---|---|
| **运行时提示词、技能与按需手册**（Consumer B） | `writing-for-agents` + DSH `agent-experience`（`tool-design.md`）+ `dsh-doc` 41 行路由+`references/` 样板 | `retro`（基于真实 run trace） | 先对常驻层做规则代谢与去重；检查是否可直接复用 `dsh-agent-instructions`（按触达注入）、`ctx.tools.restrict()`、`dsh-spill-policy`、`dsh-compaction-tool-result-pruner`；遵守 **`Evaluate total work`** |
| **开发期二跳文档 & 仓级 skills**（Consumer A） | `writing-for-agents` + DSH `dsh-doc-writing` + `dsh-prose-standard` + `dsh-trim-cot-leakage` | `retro`（刚结束一轮复杂改动后） | 只卡常驻入口不卡完整参考；红灯走 **Relocate → Condense → Raise**；删过程废话但**保命题完整**；按头等指针下沉多分支参考 |
| **热测试巨石 & 控制面/探针巨石** | 先跑 DSH **`dsh-find-simplifications`**（做减法删多余义务）→ 再用 **`improve-codebase-architecture`**（**显式点名测试/门禁/探针**）+ **`codebase-design`** | 小改 `implement`；大改 `to-spec` → `to-tickets` → `implement` / `implement-spec` | 测试先抽共享装配深模块再按正交契约域切分；门禁巨石保留原文件作为**单一公共导出门面** |
| **插件源码**（`host` / `client` / `core` / `lib`） | `dsh-find-simplifications`（删冗余+去克隆）+ `improve-codebase-architecture` + `codebase-design` | `DESIGN-IT-TWICE.md` 并行比选；按目标仓纯重构通道落地 | 只拆 Divergent Change；用“行宽/克隆/职责”而非“全仓单文件 `max-lines`”治压行与浅切片 |

---

## 7. 通用判据：「真该治」vs「别乱拆」与六大跨仓反模式

### 7.1 拆留双表

- **真该治（优先动手）**：① 高频热点 × 多变更原因 × 大体积的巨型测试或控制面脚本；② 混装多语言/多分支且整篇吞入的二跳文档与运行时参考册；③ 常驻占满 `>85%–90%` 且缺代谢的 preset；④ 显露 Divergent Change、跨文件克隆或 Goodhart 压行/浅拆的源码。
- **别乱拆（维持或仅局部清洁）**：① 零外部耦合、小接口、低热度的纯解析/纯算法深模块；② 承载单一硬不变量的文法/状态内核；③ 已受门禁控在预算内的精简入口链；④ 必须每轮常驻的安全/流程硬护栏（不能用弱指针稀释触发可靠性）。

### 7.2 六大跨仓反模式

1. **Goodhart 单文件行数一刀切**：硬卡 `<= N` 行而不看行宽与职责，逼出超长压缩行与浅文件碎片；
2. **只治源码、盲视测试与门禁/探针巨石**：放任千行测试与门禁成为日常开发第 1 上下文黑洞；
3. **把深模块切碎成浅透传层**：每跳多一层接口，智能体理解一次逻辑就多翻数个文件；
4. **违背 `Evaluate total work` 与命题完整性的盲目砍字**：把必读约束或行为边界砍掉后，表面字数少了，实际引发更多搜索、重复读和返工；
5. **只压缩运行时提示词而不做重复度行为评测**：拿 `n=1` 试跑或静态字节差代替真实稳定性证明；
6. **在插件层自建截断/溢写/按触达加载轮子**：忽略宿主 `dsh-base` 已原生提供的 `dsh-spill-policy`、`dsh-compaction-tool-result-pruner` 与 `dsh-agent-instructions`。

---

## 8. 跨仓接入清单：4 个本地槽位与 Skill 升格蓝图

其他 DSH 插件仓借鉴本手册时，只需填入以下 4 个本地槽位即可落地：

1. **Slot 1 — 运行时载体与常驻预算门禁**：目标仓的 preset / skill / 注入指令路径、常驻上限测试、以及 `dsh-base` 原语启用情况。
2. **Slot 2 — 开发文档与权威决策层**：目标仓的入口预算、权威层形态（OpenSpec 四象限或 `docs/` + `notes/`）、以及链接/词汇/词数门禁。
3. **Slot 3 — 纯重构变更通道与防基线松动守卫**：纯结构重构通道、测试车道命名规则，以及禁止在无关 diff 中松动的质量基线。
4. **Slot 4 — 运行时行为评测与规则代谢门槛**：回放/快照原语、重复度评测门槛与旧规则淘汰规范。

- **如果要把这套合流方法升格为跨仓可复用 Skill**：见 [skill-graduation-blueprint.md](skill-graduation-blueprint.md)。
- **如果要看 BizSim 本仓的 4 维体检与 4 槽填表样例**：见 [2026-12-07-bizsim-surface-audit.md](2026-12-07-bizsim-surface-audit.md) 与 [bizsim-remediation-plan.md](bizsim-remediation-plan.md)。
