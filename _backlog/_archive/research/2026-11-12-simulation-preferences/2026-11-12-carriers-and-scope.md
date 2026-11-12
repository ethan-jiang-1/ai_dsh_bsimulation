---
topic: simulation-preferences
intent: 比较偏好能住在哪（state / frame / 新文件 / run-set / profile / DSH settings / CURRENT）、什么时候冻结、谁能改；用可移植性与只读面两条硬约束排除活覆盖与 cockpit 编辑；给出 S1/S2/S3 与推荐的最小形状。
---

# 载体与作用域：住哪、什么时候冻结、谁能改

> 材料性质：活文档。本页是「机制半」：只回答载体与时机，不重复字段该不该有
> （见 [preference-test](2026-11-12-preference-test.md)）。基线 2026-11-12，零代码改动。

## 0. 结论先行

1. **六条硬约束先把可能性空间砍掉一半**：产品只创建 `runs/`；case 必须可移植；cockpit 只读；
   `frame_run` 只在 `intake`；没有向后过渡；BizSim 没有 Config schema，也没有 systemPrompt section 的
   host 半。
2. **company 的「活覆盖」不能搬。** BizSim 的 case 是能 `export/import` 的档案，「同一个 case 同一套
   程序」写在 D77 里。活覆盖会让一个已冻结的 case 在默认值改动后行为漂移，而且 `agent_pack` 摘要
   盖不住它。
3. **推荐 S1：把偏好做成 `frame/GOAL.md` 里的一张 `## Run posture` 表**，创建时预填、H0 冻结、
   gate 校验枚举、brief/panel/pack/compass 读同一张表。零新存储、零 schema 变更、不碰 cockpit。
4. **S2（run-set 默认）只做「预填」，不做「运行时读取」。** `runs/_defaults.json` 是 run-set meta，
   合法；但 init 时必须**拷贝**进 case，之后不再回看默认。
5. **S3（方法包 + 跨案例档案）不是 v1。** 它需要内容目录、`agent_pack` 摘要语义和 T-010 的裁决，
   先不排期。
6. **改的时机只有两个**：创建时（表单/CLI）和 H0（`frame_run confirm|revise`，且只在 `intake`）。
   framed 之后没有回退路径；`rerun` 从 `basis` 开始，不改 frame。这是设计，不是缺口——但它意味着
   启动声明必须一次说对。

## 1. 六条硬约束（事实）

| # | 约束 | 证据 | 后果 |
|---|---|---|---|
| 1 | 产品只创建 `runs/` | [10-architecture.md:42,54](../../../../docs/design/10-architecture.md) | 项目级偏好只能住 `runs/` 内，或住 workspace 外 |
| 2 | `_*` 是 run-set meta | [CONTEXT.md](../../../../docs/CONTEXT.md)「Workspace, run set, and case」 | `runs/_defaults.json` 合法 |
| 3 | case 可移植、同一 case 同一程序 | D77；`bsim export/import`；`agent_pack` 摘要 | 不能有「运行时回看外部默认」 |
| 4 | cockpit 只读 | [cockpit spec:16,331](../../../../openspec/specs/cockpit/spec.md)；run 手册 `AGENTS.md:35` | 不能在 cockpit 里编辑偏好 |
| 5 | `frame_run` 只在 `intake`；无向后过渡 | [ledger.mjs:67](../../../../packages/bizsim-pack/src/lib/ledger.mjs)、[state.mjs:18-27](../../../../packages/bizsim-pack/src/lib/state.mjs) | 偏好只能在 H0 前/中定 |
| 6 | 无 Config schema、无 systemPrompt section host 半 | `src/host/` 无 `systemPrompt`；`config.ts` 明言不引 schemastery | DSH settings 表单不是现成载体 |

补充两条派生事实：

- `rerun` 只允许在 `simulated|reviewed|validated`，把旧轮归档到 `history/`，把 phase 设回 `basis`
  （[rerun.mjs:40-60](../../../../packages/bizsim-pack/scripts/bsim/commands/rerun.mjs)）。**它不改 frame，
  也不改 `run_type`。**
- `CURRENT.md` 是派生视图，由 `bsim` 在 `status/advance/decide/publish` 时重写
  （[state.mjs:345](../../../../packages/bizsim-pack/src/lib/state.mjs)）；它是注入面，不是存储。

## 2. 候选载体

| 载体 | 机器可读 | 每轮可见 | 随 case 走 | 写入路径 | 代价 | 判断 |
|---|---|---|---|---|---|---|
| `state.json` 新字段 | 是 | 是（经 CURRENT） | 是 | `bsim` | schema bump（诚实性）+ 旧 case 兼容；`validateState` 不拒未知键，但新字段要进 schema 与派生语义 | 太重 |
| `frame/GOAL.md` 加表 | 是（表格解析） | 否 | 是 | H0 人写 / `bsim` 不写 | 低 | **推荐** |
| 新 `frame/POSTURE.md` + json | 是 | 否 | 是 | H0 | 中（第二家） | 备选 |
| `runs/_defaults.json` | 是 | 否 | 否（run-set 级） | 人/CLI | 低 | 只做预填 |
| `input/PROFILE.md`（T-010） | 是 | 否 | 是（拷贝+摘要） | init 拷贝 | 中 | 跨案例层，后置 |
| profile patch / DSH settings | 是 | 否 | 否（部署级） | 用户/Settings | 高 + 作用域错 | 不做 |
| `CURRENT.md` | — | 是 | 派生 | `bsim` | 零 | 只读投影，不是家 |

**为什么 frame 是最合适的家。** frame 已经是「H0 authority」：它承载目标、指标、约束、偏好、
owner、非目标，并且被 `frame_run confirm` 这个人类决策确认。偏好本来就属于这个对象；再开一个
`startup.json` 等于把 H0 拆成两个家，而 BizSim 的规矩是「一个事实一个家」。

## 3. 冻结 vs 活覆盖（本页最重要的一节）

company 的形状是「生效值 = 覆盖 ⊕ 默认」，由 section thunk 每次求值时合并。它成立的前提是：
那边的 run 是会话产物，不是可搬的档案。

BizSim 不成立，推演一个具体场景：

1. 2026-11 建 case A，`runs/_defaults.json` 里 `evidence: public_research`。
2. 2027-03 操作者把默认改成 `bp_only`（不联网了）。
3. case A 在 2027-04 被 `export` 到另一台机器、`import` 回来，重跑一轮。
4. 活覆盖下，case A 的联网行为变了；但 `state.agent_pack.digest` 没变、`basis_digest` 没变、
   决策记录里也没有任何东西说「口径变了」。

这违反 D77 的「same case, same procedure」，也让 `export` 的承诺变成「导出的是过程，不是口径」。
**结论：只在创建时预填，H0 冻结进 case；运行期不读任何外部默认。**

## 4. 三种形状

### S1 · frame 内结构化（推荐）

**形状**：`frame/GOAL.md` 新增一节 `## Run posture`，一张表：

| field | value | source | note |
|---|---|---|---|
| `family` | `operational-feasibility` | `derived` | 主约束是场地、供电与合规；不是单位经济 |
| `evidence` | `bp_only` | `declared` | 本轮不联网，缺口留显式 |
| `output` | `board_memo` | `declared` | 投委会材料，一页纸不够 |

- `field`：四行（`family` / `evidence` / `output` / 可选 `conventions`）。
- `value`：枚举，由 pack 声明允许值。
- `source`：`declared`（人给的）/ `derived`（模型推导 + 人确认）/ `default`（沿用预填）。
- `note`：`source: derived` 时必填一句理由——这就是「自动 = 推导后声明」的机器表达。
- `rigor` 不重复进表：`state.run_type` 是唯一家，表里只读回显或干脆不写。

**gate（形状，不查质量）**：`frame` gate 在 v3+ 上检查四件事——表存在、每行 `field/value/source`
非占位、`value` 在枚举内、`source: derived` 的 `note` 非空。不检查理由写得好不好。

**消费者（每个字段必须点名）**：

| 字段 | 消费者 | v1 行为 |
|---|---|---|
| `family` | `simulate` 的驱动模板与镜头选择；`panel-brief` 的默认镜头 | v1 只做「在 H0 卡里声明 + 在任务书里点名」，不建目录 |
| `evidence` | `intake` 决定要不要起草 `research/plan.json`；`basis` 的 coverage 最低集 | v1 做「有值 + H0 卡呈现」 |
| `output` | `deliver` 的 FINAL 深度；`bsim pack` 的首页块 | v1 至少让 `pack` 读它选页面形状，或明确不做 |
| 全部 | `CURRENT.md` 一行摘要（`posture: family=…, evidence=…, output=…`） | v1 可做，纯派生 |

**默认值（`source: default` 时用什么）**：

| 字段 | 未声明时 | 理由 |
|---|---|---|
| `family` | **没有默认**，必须推导 + 声明 | 没有「通用族」；默认成承保会把所有问题推成财务题 |
| `evidence` | `bp_only` | 与今天的实际行为一致（没有获批的 research plan 就禁网），也是最保守的一档 |
| `output` | `brief` | 今天的 FINAL 就是它；改成别的要有明确读者 |
| `conventions` | 空 | 币种/财年等从 BP 与案件语言推，推不出就留缺口 |

`source: default` 不需要 `note`，但它必须能被 H0 卡显示为「沿用默认」，不能静默。

**收益**：零新文件、零 schema 变更、不碰 cockpit、不碰 DSH Settings；与 `frame_run confirm` 天然对齐。
**代价**：GOAL 变长；`frame` gate 多一条规则；`frame` 没有 digest，改了不会被发现（见 §8 未决）。

**S1 还可以再分两步；本轮只做 S1a：**

| 步 | 做什么 | 入口改动 | 风险 |
|---|---|---|---|
| **S1a** | 只在 H0 声明：Lead 写 `## Run posture`，H0 卡确认 | 无 | 最小；但每次仍由模型起草 |
| **S1b** | 创建时预填：表单/CLI 收三值 → `bsim init` 写进 GOAL 的 posture 表 → H0 确认 | 新字段 + `initRun` 渲染表 | **本轮不做。** 入口字段丢失是这个仓的真实病史（敏感度、question 都丢过），且用户价值未证 |

只做 S1a 的理由：它证明「声明 → 冻结 → 消费者」这条链，而不先证明「入口能收对」；
界面只改一张 H0 卡（见 [草图](2026-11-12-h0-card.svg)），不新增面板、不加表单字段。
S1b 只有在 S1a 的消费者真的读起来、且预填被证明省事之后才值得做；否则只是把三个字段搬了个地方。

### S2 · run-set 默认 + case 拷贝

- `runs/_defaults.json`（run-set meta）存「这个项目默认怎么跑」。
- `bsim init` / 新推演表单读它，**写进** case 的 `## Run posture` 表，`source: default`。
- 之后 case 只读自己那份。

**收益**：同一个项目不用每次重答；仍然可移植。
**代价**：多一层「默认改了但旧 case 不变」的解释成本；需要一个「默认从哪来」的 UI/CLI。

### S3 · 方法包 + 跨案例档案

- 方法族内容目录（见 [families](2026-11-12-method-families.md) §7）。
- `input/PROFILE.md`：操作者档案，像 BP 一样在 init 时拷贝进 case、进摘要、H0 读它**提议** `DP-*`
  （标记 `carried_from`），人确认或改。
- 跨案例的活 store 仍然不做（T-010 的边界）。

**收益**：方法可换而不改代码；偏好可复用。
**代价**：内容工程 + `agent_pack` 摘要语义 + 与 T-010/T-021 的裁决冲突。

## 5. S1 的可落地草案

**模板改动**（`scaffold/templates/run/frame/GOAL.md`）在 `## Risk posture` 之后加：

```markdown
## Run posture

| field | value | source | note |
|---|---|---|---|
| family | <auto> | derived | <why this family fits the question> |
| evidence | <bp_only|public_research|internal_data|named_human> | declared | |
| output | <brief|one_pager|board_memo> | declared | |
```

> 模板里不放具体值，只放占位与枚举提示；`<...>` 会被现有 `placeholder` 规则拦住，所以
> init 之后、H0 之前 frame gate 本来就是红的——与今天的 `## Risk posture` 一致。

**gate 规则**（`frame.mjs`，新增一个 `checkTable` 调用 + 两个枚举）：
- 表存在，四列齐全，至少三行（family/evidence/output）。
- `value` 在 pack 声明的枚举内；`source` 在 `declared|derived|default` 内。
- `source: derived` 的 `note` 非空。
- 不检查「family 选得对不对」。

**H0 卡改动**（`intake` 技能）：把「先问人」改成「先写框定、人确认偏差」；卡里呈现 posture 三行 +
一句推导理由。

**验收（keyless，若落地）**：
1. 空表 / 占位值 / 未知枚举 → `frame` gate 红，且错误点名行与列。
2. `source: derived` + 空 `note` → 红。
3. 完整表 → 绿。
4. `bsim init` 生成的 case，H0 前 posture 表是占位（gate 红），确认后绿。
5. `export` → `import` 后 posture 逐字保留，且不依赖任何外部文件。
6. `CURRENT.md` 的 posture 行与 frame 一致（若做摘要）。

## 6. 谁能改，什么时候

| 时机 | 路径 | 今天可行 |
|---|---|---|
| 创建时 | 新推演表单（`advanced` 或新分组）/ `bsim init` flag | 表单可加；CLI 可加 flag |
| H0 确认 | `frame_run confirm|revise`（只在 `intake`） | 已存在 |
| framed 之后 | 无回退；`rerun` 从 `basis` 起、不改 frame | 不可行，且不该偷偷加 |
| cockpit | 永不（只读合同） | 不可行 |

**推论。** 「改完下一轮生效」不是 BizSim 的承诺；BizSim 的承诺是「启动时说对，之后可追溯」。
如果以后确实需要中途改口径，那要单开一张卡，定义它如何使 `basis_digest`/`frame_ref` 失效——
不能顺手加一个可写面板。

## 7. 命名

这件事迟早要进 `docs/`，而 `docs/` 会被 `terms` gate 扫。今天的冲突：

| 候选 | 冲突 |
|---|---|
| 口径 | `COMMUNICATION.md:15` 已用它表示「单位/期间/测量口径」 |
| 姿态 | 已被「风险姿态」占用 |
| profile / 产品 profile | 在退役名单里（`checks/terms.mjs`），落地文档不能用 |
| 偏好 | 与 `DP-*`（决策偏好）语义重叠，容易让人以为 DP 就是设置 |
| 设定 / 约定 / 立场 | 暂无冲突，但都需要在 `CONTEXT.md` 注册 |

**建议。** 研究阶段先用英文 `run posture` 指机制、用「启动声明」指动作，不在 `docs/` 里定名。
落地前先在 `CONTEXT.md` 注册一个词，再写 live 文档——否则 `terms` gate 会在最后一刻拦下来。

## 8. 未决

1. **frame 没有 digest**：`frame_run confirm` 不绑摘要，H0 后手改 GOAL 不会被发现。posture 要不要
   进一个 `frame_digest`？（那是另一张卡，但偏好会让它变急。）
2. **S2 的默认从哪来**：一个 `runs/_defaults.json`，还是 `bsim init --from <case>` 从上一个 case 拷贝？
   后者更符合「输入即档案」但更难发现。
3. **`rigor` 是否要能被 H0 改**：如果 S1 让 frame 承载口径，而 `run_type` 在 state，两者会出现
   「H0 能改 frame 不能改 rigor」的不一致。要么统一，要么在卡里明确说 rigor 不可改。
4. **`output` 的枚举是否够**：`brief / one_pager / board_memo` 是猜测；真实读者可能是
   「投委会」「董事会」「创始人自用」。要不要按读者而不是按格式命名？
5. **S1 与 `frame` 现有五段的边界**：`Risk posture` 是否要并进 `## Run posture` 的 `conventions` 行？
   并了更整齐，但会动现有案例的 gate 兼容面。
