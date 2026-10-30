# DSH BizSim 插件 — 立项蓝图（Draft v0.1）

> **Archived 2026-10-22.** Construction-era draft, kept for history. It contains
> both vendor strategies (a pinned submodule and a tracked copy); the submodule
> won (D1). Not current design: see `openspec/specs/` and `docs/design/`.

- status: archived / 历史草稿（不是合同，不授权实施）
- date: 2026-10-21
- 输入材料：`<old-harness>`、`<local-research>`、`<local-checkout>`、`<local-checkout>/_faq_on_digested/13_expert-plugin-repo-organization`
- 基线：DSH `dsh-v0.2.1-rc.2`（`687f282e86…`）；FAQ 13 的机制结论多为 `0.1.7` 时代，落地前一律回 `vendor/dsh` 核对

---

## 0. 一句话

输入一份商业计划（BP），用一支 DSH 原生 agent 团队 + 独立专家评审团 + 红队，把计划里的数字、假设和选择摊开，推演 base / upside / downside 三种未来，最后产出一份可审计的《决策简报（Decision Brief）》；人保留最终经营决定权。

它不是"预测器"，也不是"自动决策器"。它是一套**有证据边界的 what-if 推演协议**。

---

## 1. 旧项目：保留什么、升级什么、淘汰什么

### 1.1 值得保留的骨架

先纠正一个容易误解的点：旧项目**不是 BP-specific**。它的正式输入是「不可变 `INPUTS` 修订 + v2 `GOAL`（Objective / Intended Outcome / Success Measures / Fixed Constraints / Flexible Dimensions / Decision Preferences / Decision Owner）+ 可选知识修订 + run 级 override + 一个明确决策问题」；BP 通常只是 `INPUTS` 里的一类来源。新项目把 BP 提为一等输入，但仍保留 GOAL 里的"成功标准、固定约束、决策偏好、决策 owner"作为 H0 的框架字段——这比让 Agent 从 BP 里自由发挥要稳。

| 旧概念 | 为什么值得留 | 新落点 |
|---|---|---|
| 模拟依据（Simulation Basis） | 把 BP 里的数字、规则、偏好、假设、缺口摊成一张可核对的 B-* 台账 | `basis/BASIS.md` + `basis.json`，由 `bsim basis` 校验 |
| 决策判断条目（D-ID） | 每条会影响结论的判断都能追到证据、置信度、影响面 | `D-*` 行，评估与终稿只允许引用 accepted/revised 的 D-ID |
| 情景设计（Scenario Design） | base / upside / downside + 敏感性 + 触发条件 + 人类决策 owner | `scenarios/SCENARIOS.md` |
| 候选方案最小合同（Candidate Minimum） | 计划不能只有战略散文，必须有工作流、KPI、风险触发、决策权 | `candidates/C*/PLAN.md` |
| 终稿溯源（FINAL provenance） | 终稿是从状态、依据、判断、人类决定派生的，不改写上游 | `deliverables/FINAL.md` + `bsim publish` |
| 人机检查点（HITL） | 业务取舍、风险偏好、内部事实、最终采纳只能由人做 | `ask_user_question` + 类型化决策记录 |
| Run Bundle | 一次推演的全部变量，可恢复、可审计、可归档 | `runs/<slug>/` |
| 有界网络获取（Bounded Web Acquisition） | 不把 BP 敏感内容发上网；公开研究必须有界、可审计 | `research/` + H0 授权 + 安全查询 |
| 有界假设 / 硬停止 | 普通缺口继续推进；受保护不变量失败才停 | 状态机 + `bsim check` |

### 1.2 需要升级/替换的

| 旧做法 | 问题 | DSH 原生替代 |
|---|---|---|
| Agent 读 14k 行 charter/ops/playbook | 上下文重、规则分散、Agent 容易只读一部分 | preset persona + skills（按需加载）+ 工作区手册（注入） |
| 自建 Node 状态机 + `runtime_commit.mjs` | 机制重、与 DSH 日志割裂 | 一个薄 `bsim` CLI（状态写入 + 检查）+ DSH session log 作为执行事件源 |
| H0–H4 五个检查点 + A0–A3 节点 | 对 BP 推演过重 | H0 立项 / H1 审阅 / H2 决策，三个检查点；候选+PEV 是可选分支 |
| Project Runtime + shared revisions + overrides + digest | 为多项目治理设计，BP 单次推演用不上 | `runs/<slug>/input/BP.md` + `sha256` 冻结；不做 revision 继承 |
| 自定义 gate 体系 + 50 个脚本 | 维护成本高 | 4–6 个 `bsim check` 子命令 + keyless 测试；门禁只留可机械判定且会复发的 |
| CONTEXT + ADR + charter + openspec 四套权威 | 双家/多家庭 | 一个术语表 + openspec specs + docs/design + `docs/decisions.md`（无 notes 层），载体地图见 §5 |
| Schema-1/2 历史兼容 | 无消费方 | 不建；只支持当前 schema |
| PEV 强制 | 不是每次推演都需要 | `decision_review` 类型才启用 |

### 1.3 明确淘汰

- 14k 行级别的 charter/ops/playbook 全量复制。
- `_project-*` + `_simulation_runs/` 的多项目共享修订模型。
- 五个 H 节点 + 十个 Main Node 文件 + manifest 路由。
- 为审计而审计的七列表格、operation id、CURRENT 投影仪式。
- 任何"旧 schema 迁移/恢复"路线。

---

## 2. 产品定义

### 2.1 用户与输入

- **用户**：创始人 / 业务负责人 / 战略或投资岗 / 需要评估 BP 的决策者。
- **输入**：一份商业计划书（Markdown 优先；PDF/Word 后续通过提取工具接入），可附带财务模型、市场数据、访谈记录。
- **输出**：一份《决策简报》，不是一篇泛泛的咨询报告。

### 2.2 三种运行类型

| 类型 | 目的 | 编制 | 是否出候选方案 | 典型成本 |
|---|---|---|---|---|
| `quick_review` | BP 体检：找出最致命的假设、数字矛盾和证据缺口 | Lead + 2 分析 + Critic | 否 | 低 |
| `stress_test` | 压力测试：base/upside/downside、单位经济、现金流、盈亏平衡 | Lead + Market + Finance + Ops + Critic + 3 人评审团 | 否 | 中 |
| `decision_review` | 决策评审：在压力测试之上，生成 2–3 个可选路径，PEV 验证，供人拍板 | 全编制 + 5 人评审团 + PEV | 是 | 高 |

默认 `stress_test`；`quick_review` 用于初筛；`decision_review` 只在人明确要求"给方案/要不要投/选哪条路"时启用。

### 2.3 《决策简报》的固定章节

1. 一分钟摘要（结论 ≤3 条、下一步、需要人拍板的事）
2. 决策问题与边界（问题、时间窗、成功标准、非目标）
3. BP 依据与关键假设（B-* 摘要、最脆弱的 3 个假设）
4. 情景推演（base / upside / downside 表：驱动、关键假设、结果、敏感性、触发条件）
5. 关键判断（D-*：结论、证据、置信度、影响）
6. 专家评审团（共识、分歧、条件、未答问题）
7. 红队复盘（失败模式、早期信号、kill criteria）
8. 风险、触发条件与应对
9. 90 天行动建议（谁、做什么、何时检查、完成定义）
10. 证据地图（BP 章节、外部来源、计算口径、未闭合缺口）
11. 人类决策记录（拍板行、采纳/修订/拒绝）

### 2.4 非目标

- 不做精确预测，不承诺结果。
- 不做审计/法律/税务意见。
- 不替人做投资、定价、裁员、融资等经营决定。
- 不做通用聊天顾问；不接与 BP 无关的开放问题。
- 不做蒙特卡洛/系统动力学（首版）；数值只做确定性计算 + 区间/敏感性。

### 2.5 推演方法（核心 IP）

一句话：**把 BP 从"叙事"拆成"可被证伪的驱动树 + 三种情景 + 一张判断台账"**。

1. **BP 解析**
   - 抽出四类东西：`claim`（主张）、`number`（数字）、`assumption`（假设）、`gap`（缺口）。
   - 每个数字必须带：原文位置、单位、时间口径、口径来源（BP 自述 / 外部 / 计算）。
   - 不做"补全"：BP 没写的数字标 `missing`，不默认。

2. **推演依据（Basis）**
   - 每条一个 `B-*`：角色（bp_claim / bp_number / assumption / constraint / market_fact / operating_rule / decision_preference / evidence_gap / derived_metric）。
   - 字段：`value_kind`（point/range/scenario_set/statement/safe_ref/none）、`materiality`（decision_critical/scenario_material/supporting）、`use_mode`（base/scenario/sensitivity/blocked）、`status`（usable/conditional/missing/conflicting/stale/excluded）、`route_or_revisit`。
   - 只有 `usable` 才能进 base；`conditional` 必须带情景/敏感性/重访路线；`missing/conflicting` 不得支撑结论。

3. **驱动树（Driver Tree）**
   - 最小四组：收入（客户数 × 客单价 × 复购/留存）、成本（固定/可变/CAC）、现金（runway、回款周期）、交付（产能、履约、人力）。
   - 每个驱动节点：`id`、公式/关系、输入 B-*、输出、单位、时间口径、敏感性。
   - 数字计算由 `src/lib/calc` 纯函数执行；LLM 只负责选择关系、解释结果、指出假设，不做算术。
   - **口径分层**：`Basis` 只记录"声明用途"（这个数字能不能用、怎么用、有什么限制），不承载计算；计算结果是单独的 `derived_metric` 行，带 `formula_ref` + `input_basis_refs` + `computed_at`。这样不会把旧 Basis 的"禁止可执行公式"纪律和新计算器混在一起。
   - 首版只做确定性算术与区间/敏感性；不引入概率分布、蒙特卡洛、NPV/IRR 引擎。若未来要上，必须单独开 capability + 分布台账 + 独立验证，不能偷偷塞进 Basis。

4. **情景矩阵（Scenario Matrix）**
   - 至少 `base`；有实质不确定性时加 `upside` / `downside`（或 `constraint`）。
   - 每行：情景、目的、关键驱动取值、与 base 的差异、输出（收入/利润/现金/份额/产能）、敏感性、触发条件、人类决策 owner。
   - 情景不是"乐观/悲观"标签，必须有**可观察的触发条件**和**决策规则**。

5. **判断台账（D-ID）**
   - 每条会改变结论的判断：`claim`、`basis_refs`、`evidence_refs`、`confidence`、`impact`、`review_status`（draft/accepted/revised/rejected）、`plan_effect`。
   - 只有 accepted/revised 的 D-ID 能支撑"settled conclusion"；draft 只能出现在 ASSESSMENT 的待审区。

6. **证伪与红队**
   - 每个关键假设至少一条 `kill_criterion`（什么观察会推翻它）。
   - 红队输出失败模式：`mode`、`trigger`、`early_signal`、`impact`、`mitigation`、`kill_criterion`。
   - 评审团对"该不该/能不能/条件"给独立 verdict。

7. **收敛**
   - ASSESSMENT = 当前工作结论 + 依据 + 情景 + 风险 + 未答问题 + 人类决策建议。
   - 候选方案（可选）= 可执行路径；PEV 只验证"计划与依据/情景是否一致"，不验证"业务一定成功"。
   - 决策简报 = 从上述事实派生的终端产物；每条结论带来源；每个未闭合缺口显式披露。

**好坏判据**：一份好的推演，读者能回答三个问题——① 这个结论依赖哪几个数字/假设？② 如果哪个假设错了，结论会怎么变？③ 什么信号出现时应该停/改/加注？答不出，就是散文，不是推演。

---

## 3. 术语（草案）

| 术语 | English | 定义 | 载体 | 避免 |
|---|---|---|---|---|
| 商业推演 | Business Simulation | 围绕明确业务选择进行的 what-if 推理层 | 产品能力名 | 预测、模拟引擎、自动决策 |
| 推演包 | Simulation Run Bundle | 一次推演的全部变量与产物 | `runs/<slug>/` | 项目目录、结果文件夹 |
| 推演依据 | Simulation Basis | BP 与外部证据的声明用途台账（B-*） | `basis/BASIS.md` | 证据源、事实源、授权记录 |
| 推演情景 | Scenario | 一组驱动、假设、结果、触发条件的组合（S-*） | `scenarios/SCENARIOS.md` | 预测、剧本 |
| 决策判断条目 | Decision ID (D-ID) | 会实质影响结论的可追溯判断（D-*） | `assessment/DECISIONS.md` | 原始证据、人类决策 |
| 证据缺口 | Evidence Gap | 当前无法支撑判断的缺失材料 | B-* 的 `status: missing` | 猜测、默认值 |
| 有界假设 | Bounded Assumption | 人明确允许的条件性分析姿态 | B-* / 决策记录 | 事实确认、权限豁免 |
| 专家评审团 | Expert Panel | 3–5 名独立视角评审，各自出结构化 verdict，主席只综合不平均 | `panel/` | 圆桌、投票、打分 |
| 红队 | Red Team | 专门寻找失败模式与 kill criteria 的对抗角色 | `panel/RED_TEAM.md` | 第二个 critic、普通审查 |
| 候选方案 | Candidate | 可比较、可验证的路径提案（C-*） | `candidates/C*/PLAN.md` | 最终计划、FINAL |
| PEV | Planner / Executor / Validator | 对已选候选的有界验证循环 | `candidates/C*/pev/` | 业务执行、最终审批 |
| 决策简报 | Decision Brief (FINAL) | 终端唯一主产物 | `deliverables/FINAL.md` | 报告、评估、方案 |
| 推演轮次 | Simulation Round | 同一推演包内的一次 material iteration | `state.json` | 会话轮次 |
| 人类决策 | Human Decision | 人做出的业务选择/采纳 | `decisions/DECISIONS.md` | Agent 结论、checker PASS |
| 硬停止 | Hard Stop | 受保护不变量失败，必须先停 | `bsim` 状态 | 普通不确定性 |

命名纪律：包名、preset id、tool wire name、事件名、slot 名是**身份**，第 0 天定死；展示名、面板标题是**皮肤**，随时改。

---

## 4. 目标架构

### 4.0 DSH-first 原则（先定宿主，再定产品）

**DSH 是骨架/宿主，不是参考物。** 产品的每个可运行面都必须落到 DSH 已有载体上；DSH 没有的才自建，并写明"载体不可用"的证据。

| 产品面 | DSH 载体 | 不做什么 |
|---|---|---|
| 入口 | bundle + preset（`dsh.bundle.patch` + `@deepseek-ai/dsh-agent-preset`） | 新可执行程序、新 app 入口 |
| 角色 | preset（persona + skills + 工具行） | 自建 agent 运行时/调度器 |
| 方法/流程 | skill（`SKILL.md`，硬隔离）+ workspace 手册注入 | 14k 行 charter 常驻上下文 |
| 协作 | agent-team（Lead + teammate + task board）/ subagent（one-shot） | 自建消息总线/任务板 |
| 人机决策 | `ask_user_question` + typed decision row | 自建 HITL 服务 |
| 交付 | `present` + `deliverables/FINAL.md` | 自建交付面板（首版） |
| 观察/UI | `dsh.client.inject` / `tool.call.toolview` / `remote.session.follow` | 自建前端/协议 |
| 状态 | run bundle 文件 + `bsim` 薄写入器；DSH session log 是执行事件源 | 自建数据库/调度器 |
| 开发 | `vendor/dsh` pinned + 双 home + `pnpm dsh` | 裸全局 `dsh` 当机制依据 |
| 验证 | preset-smoke / release-smoke / session replay / L0–L4 | 只靠源码直跑 |

**DeerFlow 的位置**：只借两样东西——① host/pack 边界纪律（pinned host、public API、import 白名单）；② 过程骨架（两本账、OpenSpec、机器检查、Change Focus / Alternatives / Delivery Record）。它是**流程参考**，不是**技术骨架**。BizSim 只借领域纪律（Basis / D-ID / Scenario / Candidate / PEV / FINAL）和证据分级。**技术骨架、组合层、运行时、UI、测试入口全部以 DSH 为准。**

### 4.1 分层

```text
DSH host（session / tools / agent-team / ask-user / present / client slots）
        ▲
        │  bundle 行 + preset 行 + client inject
┌───────┴─────────────────────────────────────────────┐
│ packages/bizsim-pack/                               │
│  cordis.patch.yml        host 共享行                 │
│  presets/<role>/         persona + skills + 工具面   │
│  workspace/              运行手册 + 模板 + 方法库     │
│  src/lib/                纯函数（折算/校验/计算）      │
│  src/client/             驾驶舱面板（后期）            │
└───────┬─────────────────────────────────────────────┘
        │  会话 cwd
┌───────┴─────────────────────────────────────────────┐
│ runs/<slug>/             一次推演的全部变量            │
│  state.json             唯一可变状态                  │
│  CURRENT.md             派生导航视图                  │
│  input/ basis/ scenarios/ work/ panel/ assessment/   │
│  candidates/ deliverables/ decisions/ logs/          │
└───────┬─────────────────────────────────────────────┘
        │  bash
┌───────┴─────────────────────────────────────────────┐
│ bsim CLI                  init / check / advance /   │
│                           decide / publish / status  │
└─────────────────────────────────────────────────────┘
```

### 4.2 Repo 形态

**方案 A：独立 repo + pinned `vendor/dsh` submodule**（`dsh-v0.2.1-rc.2`）。`.gitmodules` 记录 URL；`vendor/dsh` 是 gitlink（mode 160000）；pin 记在 `vendor/MANIFEST.json` + `vendor/README.md`。首次 clone 后 `git submodule update --init --recursive`。DeerFlow 的 `deep_research_harness/` 分层只作流程参考，不作为目录模板。

```text
ai_dsh_bsimulation/
├── AGENTS.md                     # 入口链（<500 词）
├── CLAUDE.md -> AGENTS.md
├── README.md
├── CONTEXT-MAP.md                # 三上下文：DSH Host / Plugin Product / OpenSpec Governance
├── package.json                  # private root; pnpm dsh / verify / test
├── pnpm-workspace.yaml
├── pnpm-lock.yaml
├── tsconfig.json
├── .gitignore / .editorconfig / .gitattributes / .npmrc
├── vendor/
│   ├── README.md                 # 来源、pin、排除项、更新流程
│   ├── MANIFEST.json             # tag dsh-v0.2.1-rc.2 / commit 687f282e… / copied_at
│   └── dsh/                      # pinned submodule (gitlink)
│       ├── packages/ apps/ vendor/ docs/ ...
│       └── package.json / pnpm-lock.yaml
├── packages/bizsim-pack/         # 唯一发布包
│   ├── package.json              # dsh.bundle.patch / dsh.client.inject / compatibility
│   ├── cordis.patch.yml
│   ├── presets/
│   │   ├── lead/agent.cordis.yml + skills/
│   │   ├── market/agent.cordis.yml + skills/
│   │   ├── finance/agent.cordis.yml + skills/
│   │   ├── ops/agent.cordis.yml + skills/
│   │   ├── critic/agent.cordis.yml + skills/
│   │   └── panelist/agent.cordis.yml + skills/
│   ├── workspace/                # 运行手册 + NODES + 模板 + 方法库（种子）
│   ├── src/
│   │   ├── index.ts              # host 半（薄）
│   │   ├── lib/                  # 纯函数：state/basis/scenario/calc/panel/brief
│   │   └── client/               # 驾驶舱（后期）
│   ├── scripts/bsim/             # 产品 CLI：init/check/advance/decide/publish/status
│   └── lib/                      # 构建产物（gitignored）
├── dev/                          # tracked 开发环境
│   ├── env.sh                    # DSH_HOME + 裸 dsh 拦截 + sandbox probe
│   ├── vendor-build.sh           # tsc host/client + typert + client bundle
│   ├── run-web.mjs               # 起/复用 web profile
│   ├── overlays/
│   └── hooks/
├── runtime/                      # gitignored 开发残留
│   ├── harness-home/
│   └── smoke-workspace/
├── runs/                         # gitignored 产品运行数据
├── checks/                       # 开发门禁/冒烟/审计
│   ├── verify/verify.mjs
│   ├── gates/                    # structure/links/backlog/pack/host-boundary/openspec
│   ├── smoke/                    # preset-smoke / release-smoke / client-load-smoke
│   ├── audit/
│   └── lib/
├── probes/                       # 调试探针（CDP/session）
├── tools/                        # 维护工具：sync-vendor / export-dist / backlog
├── tests/                        # keyless 规格
├── snapshots/                    # 回放与视觉夹具
├── docs/                         # 当前合同 + 设计 + 指南
├── _backlog/                     # issues / bugs / research / methods / triggers
│   ├── README.md
│   ├── issues/
│   ├── bugs/
│   ├── research/                 # 长分析/蓝图/证据；非权威
│   ├── methods/                  # 常设方法；含 issues-to-openspec.md
│   ├── triggers.md
│   └── _archive/
├── openspec/                     # specs / changes / policies / templates
├── _dist/                        # 发布物
└── figures/
```

**没有 `notes/` 层。** 决策理由分两处：变更内的取舍进 `openspec/changes/<id>/design.md`；跨变更的决策一行进 `docs/decisions.md`（D-* 索引），需要长解释时链接到对应的 change design 或 `_backlog/research/`。不再维护 proposed/implemented/rejected 生命周期目录——那套在单人插件仓里是额外维护面。

**没有 `_backlog/plans/`。** 设计/分析长文住 `_backlog/research/`；问题与结论住 `_backlog/issues/`；两者由 `methods/issues-to-openspec.md` 收敛成 change。当前这份蓝图也从 `plans/` 移到 `research/`。

**vendor 复制策略**：从 `<local-research>/vendor/dsh`（`dsh-v0.2.1-rc.2` @ `687f282e86…`）取 **tracked source**，不要 `.git`、`node_modules`、生成的 `lib/`/`dist/`、`.dsh-build`、`.tsbuildinfo`。完整工作树 2.3G（2.0G 是 node_modules），tracked source 约 127–147MB；新仓 `pnpm install` + `dev/vendor-build.sh` 生成自己的运行环境。`vendor/MANIFEST.json` 记 tag/commit/复制时间/排除项；`tools/sync-vendor.mjs` 负责以后升级（复制新 tag → 更新 manifest → build → L0/L1）。

单包起步；只有出现第二个消费方时才拆包。不做 `flows/tools/pack` 三包预拆。

### 4.3 运行包布局

```text
runs/<slug>/
  RUN.md                 # 一页纸：问题、状态、下一步
  state.json             # 唯一可变状态（只由 bsim 写）
  CURRENT.md             # 派生导航（bsim 生成）
  input/
    BP.md                # BP 副本或引用 + sha256
    notes.md             # 用户补充上下文
  basis/
    BASIS.md             # B-* 台账（人读）
    basis.json           # 机器读
  scenarios/
    SCENARIOS.md         # S-* 情景表
    model.json           # 驱动树 + 假设 + 公式
  work/
    market.md finance.md ops.md risk.md
    red-team.md
  panel/
    RUBRIC.md            # 评审前固定的维度/否决条件
    brief.md             # 冻结的评审包
    verdicts/<lens>.json # 每名评审独立 verdict
    PANEL.md             # 主席综合（共识/分歧/条件）
  pev/
    a/iter-<n>/          # PEV-A：assessment 验证
      {PLAN,EXECUTE,VALIDATE,DISPOSITION}.md
  assessment/
    ASSESSMENT.md
    DECISIONS.md         # D-* 台账
  candidates/
    C1/PLAN.md C2/PLAN.md
    C1/pev/c/iter-<n>/   # PEV-C：candidate 验证
      {PLAN,EXECUTE,VALIDATE,DISPOSITION}.md
  deliverables/
    FINAL.md
  decisions/
    DECISIONS.md         # 人类决策（append-only）
  logs/
    checks.md            # bsim check 结果（append-only）
  journal.md             # 运行纪要（append-only）
```

### 4.4 状态机（最小版）

```text
intake -> framed -> basis -> simulated -> reviewed -> closed
                        \-> candidates -> validated -> reviewed/closed
```

- `intake`：BP 落入、digest、初始化；H0 之前。
- `framed`：H0 确认问题、类型、边界、成功标准；冻结 BP digest。
- `basis`：B-* 台账、证据缺口、可选有界研究。
- `simulated`：分析、红队、评审团完成；ASSESSMENT 就绪。
- `reviewed`：H1 人审；选择 finalize / candidates / rerun / stop。
- `candidates`：可选；候选方案生成。
- `validated`：可选；PEV 完成，H2 决策。
- `closed`：FINAL 发布，present，归档。

状态字段：`phase`, `status`, `run_type`, `bp_sha256`, `basis_digest`, `active_decision`, `active_candidate`, `iteration`, `updated_at`, `revision`。所有写入经 `bsim`；Agent 不手改 `state.json`。

**旧节点 → 新阶段映射**（保留语义，不保留仪式）：

| 旧节点 | 新阶段 / 动作 |
|---|---|
| `H0_FRAME_RUN` | `framed`（H0 卡片：问题、类型、边界、BP 摘要） |
| `A0_PREFLIGHT` | `bsim check basis` + H0 缺口确认；不单独设节点 |
| `H1_AUTHORIZE_RUN` | 合并进 H0（一次授权，不拆两次） |
| `A1_MATERIAL_SIMULATION` | `simulated`（分析 + 红队 + panel） |
| `H2_REVIEW_RESULT` | `reviewed`（H1 卡片） |
| `A2_BUILD_CANDIDATE` + `H3_SELECT_CANDIDATE` | `candidates` + H2 卡片（选择/修订） |
| `A3_PEV_VALIDATE` + `H4_ADOPT_REVISE_REJECT` | `validated` + H2 卡片（采纳/拒绝） |
| `T0_CLOSED` | `closed`（FINAL 发布 + present） |

旧模型 `current_node` 与 `current_stage` 正交；新模型只保留 `phase` + `status` + `active_*`，避免两套位置维度对账。

### 4.5 角色与协作

| 角色 | preset id | 职责 | 主要产物 | 默认通道 |
|---|---|---|---|---|
| 推演主编 | `bizsim-lead` | 唯一入口/出口；H0/H1/H2；组队；综合；present | RUN.md, ASSESSMENT.md, FINAL.md | 根会话 |
| 市场分析师 | `bizsim-market` | 市场、竞争、客户、GTM | `work/market.md` | teammate 或 subagent |
| 财务分析师 | `bizsim-finance` | 单位经济、现金流、runway、盈亏平衡 | `work/finance.md` | teammate 或 subagent |
| 运营分析师 | `bizsim-ops` | 交付、产能、组织、里程碑 | `work/ops.md` | teammate 或 subagent |
| 红队/质量 | `bizsim-critic` | 证据质量、逻辑一致性、失败模式、kill criteria | `work/red-team.md` | subagent（独立） |
| 评审 | `bizsim-panelist` | 独立视角 verdict（CFO/CMO/COO/客户/行业） | `panel/verdicts/*.json` | subagent（独立） |
| 验证者 | `bizsim-validator` | 可选 PEV 的独立验证 | `pev/VALIDATE.md` | subagent（独立） |

**协作通道（重要机制约束，已对 `<local-research>` 源码/实证核对）**：

- `spawn_teammate` 的子会话**继承 Lead 的组合**（`composeFrom lead`），不会加载成员自己的 preset；队友的技能目录里只有 Lead 的技能。因此 teammate 的角色身份靠 **spawn brief + 角色方法文件（要求它显式 read）+ 任务板** 表达；不要假设"spawn 一个 CFO 就挂上 CFO preset"。
- 需要**真正独立 preset** 的一次性角色（评审、PEV、专项计算）用 `subagent` 且 `agent_preset: bizsim-panelist` / `bizsim-validator`；Lead preset 里声明 `tool-subagent` 的 `allowedAgentPresets`。
- Agent Teams 适合持续协作 + 任务板 + 多轮往返；Panel 适合一次性、隔离、结构化 verdict。两者不要混。
- 默认编制：`stress_test` 用 Team；`quick_review` 用 Lead + 2 个 subagent；`decision_review` 用 Team + 5 个 panelist subagent + PEV subagent。
- 如果某个分析师需要**不同的工具面**（例如财务要挂计算器工具），不要用 teammate（会继承 Lead 工具），改用 named `tool-subagent`（`agentPreset: bizsim-finance`）或 root 会话。

> **角色数量待定**：上表是 Domain-split 选项（7 个）。Lean 选项把 market/finance/ops 合成一个 `bizsim-analyst` + 三个 lens skill，只保留 `lead / analyst / critic / panelist / validator` 五个；Finance 仅在需要独立计算器工具面时拆出。推荐 Lean，按证据再拆。Agent Team 是完整 run 的主通道；panel 和 validator 仍用一次性 subagent 保持独立。

### 4.5.1 PEV v2（Agent Team 上的验证泳道）

旧 PEV 的问题不是“流程不够长”，而是**验证对象和独立性都不完整**：

1. 只验证 candidate，不验证 assessment——BP 推演最该被独立验证的是 Basis、情景和 D-ID，不是最后那份计划。
2. `delegated_subagents` 与 `main_agent_roles` 两个模式，后者让 Main Agent 自证，独立性名存实亡。
3. 角色卡是 pilot，Work Unit 很重，但没接团队/任务板；Planner/Executor/Validator 之间没有真正的依赖关系和可见状态。
4. 没有迭代历史；Validator 的 finding 只回到 Planner，外部看不到为什么改、改没改。

**PEV v2 原则**：

- **两条泳道**：
  - `PEV-A`（assessment validation）：H1 前，独立验证 B-* 完整性、情景逻辑、D-ID 溯源、数字一致性。所有 `stress_test` / `decision_review` 都跑。
  - `PEV-C`（candidate validation）：H2 前，验证候选方案与 basis/scenario 的一致性、执行就绪；只 `decision_review` 跑。
- **任务板是执行镜像，不是事实源**：PEV-A/PEV-C 各建一条 Team lane；task 有 owner、`blocked_by`、`writeScopes`、acceptance；完成以 owner 文件在场为准，任务板只做可见性。
- **角色与独立性**：
  - Planner：定义验证计划 + hooks；可以是 teammate（协作）或 subagent（无团队时）。
  - Executor：只按 PLAN 执行，写 `EXECUTE.md`，不判 pass/fail；可以是 teammate 或 subagent。
  - Validator：**始终是独立 subagent**（`agent_preset: bizsim-validator`），只读 PLAN + candidate/assessment + basis/scenario + 指定 sources；不读 `EXECUTE.md` 的推理，不写产出，不 `ask_user`，不 `present`；写 `VALIDATE.md`。
  - Lead：建 lane、派工、收 RESULT、写 `DISPOSITION.md`、跑 `bsim check pev`、准备 H1/H2。
- **修复回路**：`VALIDATE -> Lead 新建 Planner task -> 新 PLAN -> 新 EXECUTE -> 新 VALIDATE`；不把 finding 直接丢给 Executor；最多 2 轮，超界原样升级 H1/H2，不静默放行。
- **证据**：`pev/<lane>/iter-<n>/{PLAN,EXECUTE,VALIDATE,DISPOSITION}.md`；Validator finding 带 `finding_id / severity / basis_refs / required_action`；Lead 的 DISPOSITION 逐条写 `accept / reject / defer` + 理由。
- **门禁**：`bsim check pev` 检查 lane 在场、PLAN/EXECUTE/VALIDATE 三代齐全、Validator 输入不含 EXECUTE、finding 有 disposition、verdict 与 gate 一致。
- **不做**：不让 Lead 自证；不保留 `main_agent_roles` 模式；不让 Validator 改产出；不让 Validator 问人；不让 Executor 看 VALIDATE。

**Team 任务板轮廓**：

```text
analysis lane   market / finance / ops / red-team
pev-a lane      planner -> executor -> validator   (stress_test + decision_review)
pev-c lane      planner -> executor -> validator   (decision_review only)
delivery lane   synthesis / final / present        (Lead-owned)
```

Panel 不进 Team lane：它是一次性 subagent 批次，由 Lead 直接发起、收集 `panel/verdicts/*.json`、写 `PANEL.md`。Panel 与 PEV 的分工：Panel 回答“该不该/能不能/条件是什么”；PEV 回答“依据/情景/计划是否自洽、可验证”。两者都是证据，最终采纳仍是 H2 的人。

### 4.6 专家评审团协议（自己长，不是 DSH 原语）

已核对：`<local-research>` **没有** panel/roundtable/投票/打分原语；只有 Agent Teams + 单个 Critic + 一个 HITL2 人类决定。所以 panel 必须按"owner 文件 + presence gate"设计，而不是聊天室。

1. **先立 rubric**：Lead 在评审前写 `panel/RUBRIC.md`——评审维度、权重、通过/否决条件、每名评审的 lens。rubric 必须先于取证固定，防止"LLM 凭感觉投票"。
2. Lead 生成 `panel/brief.md`：冻结的 basis 摘要、scenario 表、评审问题、每名评审的 lens、输出 schema。
3. Lead 为每个 lens spawn 一个 **one-shot subagent**（`agent_preset: bizsim-panelist`），各自写 `panel/verdicts/<lens>.json`；彼此不可见；不允许互相读 verdict。
4. 每份 verdict 固定字段：`verdict`（strong_support/support/conditional/oppose/strong_oppose）、`confidence`（1–5）、`top_strengths[3]`、`top_risks[3]`、`must_answer[3]`、`kill_criteria[2]`、`basis_refs[]`、`dissent_note`。
5. Lead 跑 `bsim check panel` + `bsim panel-tally`：schema、独立在场、引用可解析、至少 3 份；缺一份则记录失败并决定重试/降级披露。
6. Lead 写 `panel/PANEL.md`：共识、分歧、条件、未答问题；每一条综合必须引用具体 verdict 文件；**不允许把 verdict 平均成一个分数**；不同意的地方保留原话。
7. H1 卡片展示 panel 摘要；若出现 `strong_oppose` 或高分歧，必须显式给"补证据 / 调假设重跑 / 带条件推进"三个选项。

Panel 与 Red Team 的分工：Red Team 生成失败模式与 kill criteria；Panel 评估"该不该/能不能/条件是什么"。Red Team 先跑，Panel 可以看到 red-team 报告，但必须独立给 verdict；如果 panel 全体一致得可疑，Chair 必须要求至少一条反证或标记"未发现反证"。

硬规则：评审是**证据**，不是投票；最终采纳仍是人的 H2 决定。Panelist 不能 `ask_user_question`（子代理限制），未答问题回到 Lead，由 Lead 在 H1/H2 汇总。

### 4.7 人机检查点

| 检查点 | 时机 | 问什么 | 记录 |
|---|---|---|---|
| H0 立项 | `intake` 后 | 运行类型、决策问题、时间窗、风险偏好、输出格式；确认 BP 摘要与 top gaps | `frame_run` 决策 |
| H1 审阅 | `simulated` 后 | 看 ASSESSMENT + 情景 + panel；选择 finalize / candidates / rerun / stop | `review_route` 决策 |
| H2 决策 | `validated` 后 | 采纳 / 修订 / 选替代 / 拒绝 | `candidate_disposition` 决策 |

纪律：一次 `ask_user_question` 调用携带该检查点的全部问题；推荐项置首并带 `(Recommended)`；H1/H2 前 `update_goal pause`，拿到答案后 resume；HITL 之外不打断，普通缺口写成假设/backlog。

### 4.8 门禁与 bsim CLI

```text
bsim init <slug> --bp <path> --type <quick_review|stress_test|decision_review>
bsim check <slug> --gate <structure|basis|scenarios|assessment|panel|final|transition>
bsim advance <slug> --to <phase> --decision <id>
bsim decide <slug> --type <frame_run|review_route|candidate_disposition> --option <...>
bsim publish <slug>
bsim status <slug>
```

- `bsim` 是**唯一状态写入者**；checker 只读。
- 每个 gate 有正例/反例测试；先红后绿。
- 首版只做 `structure` / `basis` / `assessment` / `final` 四个 gate；`scenarios` / `panel` 随功能加。
- 数值计算：`src/lib/calc` 纯函数（收入、CAC、LTV、回本、runway、break-even），有单测；LLM 不手算。
- **可移植性**：`bsim` 只用 Node 18+ 标准库；不依赖 macOS/APFS/PID/`/bin/ps`；写状态用临时文件 + 原子 rename；需要并发保护时用简单 lock 文件（可过期），不复制旧 `runtime_commit` 的平台锁。旧 writer 是 2,320 行 / 134 KB 的 macOS-only 单体，这是它最大的移植障碍，新实现要避免。
- **薄**：先写 300–500 行 + 纯函数；每个 gate 一个模块；不预造 `recover`/多阶段事务，等真出现中断再补。

### 4.9 UI（后期）

- 起步：generic tool card + `present` 交付卡；不做专属 UI。
- 第二步：`tool.call.toolview` 注册 `bsim` 工具卡（basis/scenario/panel 摘要）。
- 第三步：`dsh.client.inject` 右栏"推演驾驶舱"面板：状态轨道、B-* 台账、情景矩阵、panel 共识/分歧、HITL 挂起、终稿。
- 面板只读 + "让 Lead 调整"（`session/prompt`），不直写文件。
- 验证：`client-load-smoke` 真浏览器 + 与磁盘真值对账。

### 4.10 OpenSpec 能力清单（首版）

| capability | 拥有什么 | 不拥有什么 |
|---|---|---|
| `host-boundary` | DSH pin、公开包白名单、peerDependencies/compatibility、换 pin 重校触发 | 业务行为、run 协议 |
| `run-protocol` | phase/status、`bsim` 命令、状态转移、resume、HITL 记录 | Basis/scenario 内容 |
| `simulation-basis` | B-* schema、role/status/use_mode、证据缺口、freeze | 计算、情景选择 |
| `scenario-model` | 驱动树、情景矩阵、`derived_metric`、计算契约 | 业务判断、人类决策 |
| `expert-panel` | rubric、verdict schema、独立性、tally、dissent | 最终采纳 |
| `decision-brief` | FINAL 章节、溯源、outcome map、present | state/decision 权威 |

后续再加：`agent-roles`（preset/技能/工具面）、`cockpit`（UI）、`distribution`（打包/安装）。首版这六个够了；每个 capability 的 requirement 要短，细节放 scenario。

---

## 5. 开发环与过程载体（DSH 原生；_backlog/OpenSpec 只是两个载体）

### 5.0 开发环总图

**不是 `_backlog -> openspec` 的线性流水线。** 它是一个 DSH 原生的闭环；`_backlog` 和 `openspec` 只是环里的两个账本。

```text
体验 / 问题 / 真实 run 的摩擦
  -> 核对现场（代码、文档、session log、vendor/dsh 源码）
  -> _backlog（问题、分析、证据；非权威）
  -> 设计（plan mode / _backlog/issues + _backlog/research；DSH 设计四问）
  -> 判断：这次改动改不改契约？
       ├─ 否：直接改 + 最小证据 + docs/notes
       └─ 是：openspec change（proposal / delta spec / design / tasks）
  -> 实现（窄切片：preset / skill / bundle 行 / workspace / client / bsim）
  -> 证据（verify / test / preset-smoke / release-smoke / replay / probe）
  -> 沉淀（docs 当前合同 + notes 决定 + gate/test）
  -> 归档 / 关闭（openspec archive + _backlog close + triggers 扫描）
  -> 下一轮（证据驱动，不是重设计）
```

**内圈六步（DSH 原生开发习惯）**：核对现场 → 判定窄 diff → 原子修改 owner 面 → 跑最小证据 → 沉淀 gate/Note → 只报告实际跑过的检查。

**外圈（人）**：切窄片 → 说清意图 → 委派执行 → 只审"会为这次回归而失败"的最小证据 → 错了整 PR 回滚。

**交付单位**：一个完整垂直切片——实现 + 测试/场景 + docs（当前合同）+ Note（决定）+（必要时）snapshot/gate，同一个 diff；`proposed` Note 在同一 diff 改写成 `implemented`。

**DSH 原生载体在每个环节的位置**：

| 环节 | DSH 载体 | 不是 |
|---|---|---|
| 组合 | `cordis.patch.yml` + preset 行（`@deepseek-ai/dsh-agent-preset`） | 自建插件树 |
| 角色行为 | persona + skills + 工具行（preset 自包含） | 一份大 system prompt |
| 协作 | agent-team（Lead/teammate/task board）/ subagent | 自建消息总线 |
| 人机决策 | `ask_user_question` + typed decision | 自建 HITL 服务 |
| 交付 | `present` + `deliverables/FINAL.md` | 自建交付 UI |
| 观察/调试 | `--dump-config`、roster 报错、session log、`cordis_inspect_*`、client slots | 猜 |
| 回归 | `pnpm test`、`preset-smoke`、`release-smoke`、replay | 只看源码直跑 |
| 环境 | `vendor/dsh` pinned + 双 home + `pnpm dsh` | 裸全局 `dsh` |
| 产品数据 | `runs/<slug>/` + `bsim` | 仓库文档 |

**两本账的分工**（只是环的一部分，不是全部）：

- `_backlog` = 意图/分析上游：问题、设计稿、调研、缺陷、复盘；非授权、非队列。
- `openspec` = 权威/合同上游：`specs/` 当前行为，`changes/` 待落地 delta；实施只走 change。
- `notes` = 已落地决定与理由（proposed 只给跨 change 的持久决定）。
- `docs` = 当前合同/设计/指南，只写 now。
- `tests/smoke/probes/snapshots` = 证据面，不是文档。
- `runs/` = 产品运行时数据，不是仓库文档。

### 5.1 载体地图（一个事实一个家）

| 意图 | 载体 | 生命周期 | 不放在 |
|---|---|---|---|
| 未澄清的问题 | `_backlog/issues/` | 开 → 结论 → 归档 | docs / openspec |
| 设计/分析长文 | `_backlog/research/` | living；从 issue/change 链接；不单独归档 | openspec / docs |
| 缺陷 | `_backlog/bugs/` | triage → 调查 → 修就绪 → 已落修 → 已修 | notes |
| 调研证据 | `_backlog/research/` | 追加式 | docs |
| 方法笔记 | `_backlog/methods/` | 常设 | 角色 skill |
| 重议条件 | `_backlog/triggers.md` | active → fired/retired | 决策 Note |
| 能力合同 | `openspec/specs/<cap>/spec.md` | 当前；变更走 delta | docs |
| 变更提案/设计/任务 | `openspec/changes/<id>/` | draft → approved → applied → archived | _backlog |
| 变更内决策 | `openspec/changes/<id>/design.md` | change-scoped | docs |
| 决策索引 | `docs/decisions.md` | D-* 一行一链接 | change design 正文 |
| 当前架构/指南 | `docs/design/`、`docs/guides/` | 只写 now | notes |
| 运行实例 | `runs/<slug>/` | 运行数据，gitignored | docs |
| 发布物 | `_dist/` | 生成物 | 源码 |

**两本账，一个实施通道**（旧仓实证，值得照搬）：

- `_backlog` 是**意图与分析**的上游：问题、设计稿、调研、缺陷、复盘先在这里长；它不是授权，也不是队列。
- `openspec` 是**权威与合同**的上游：`specs/` 是当前行为，`changes/` 是待落地的 delta；实施只走 change。
- 一个 change 归档后，回写 issue 或 bug 的"落地关联"，再关闭/归档；不要反过来让 `_backlog` 改 spec。

**首版只启用五个池**：`issues/`、`bugs/`、`research/`、`methods/`、`triggers.md`。**不建** `plans/`、`todos/`、`findings/`、`learning/`——旧仓这三个池长期为空，是纯维护面。索引只维护一份（`_backlog/README.md` 或生成脚本），**不做**"活跃 README + 归档 README + 总 README"三处手工同步；旧仓已经因此出现 Next ID 过期、计数不符、归档后链接断。

**OpenSpec 的触发条件**：契约承载面（preset/skill 结构、run 协议、state schema、panel verdict schema、FINAL 合同）才开 change；纯文案、局部实现、测试补充直接改 + 最小证据。这样既满足"borrow openspec"，又不让每个改动都套提案。

**用真 CLI，不手搓目录**：`openspec` 当前可用版本 `1.14.3`（`@fission-ai/openspec`）。P0 钉版本，使用 `openspec new change` / `openspec validate` / `openspec archive`；`openspec validate --all --strict` 进 L0。旧仓 17 个 specs 在 `--strict` 下全红，原因是 requirement 超过 500 字符被 warning 提升为失败——新仓把 requirement 写短、用 `#### Scenario` 承载细节，别复制长段落。

### 5.2 参与阶梯

| 级别 | 改动 | 流程 |
|---|---|---|
| L0 | 单文件文案、不触契约 | 直接改 + 相关检查 |
| L1 | 跨文件同步（owner + 引用面） | 直接改 + `pnpm verify` + 相关测试 |
| L2 | 契约承载面（preset/skill 结构、run 协议、gate、schema） | OpenSpec change + delta spec + 红测 |
| L3 | 受保护面（state 语义、人类决策、FINAL 溯源、身份名） | OpenSpec + Note + 全量回归 |

### 5.3 一个变更在环里的位置

`openspec change` 只是环里的**契约分支**，不是所有改动的必经之路。

1. **先判断要不要 change**：改的是 requirement-level 行为 / preset-skill 结构 / run 协议 / gate / state schema / panel schema / FINAL 合同吗？是 → 走 change；否 → 直接改 + 最小证据 + docs/notes。
2. **要走 change 时**：`_backlog` 的结论成熟后，开 `openspec/changes/<id>/`：proposal（why/what/非目标/Change Focus/Approval）→ delta spec → design（取舍 + `## Alternatives`）→ tasks（红测 + 验收 + `## Delivery Record`/`## Deviation Register`）。
3. **实施**：窄切片；同 diff 更新实现、spec、docs、Note、测试。`skip_specs: true` 只用于纯实现/测试/文案。
4. **验证**：L0 结构 → L1 挂载 → L2 安装 → L3 领域 → L4 交付（按改动面选最小集；报告只写实际跑过的）。
5. **沉淀**：当前合同进 `docs/`；决定理由进 change `design.md` + `docs/decisions.md`；可复用证据进 `tests/`/`snapshots/`；`_backlog` 卡写"落地关联"。
6. **归档/关闭**：`openspec archive` 合并 delta；`_backlog` 卡 `git mv` 归档；扫描 `triggers.md`，看有没有被这次改动触发。
7. **不走 change 的改动**：同样要走 1/3/4/5/6 的"核对现场 → 窄切片 → 最小证据 → 沉淀 → 关闭"，只是没有 proposal/delta 两步；不要因为没有 change 就跳过证据和 docs。

### 5.4 测试与评估五面

| 面 | 证明什么 | 最小检查 |
|---|---|---|
| L0 结构 | 仓库/包/preset/文档结构 | `pnpm verify` + `pnpm test` |
| L1 挂载 | preset 在真 Web 会话挂上，persona/skills/工具面在场 | `preset-smoke`（真会话） |
| L2 安装 | 发布物能装进干净 profile | `npm pack` → `dsh plugin add` → 会话 |
| L3 领域 | basis/情景/panel/计算/溯源合同成立 | keyless 契约测试 + fixture BP |
| L4 交付 | 真 BP 端到端产出可审阅简报 | 真模型 run + 人审 |

四条不等式：**挂得上 ≠ 行为对 ≠ 装得上 ≠ 已获批**；每条独立观察。

**测试反模式（旧仓实证）**：旧项目有大量"文档字符串测试"——断言治理文档里的精确短语、行数预算、注册表逐字相等。结果是改一句措辞会红、改一个语义但保留短语会绿。新项目只测试**行为/合同**：schema 形状、枚举、引用可解析、状态转移合法、计算正确、panel 独立性、FINAL 溯源。结构检查只保留"坏了会让 consumer 断"的那些；不设行数预算、不测精确散文。

**单一 owner**：D-ID、Basis、state、FINAL 各只有一个 owner；旧仓 D-ID 有双 owner（`PLAN_CANDIDATE_MINIMUM.md` + `ASSESSMENT_GENERATION_PROTOCOL.md`），是漂移源，新项目不复制。

### 5.5 开发环与双 home

- `run/env.sh` 导出 `DSH_HOME=<repo>/runtime/harness-home`，拦截裸 `dsh` 指向 `pnpm dsh`（vendor 源码）。
- 日用 `~/.dsh` 不动；开发 home 配一次 key。
- 验证在 **Web 面**做（headless/sdk 绕过 preset）。
- 自定义 profile 设 `patchReload: "startup"`，否则一次性任务不退。
- 调试阶梯：`--dump-config` → roster 报错 → 真会话 → session log（`request/header.tools`）→ replay。

### 5.6 流程纪律（从旧仓审计提炼）

1. **OpenSpec 用真 CLI 并钉版**：`openspec@1.14.3` 进 devDependencies 或 `tools/check-openspec-version.mjs`；`openspec validate --all --strict` 进 L0。旧仓 CLI 是全局 PATH 依赖、未钉版，`--strict` 行为随版本漂移，这是可复现性风险。
2. **spec 写短**：requirement 控制在 500 字符内，细节放 `#### Scenario`；旧仓 17 个 specs 在 `--strict` 下 0 通过，全是长 requirement 的 warning 升级。不要把整段设计塞进 requirement。
3. **人工签核要留痕**：旧仓的 plan/change 格式没有专门的 `## Approval` 节，批准只能从 grill/status/archive 推断。新仓在 L2/L3 change 的 proposal 里加 `## Approval`（approver、date、decision、conditions），L3 另在 change `design.md` + `docs/decisions.md` 留一条；用 `ask_user_question` 取得批准，不靠"看聊天记录"。
4. **Stop-And-Replan 条件**：plan/change 必须有 `## Stop-And-Replan Conditions`（什么观察会停止当前路线、回到哪一步、谁决定）。旧仓的 `S1–S4` 形式值得照搬；它比"risks"更能防止硬闯。
5. **证据分证明类**：每条验收标明 `deterministic test` / `accepted-contract consistency` / `controlled observation` / `human review`；controlled observation 不得写成 success claim。旧仓的 evidence table 已这么做，值得照搬。
6. **本地快检查 + 可选 CI**：`pre-commit` 跑 `pnpm verify` + 相关测试；CI 只做穷举（若没有 CI，就在 `AGENTS.md` 写明"穷举归本地收尾轮"）。旧仓无 `.github/`、无 `.githooks/`，流程靠人记，是漂移源。
7. **policy 少而短**：首版只留 3 条——`human-decision-boundaries`、`simple-reliable-control`、`evidence-and-claims`；每条开头声明"guidance only, not runtime authority"。旧仓 4 条 588 行，且需要测试证明它们被注入；新仓先别复制这个体量。
8. **毕业，不是晋升**：plan/bug 不会"变成" spec；它的结论被一个 change 吸收，卡上写"落地关联"，change 归档后关闭。这样 `_backlog` 永远不会和 spec 争夺权威。
9. **归档是历史，不是权威**：`openspec/changes/archive/`、`_backlog/_archive/`、`docs/adr/archive/` 只读；当前行为只看 `openspec/specs/`、`docs/design/`、`docs/guides/`。归档后不改写、不引用为当前依据。
10. **索引单点**：`_backlog` 只维护一个索引（README 或生成脚本）；归档动作由脚本做 `git mv` + 更新索引，避免旧仓的三份 README 手工漂移。
11. **负例先行**：每个新 gate 必须先证明"注入违规会红"，再交付绿；没有反例的 gate 视为装饰。

### 5.7 过程骨架 v0.3（DSH 原生 + 旧仓经验）

> 技术骨架 = DSH；这一节只讲**开发过程**，不定义产品运行时。DeerFlow 只作流程参考，BizSim 只作领域纪律参考；两者都不能替换 DSH 的 preset / bundle / session / tools / client 组合。

- **三上下文**：`CONTEXT-MAP.md` 分开 **DSH Host** / **Plugin Product** / **OpenSpec Governance**；共享词表至少覆盖 `bundle`（DSH bundle 行 vs run bundle）、`service`、`tool`、`slot`、`preset`、`state`、`gate`；再列"常见误读"（如"测试绿 ≠ 质量""装得上 ≠ 行为对"）。
- **变更卡**：proposal 加 `## Change Focus`（primary owner、seam 分类、bounded question、adjacent contracts、evidence seam、not in scope、triggered policies）；design 必须有 `## Alternatives`（无则 `none: <reason>`）；tasks 必须有 `## Delivery Record`（外部行为 / 影响面 / 实际跑了什么 / 未执行的检查）与 `## Deviation Register`（或 `none: <reason>`）。
- **纯实现/测试/文案**：`skip_specs: true`，不伪装成 capability change；只有 requirement-level 行为变化才写 delta。
- **机器检查**：一个 `scripts/verify/` 聚合 + 最多 6 个 checker——结构、链接/编码、backlog 状态/计数/Next ID、preset/bundle 结构、host boundary、OpenSpec 版本 + strict。每个 checker 带负例；先红后绿。
- **host boundary**：pack 只 import DSH 公开包；`peerDependencies` 与 `dsh.compatibility.dshReleases` 对账；禁止 import `vendor/dsh` 内部路径；换 pin 必须重跑兼容矩阵与 L1/L2。
- **文档预算**：`AGENTS.md`、`CONTEXT-MAP.md`、`openspec/config.yaml` 各设字符预算；CJK 按字符计，不按词；预算只降不升，除非 change 说明理由。
- **CI 单 job + pre-commit 快检查**：CI 穷举、pre-commit 只跑便宜高置信项；本地 `pnpm verify` 可独立跑。
- **产品 gate ≠ 开发 gate**：`bsim check` 是 run 内产品门（basis/scenario/panel/final），`pnpm verify`/tests 是仓库开发门；两套不互抵，也不共用日志。
- **不复制**：BizSim 的 10k 行 specs、35k 字 policy、五个空池、三份 README 手工同步；DeerFlow 的 Python 治理栈、research 域 specs、`deerflow-wiring`。**只借流程纪律，不借技术骨架。**

---

## 6. 落地路线（每个 Phase 一个垂直轮）

| Phase | 范围 | 退出标准 | 不做什么 |
|---|---|---|---|
| **P0 立项** | repo 骨架、vendor pin、dev home、AGENTS、docs 索引、术语表、openspec config、_backlog README、verify 骨架 | `pnpm verify` 绿；用户确认范围/术语/命名 | 不写业务逻辑 |
| **P1 走通骨架** | pack manifest、lead preset、3 个 skill（intake/basis/assessment）、workspace 模板、`bsim init/check/status`、fixture BP | 真 Web 会话从 BP 产出 BASIS + ASSESSMENT + FINAL；L0/L1 绿 | 不做团队/panel/UI |
| **P2 分析团队** | market/finance/ops/critic preset、agent-team、任务板、H0/H1、情景表 | 真模型团队 run 产出情景 + ASSESSMENT；L3 绿 | 不做 panel/候选 |
| **P3 评审团 + 红队** | panelist preset、panel brief/verdict schema、tally、PANEL.md、red team | 3–5 份独立 verdict + 综合；keyless + 真 run | 不做 UI |
| **P4 候选 + PEV** | candidate 模板、选择、PEV、H2、FINAL 采纳路径 | `decision_review` 端到端 | 不做 UI |
| **P5 驾驶舱** | 右栏面板：状态/依据/情景/panel/终稿；`tool.call.toolview` 可选 | 真浏览器 smoke + 磁盘对账 | 不做直写文件 |
| **P6 分发** | npm pack、干净 profile 安装、release smoke、兼容矩阵、安装手册 | L2 绿；`_dist` 手册 | 不做 npm publish（除非有第二消费方） |

估算：P0 1 轮；P1 2–3 轮；P2 2–3 轮；P3 2 轮；P4 2 轮；P5 3–4 轮；P6 1–2 轮。每轮 = 一个可演示的垂直切片 + 测试 + 文档 + Note。

---

## 7. 主要风险与对策

| 风险 | 表现 | 对策 |
|---|---|---|
| 过度移植旧 harness | 又写成 14k 行 charter | 每个文档必须有 consumer；首版只写 P0/P1 需要的；其余进 `_backlog` |
| 双状态权威 | `state.json` 与文件/日志不一致 | 只有 `bsim` 写状态；CURRENT 派生；checker 只读 |
| Panel 假独立/群体思维 | 评审互相看答案、只给一个平均分 | 一次性 subagent、独立 verdict 文件、预立 rubric、禁止平均、保留 dissent |
| 数字幻觉 | 报告里出现无来源数字 | 所有数字进 B-*；计算走 `src/lib/calc`；FINAL 引用 B-*/D-* |
| DSH experimental 不稳定 | agent-team API 漂移 | 钉版本；Team 可选；核心路径用 subagent 也能跑 |
| Preset 只在 Web 生效 | headless 测试永远失败 | L1 用 Web 会话；文档明写 |
| 自定义 profile 不退 | 一次性任务挂起 | `patchReload: "startup"` |
| Token 成本高 | 每个 BP 都开 5 人 panel | 默认 `stress_test`；panel 只在 `stress_test`/`decision_review`；quick_review 不 panel |
| BP 隐私 | 把 BP 内容发到网上 | BP 只在本地；web 只用安全查询；H0 授权 + 有界 batch |
| 命名返工 | 包名/preset id/tool 名发布后改 | 第 0 天冻结身份名；展示名走皮肤 |
| UI 过度建设 | 先做驾驶舱，核心没跑通 | UI 排到 P5；先 generic card + present |
| 长回合 + 状态多镜 | 一次 run 一个超长 turn，流失败/挂起代价高；goal/任务板/文件三处对账 | 每个 phase 一个可恢复的 turn；bundle 是唯一事实源，goal/任务板只做镜像；`bsim status` 可随时重建 |
| HITL 自动化脆弱 | 只有 Web 客户端能答题，代理答题要驱动浏览器 DOM | 首版不承诺无人值守；真人用 Web 卡；`hitl-answer` 只作开发/排练工具并如实标注"代理模拟" |
| 门禁/生成物税 | 43 gates + 三份镜像 + 每次改内容都要重生成 | 首版 4–6 个 gate；只对 2–3 个生成物做 freshness 检查；其余按复发证据再加 |
| 散文即控制面 | persona/skill/handbook/docs 四处同钉，措辞漂移=行为漂移 | persona 短；流程住 skill；重复事实要么生成要么不重复 |

---

## 8. 需要拍板的问题

1. **首版定位**：先做 `stress_test`（BP 体检/压力测试，推荐），还是直接做 `decision_review`（含候选+PEV）？
2. **数值深度**：结构化定性 + 确定性计算器（推荐），还是先纯定性、计算器后置？
3. **协作默认**：Agent Teams 作完整 run 默认 + subagent 做 panel/PEV（推荐），还是全部 subagent（更稳、更便宜），还是先单 agent？
4. **流程重量**：`_backlog + openspec + notes + docs` 四层 + 载体地图（推荐），还是先 `_backlog + docs`，OpenSpec 等第二个贡献者？
5. **命名**：包名用 `dsh-bizsim-pack`？preset 前缀用 `bizsim-`？有没有 npm scope？
6. **首个真实 BP**：你提供一份脱敏 BP 做 L4，还是先用公开样例（如某创业公司公开 BP）？

---

## 9. 下一步（若同意）

1. 按 §8 的回答收敛 v0.2。
2. P0：搭 repo 骨架 + vendor pin + 双 home + AGENTS/docs/openspec/_backlog 最小面。
3. P1：先跑通"一份 BP → BASIS → ASSESSMENT → FINAL"的单 agent 垂直切片，再谈团队和 panel。

