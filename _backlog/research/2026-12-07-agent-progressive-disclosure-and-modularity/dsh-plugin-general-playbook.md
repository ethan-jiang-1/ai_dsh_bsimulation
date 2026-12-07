---
topic: 2026-12-07-agent-progressive-disclosure-and-modularity
intent: 跨仓通用的 DSH 插件/智能体仓渐进披露与模块化治理手册，合流 Matt 工程 Skill 套件与 vendor/dsh 原生治理方法及宿主运行时原语
---

# DSH 插件仓渐进披露与模块化治理通用手册

> **适用范围**：跨仓泛化层（Portable），适用于所有基于 DSH 宿主构建的插件与智能体仓库。
> **阅读前提**：零前置对话上下文假设、零单仓专有规则绑定。本文完整合流 **Matt Pocock 工程 Skill 套件**与 **`vendor/dsh` 原生治理方法及宿主运行时原语**；其他 DSH 仓可直接整篇借鉴，再按第 8 节填入目标仓的 4 个本地槽位。

---

## 1. 背景：双智能体消费者模型

DSH 插件仓不是传统纯代码仓，它**同时服务两类智能体消费者**。“每次加载不长不短（渐进式披露）”必须在两条消费链路上分别衡量，不能混为一谈：

| 消费者 | 它是谁 | 消费哪些面 | “太长/过密”的真实代价 |
|---|---|---|---|
| **Consumer B：运行时产品智能体** | 跑在 DSH 会话中的插件角色预设（presets）与子代理 | 角色配置、按需 `SKILL.md`、工作区注入指令与参考册、插件 CLI / 工具输出 | 常驻字节每轮计入 KV-cache 与注意力预算；按需手册混装或单行过密会诱发跳步、过早收尾（premature completion）或反复检索 |
| **Consumer A：开发维护智能体** | 维护本仓库的编程智能体 | 根 `AGENTS.md`、二跳文档、规格/决策层、仓级 skills、插件源码、门禁/探针/运维脚本与回归测试 | 高频热点 × 文件体量 × 多职责混装（缺乏 Locality）吃爆有限工作窗口，放大跨文件误改率 |

---

## 2. 双来源方法工具箱（零前置上下文完整清单）

### 2.1 来源 A：Matt Pocock 通用工程 Skill 套件（本机全局安装）

通常安装在维护者本机全局 skill 目录（`~/.agents/skills/` 或 `~/.gemini/config/skills/`），**并非仓库自带文件**。区分两类触发权限：
- **Model-invoked**：未设 `disable-model-invocation`，模型可自主读取，人类也可显式触发。
- **User-invoked**：设 `disable-model-invocation: true`，零常驻上下文负载，必须由人类显式输入 `/skill-name` 触发。

| 阶段 | Skill | 触发方式 | 借用的核心标尺 / 用法 |
|---|---|---|---|
| **A. 调研诊断** | `ask-matt` | User-invoked | 总路由与阶段边界树（`PHASE-BOUNDARIES.md`）；推荐前必先读 `SKILL.md`；~150k tokens **smart zone** 与五选一阶段切换 |
| **A. 调研诊断** | `writing-for-agents` | Model-invoked | 信息梯（`In-file step → In-file reference → Disclosed reference`）、**分支测试**与 **Context pointer**、双负载权衡（Context vs Cognitive load）、**Co-location**、防 **Sprawl**、**Completion criteria**、**Leading words**（少用否定式）、**Pruning**（清环境可查缓存/**sediment**/**no-ops**/重复）及 `SKILL-MECHANICS.md` |
| **A. 调研诊断** | `codebase-design` | Model-invoked | **Deep Module** vs **Shallow Module**、**Seam**、**Adapter**、**Leverage**、**Locality**、**Deletion test**、**Interface is the test surface**（`DEEPENING.md`）、4 类依赖测试法与并行接口比选（`DESIGN-IT-TWICE.md`） |
| **B. 选点复盘** | `improve-codebase-architecture` | User-invoked | 联动 `codebase-design` / `grilling` / `domain-modeling`；出 HTML 结构图与访谈定 seam（不改代码）。**关键用法：调用时必须显式点名热测试巨石和门禁/探针巨石，避免只扫业务源码** |
| **B. 选点复盘** | `retro` | User-invoked | 首步拉起 `writing-for-agents`；复盘真实研发会话或 run trace，找缺指针、过胖 `AGENTS.md`、`no-ops` 及可下沉为自动门禁的规则 |
| **B. 选点复盘** | `grill-with-docs` | User-invoked | 联动 `grilling` + `domain-modeling`；拍板前深度访谈并沉淀术语/决策（无仓库上下文改用 `grill-me`） |
| **C. 落地验收** | `to-spec` → `to-tickets` | User-invoked | 多会话大改拆为单窗口垂直切片票与阻塞边；大范围机械重构走 `to-tickets` 内置的 **expand–contract** 分批保绿 |
| **C. 落地验收** | `implement` / `implement-spec` | User-invoked | 小改用 `implement`；多票图用 `implement-spec`（按阻塞前沿派生独立 worktree 子代理，代理间仅传 **context pointers**） |
| **C. 落地验收** | `tdd` + `code-review` | Model-invoked | 公共接口红-绿测试；`code-review` 派生双并行干净子代理分别审 Standards（含 Fowler 坏味道基线）与 Spec |

> **无 Matt 套件兜底**：若目标环境未安装上述全局套件，本文第 4–7 节已将核心判据、四维盘点协议与拆留规则完整内联，零外部依赖即可执行。

### 2.2 来源 B：`vendor/dsh` 上游原生治理方法与工程门禁（仓内只读借鉴）

所有 DSH 插件仓都在只读子模块 `vendor/dsh/` 中自带上游验证过的治理标准，恰好补齐 Matt 套件在“仓库级文档体系、减法精简与反压行”上的盲区：

1. **`dsh-doc-writing` + `vendor/dsh/docs/AGENTS.md`（仓库级文档层级与页内渐进结构）**
   - 真源：`vendor/dsh/.agents/skills/dsh-doc-writing/SKILL.md`、`vendor/dsh/.agents/skills/dsh-doc-writing/references/structure-hierarchy.md`、`vendor/dsh/docs/AGENTS.md`。
   - 核心做法：**One home per fact**（父页只写直接子级的目的、职责与链接，细节沉入 owner 子页）；包参考页采用统一渐进结构：`Summary`（英文 ≤ 100 词）→ `TOC` → 基本用法 → 高级配置 → `<details>` 折叠的概念/Source Map（禁枚举 API）→ 末尾唯一非权威 `Dev Note`。
2. **窄词数预算门禁（只卡常驻入口，拒绝对完整参考设统一上限）**
   - 真源：`vendor/dsh/scripts/verify-doc-budgets.ts`、`vendor/dsh/scripts/doc-budgets.manifest.json`、`vendor/dsh/.agents/notes/archived/process/2026-07-04-doc-tiers-and-budgets.md`。
   - 核心做法：只对易膨胀的常驻入口设预算（棘轮下收时保留 ≥5% 余量，红灯固定走 **Relocate → Condense → Raise**）；明确否决“对所有完整参考文档设统一上限”，因为特性矩阵/追溯表每一行都是事实，大参考页应按“单次查找需扫多少无关组”与既定 domain owner 拆分（参见 `vendor/dsh/.agents/notes/proposed/process/2026-08-20-audience-first-documentation-quality.md`）。
3. **`agent-experience`（上下文效率 6 原则与工具定义 5 原则）**
   - 真源：`vendor/dsh/.agents/skills/agent-experience/SKILL.md` → `vendor/dsh/packages/preset/agent-preset/skills/dsh-doc/references/tool-design.md`。
   - 核心做法：极小起步、显式发现、关键约束前置、有界输出、邻接局部上下文，以及最关键的 **`Evaluate total work`**（省上下文只有在**不引发更多搜索、重复读或错误**时才有价值）；工具定义删显见约束、描述行为不描述实现、参数规则放参数上、每条事实只说一次、改动前后对比首轮 prompt token。
4. **`dsh-prose-standard` + `dsh-trim-cot-leakage`（保命题完整、清过程沉积）**
   - 真源：`vendor/dsh/.agents/skills/dsh-prose-standard/SKILL.md`、`vendor/dsh/.agents/skills/dsh-trim-cot-leakage/SKILL.md`。
   - 核心做法：**Preserve the complete proposition**（字数变短本身不是改进，删废话绝不删行为、时机、失败模式、所有权与边界）；用“仅凭当前 HEAD 能否独立核实”清除思维链与评审历史沉积。
5. **`dsh-find-simplifications` + 克隆/行宽门禁（先做减法，再谈拆重组）**
   - 真源：`vendor/dsh/.agents/skills/dsh-find-simplifications/SKILL.md`、`vendor/dsh/.jscpd.json`、`vendor/dsh/.oxlintrc.json`。
   - 核心做法：先猎杀多余维护义务（无闭环字段、不影响动作的伪区分、重复缓存、把组合当策略）；用 `.jscpd.json` 抓跨文件克隆；用 `@stylistic/max-len`（140 字符）控逻辑代码行宽，且**故意不设全仓单文件 `max-lines` 硬红线**。
   - **关键边界**：`vendor/dsh/.oxlintrc.json` 对 `@stylistic/max-len` 启用了 `ignoreStrings: true` 与 `ignoreTemplateLiterals: true`——它能拦普通逻辑代码压行，但**拦不住塞在 JS 字符串里的超长 CSS/模板文本**；样式与大段文本须靠独立格式/文件分离来治。
6. **`dsh-doc` 41 行路由样板（Skill 自身的渐进披露范式）**
   - 真源：`vendor/dsh/packages/preset/agent-preset/skills/dsh-doc/SKILL.md`、`vendor/dsh/.agents/notes/implemented/architecture/2026-09-27-progressive-office-skills.md`。
   - 核心做法：主 `SKILL.md` 仅 41 行，将 16 份专题放入 `references/` 并给出完整任务路由表，显式声明“这是完整清单，不要枚举目录，按需只读对应文件”。

---

## 3. `vendor/dsh` 宿主运行时的原生渐进披露原语（不重复造轮子）

动手优化 Consumer B（运行时智能体）之前，先对照 `vendor/dsh/packages/bundle/base/cordis.patch.yml`（`dsh-base`）核查宿主已有哪些原生能力，避免在插件层自建第二套截断、溢写或加载机制：

| 原生插件 / 原语 | `dsh-base` 状态 | 真源参考 | 解决什么问题 & 关键边界 |
|---|---|---|---|
| **`dsh-agent-instructions`** | 默认启用（`maxBytes: 65536`） | `vendor/dsh/packages/context/agent-instructions/README.md` | **on-touch 子目录指令注入**：仅当第一方 `read`/`write`/`edit` 触达更深子目录时，按 append-only 注入匹配的候选指令文件（默认 `AGENTS.md`/`CLAUDE.md`，不破 KV-cache）。**边界**：shell/`bash` 不触发，且只匹配 `instructionFileCandidates`；用户全局链与项目链各自独立计 `maxBytes` |
| **`dsh-tool-skill`** | 默认启用 | `vendor/dsh/packages/skill/tool-skill/README.md` | **目录常驻 + 正文按需加载**：常驻只发限长摘要（`catalogDescriptionMaxLength: 500`），调 `skill` 或 `/name` 才载正文；`disable-model-invocation` 零常驻负载 |
| **`dsh-spill-policy` + `dsh-spill-local`** | 默认启用（`maxInlineTokens: 12500`） | `vendor/dsh/.agents/notes/implemented/architecture/2026-07-08-tool-output-spill-files.md` | 超限工具文本自动保留预览并把全文溢写至 session 私有文件，返回不透明 `locator` + `retrievalHint` 供按需 `read`/`grep` |
| **`dsh-compaction-tool-result-pruner`**（及 `image-offload`） | 默认启用（`8192` / 头 `4096` + 尾 `1024`） | `vendor/dsh/packages/compaction/compaction-tool-result-pruner/README.md` | 承压时**零模型调用**剪枝旧工具结果中段（`image-offload` 同理处理超限图片），原文保留在 session log 中可回放 |
| **`dsh-tool-fs`** | 默认启用 | `vendor/dsh/packages/fs/tool-fs/README.md` | `read` 原生分页（`offset`/`limit`，默认 `readLimit: 2000`、`readMaxBytes: 51200`、`readMaxLineLength: 2000`，大文件流式读） |
| **`ctx.tools.restrict()`**（ToolSearch） | 宿主内核 API（按需调用） | `vendor/dsh/docs/cookbook/extension-cookbook.md` | 替换可见工具集并保持展示/查找/执行同步。**KV-cache 权衡**：`dsh-base` 的 `plan-mode` 明确要求“保持工具目录跨模式稳定以保护请求缓存”；因此只适合大量动态/MCP 工具或会话初始化裁剪，**不建议**为十来个固定工具在会话中途频繁切换 |
| **`dsh-ptc-runtime` / `dsh-tool-lsp`** | **非默认启用**（`tool-executor-ptc` 默认 `disabled: true`；`tool-lsp` 未挂进 `dsh-base`） | `vendor/dsh/packages/ptc-runtime/README.md`<br>`vendor/dsh/packages/lsp/tool-lsp/README.md` | PTC 可用 `run_code` 把大体积数据加工留在代码侧；`tool-lsp` 提供符号精准跳转免全文 grep；需要目标 profile/preset 显式装配启用 |

---

## 4. DSH 插件仓共有的六类载荷面与典型病灶

| 载荷面 | 跨仓典型目录形态 | 最常见病灶 |
|---|---|---|
| **1. 运行时常驻层** | `presets/`、`packs/`、`workers/`、skill 目录摘要、注入型工作区 `AGENTS.md` | 常驻预算贴顶（>90%）、规则只增不减、跨载体重复声明 |
| **2. 运行时按需层** | `presets/*/skills/*/SKILL.md`、随包手册与模板（`content/`、`scaffold/`） | 单行过密挤压诱发 premature completion、多语言/多分支内容混装 |
| **3. 开发入口与二跳文档** | 根 `AGENTS.md`、`docs/`、权威规格/决策层（`openspec/` 或 `notes/`）、仓级开发 skills、历史归档 | 顶层极瘦但二跳操作文档发胖、抄写环境可查缓存、历史归档拖慢检索；**注意区分应保留完整的生成式/查找矩阵参考页** |
| **4. 热测试巨石** | 整端装配、客户端集成、大型契约 spec | 复杂度门禁只管产品源码不管测试，每次修 bug 往同一巨石末尾追加用例 |
| **5. 控制面与探针巨石** | 门禁检查（`checks/`）、E2E/CDP 探针（`probes/`）、开发启动脚本（`tools/`） | 游离于产品复杂度预算之外，随功能叠加堆成千行级多职责脚本 |
| **6. 插件源码** | `host/`、`client/`、`core/`、`lib/`、`cli/` | 一边是多职责混装（Divergent Change），另一边是行数一刀切逼出的 Goodhart 压行与浅碎片 |

---

## 5. 四维交叉盘点协议（其他 DSH 仓 5 分钟复刻体检）

**严禁只按“单文件行数 Top N”列拆分清单**。盘点前先排除三类噪声：① 依赖/生成物（`vendor/`、`node_modules/`、`runtime/`、`lib/`、编译产物如 `client.js`）；② 二进制/锁文件；③ 将**生成式参考/完整查找矩阵**（如 `*.generated.md`、追溯矩阵表）与手写操作文档分开标注。同时先盘点目标仓是否已有只读观测探针（避免重复造轮子），再采集四维交叉信号：

1. **维 1 — 分消费者 × 分载荷面体量**：以确定性指标 **UTF-8 字节数（Bytes）与行数**为主（与 `dsh-agent-instructions` 的 `maxBytes` 及各仓字节预算门禁一致），统计各面的文件数、总行数、总字节及 `>=300L` / `>=500L` 分布；单独统计历史归档区文件数与字节数，并检查 `.rgignore` 是否屏蔽历史归档。提示词改动前后再用真实首轮 prompt token 对比验证，避免依赖失真的手算 token 系数。
2. **维 2 — 行密度与单行峰值（抓 Goodhart 压行）**：对设有行数上限的目录额外统计 `Bytes/Line`、`>160ch` 行数与 `maxLine`，同时区分**逻辑代码压行**与**内联字符串/CSS 压行**（后者会被 `ignoreStrings: true` 漏过）。
3. **维 3 — Git 近期热点 × 体积（算热点上下文税）**：拉取近 60–100 次提交的文件改动频次，按 `改动频次 × 当前字节数` 排序，识别真正高频消耗上下文的“活跃热点 × 大体积 × 多变更原因”文件；同时核查是否存在“冻结规则”或“单文件配置硬编码”把改动强行集中到了某个单文件。
4. **维 4 — 运行时常驻余量与宿主原语核查**：核对常驻配置与审计热点的字节占比（>90% 即告警）、skill catalog 占比、单个 `SKILL.md` 的平均字节/行与完成判据清晰度、参考册是否按语种/阶段分支披露，以及第 3 节宿主原生原语的真实启用与使用情况。

---

## 6. Matt × `vendor/dsh` 合流分面路由表

| 治理面 | 起手组合（Matt × DSH） | 下游接力 | 关键执行护栏 |
|---|---|---|---|
| **运行时提示词、技能与按需手册**（Consumer B） | `writing-for-agents` + DSH `agent-experience` + `dsh-doc` 41 行路由/`references/` 样板 | `retro`（基于真实 run trace） | 先做规则代谢与去重，优先复用宿主 `dsh-spill-policy`/`tool-result-pruner`；谨守 **`Evaluate total work`** 与 KV-cache 前缀稳定（不为小工具集频繁 `ctx.tools.restrict()`） |
| **开发入口、二跳文档与仓级 skills**（Consumer A） | `writing-for-agents` + DSH `dsh-doc-writing` + `dsh-prose-standard` + `dsh-trim-cot-leakage` | `retro`（刚结束一轮复杂研发会话后） | 只卡常驻入口，不砍完整查找矩阵；红灯走 **Relocate → Condense → Raise**；删过程废话但**保命题完整**；按头等分支指针下沉细节 |
| **热测试巨石 & 活跃探针/门禁巨石** | 先 DSH `dsh-find-simplifications`（删多余义务）→ 再 `improve-codebase-architecture`（**显式点名测试/探针/门禁路径**）+ `codebase-design` | 小改 `implement`；大改 `to-spec` → `to-tickets` → `implement` / `implement-spec` | 优先按“活跃热点税”排序；先解除单文件配置瓶颈并抽共享装配深模块，再按正交域拆文件；多调用方门禁保留原文件作**单一公共导出门面** |
| **插件源码**（`host` / `client` / `core` / `lib`） | `dsh-find-simplifications`（去冗余与克隆）+ `improve-codebase-architecture` + `codebase-design` | 复杂接口用 `DESIGN-IT-TWICE.md` 并行比选；走目标仓纯重构通道 | 只拆 Divergent Change；用“逻辑行宽 + 样式/文本独立格式 + 职责内聚”替代“全仓单文件 `max-lines`” |

---

## 7. 通用判据：「真该治」vs「别乱拆」与六大跨仓反模式

### 7.1 拆留判据

- **真该治（按活跃热点税排序）**：
  1. 高频热点 × 多变更原因 × 大体积的活跃测试或探针巨石（尤其被单文件配置或冻结规则强行汇流的文件）；
  2. 已触及/击穿不合理行数红线、出现严重压行或浅拆的活跃源码模块；
  3. 常驻/热点字节占满 `>90%` 且缺代谢的运行时 preset、工作区手册与混装多语言/多分支的二跳文档；
  4. 存在明显 Divergent Change 或跨文件克隆的源码与治理脚本（低频冷巨石按 YAGNI 在下次触碰时再拆）。
- **别乱拆（维持或仅局部清洁）**：
  1. 零外部耦合、小接口、低热度的纯解析/纯算法深模块；
  2. 承载单一硬不变量的文法/状态内核；
  3. 完整查找矩阵与生成式参考表（每行皆为独立事实，按查找成本而非总字数评判）；
  4. 已受控的精简入口链与必须每轮常驻的安全/流程硬护栏。

### 7.2 六大跨仓反模式

1. **Goodhart 单文件行数一刀切**：硬卡 `<= N` 行而不看行宽、样式分离与职责，逼出超长压缩行与浅文件碎片。
2. **只治源码、盲视热测试与探针巨石**：放任高频千行测试与探针成为日常开发第 1 上下文黑洞。
3. **把深模块切碎成浅透传层**：每拆一层薄包装，智能体理解一次行为就多翻几个文件。
4. **违背 `Evaluate total work` 与命题完整性的盲目砍字**：把必读边界或查找事实砍掉后，表面短了，实际引发更多搜索、重复读和返工。
5. **只改运行时提示词而不做重复度行为评测**：拿 `n=1` 试跑或静态字节差代替真实稳定性验证，或忽视 KV-cache 前缀失稳。
6. **在插件层自建截断/溢写/按触达加载轮子**：忽略宿主 `dsh-base` 已原生提供的 `dsh-spill-policy`、`dsh-compaction-tool-result-pruner` 与 `dsh-agent-instructions`。

---

## 8. 跨仓接入清单：4 个本地槽位

其他 DSH 插件仓借鉴本手册时，只需填入以下 4 个本地槽位即可落地：

1. **Slot 1 — 运行时载体、常驻预算与宿主原语基座**：目标仓的运行时配置/技能/随包手册路径、字节上限与已有观测探针，以及 `dsh-base` 原语实际启用与覆盖情况。
2. **Slot 2 — 开发文档、权威决策层与入口守卫**：根入口预算、权威层形态（如 `openspec/` 四象限或 `docs/` + `notes/`）、目录 map / 链接 / 词汇门禁与 `.rgignore` 覆盖。
3. **Slot 3 — 纯重构变更通道、测试发现配置与基线棘轮**：纯重构流程通道、测试车道/配置入口（含是否硬编码了单测试文件）、目录清单 map 及禁松动的质量基线。
4. **Slot 4 — 运行时行为评测与规则代谢门槛**：回放/快照原语、重复度评测门槛、首轮 prompt token 对照与旧规则淘汰规范。

- **升格为跨仓可复用 Skill 的蓝图**：见 [skill-graduation-blueprint.md](skill-graduation-blueprint.md)。
- **BizSim 本仓实例对照（四维实测体检 + 4 槽填表样例）**：见 [2026-12-07-bizsim-surface-audit.md](2026-12-07-bizsim-surface-audit.md) 与 [bizsim-remediation-plan.md](bizsim-remediation-plan.md)。
