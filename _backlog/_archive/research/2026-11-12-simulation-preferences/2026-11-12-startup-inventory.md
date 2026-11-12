---
topic: simulation-preferences
intent: 盘点启动期所有可声明变量今天住在哪、谁写、机器是否可读、有没有注入、有没有消费者；用源码与真实 case 证明「三缺一错位」：缺目录、缺默认、缺消费者，以及 run_type 的「何时选」自相矛盾。
---

# 启动期可声明变量盘点（as built）

> 材料性质：活文档。本页只回答「今天有什么、缺什么」，不做方案（方案见
> [preference-test](2026-11-12-preference-test.md) 与 [carriers](2026-11-12-carriers-and-scope.md)）。
> 基线：2026-11-12 工作树；`vendor/dsh` pin 未动；本轮零代码改动。
> 证据来自源码实读 + 本机 `runs/` 十个 case 的 frame 实读；未跑 `pnpm test` / `pnpm verify`，
> 未做真页面取证。

## 0. 结论先行

1. **只有两个启动变量走完了「创建时声明 → `state.json` → `CURRENT.md` → 每轮注入」全链**：
   `run_type` 与 `language`。其余「怎么推」的东西停在 `frame/GOAL.md` 里（最好情况是被 basis 的
   `frame_ref` 引用），或者没有家。
2. **`run_type` 的「什么时候选」是自相矛盾的**：`intake` 技能让 Lead 在 H0「选」它，但它在
   `bsim init` 就写死，之后没有任何决策类型或命令能改；而新推演表单把它藏在「高级」勾选框后面。
   入口不敢让你选，H0 却假装还能选。
3. **H0 卡问到的东西里，有三样形同没问**：`output format` 与全局 `horizon` 在模板和 state 里
   都不存在；`risk appetite` 只有一段自由文本（`## Risk posture`），枚举、机器读者、下游消费者
   都没有。
4. **新推演表单里的「材料敏感度」在提交后被丢掉**：它只用于前端拦截（secret 拒绝 / mixed 二次确认），
   不进 `createCase`，也不进 state。`restricted` 作为「整个案件禁网」的口径今天并不存在——只有
   `basis/sources.json` 里的逐条 source 才有 sensitivity。
5. **真实 case 证明了「缺默认」的代价**：同一个 30 KB BP、同一个操作者，在 2026-10-23/24
   连开三个 case，`DP-*` 每次重写（4 / 5 / 6 行），风险姿态从「balanced」改成「对人的保守 + 对钱的平衡」。
6. 一句话：**这不是缺一个设置面板，是缺目录（有哪些偏好/做法）、缺默认（每个 case 从零手写）、
   缺消费者（声明了没有下游读），外加一处「谁在什么时候定」的错位。**

## 1. 盘点表

「每轮可见」指模型在每一轮装配时能否不主动读文件就看到；`CURRENT.md` 由
`agent-instructions` 注入（[preset.patch.yml:28-35](../../../../packages/bizsim-pack/presets/lead/preset.patch.yml)），
是今天唯一的常驻注入面。

| # | 变量 | 今天住哪 | 机器可读 | 每轮可见 | 谁定 | 消费者 | 状态 |
|---|---|---|---|---|---|---|---|
| 1 | 推演强度 `run_type` | `state.json`（`bsim init --type`） | 是 | 是 | 创建时 | gates、roster、brief 深度 | 通链 |
| 2 | 交付语言 `language` | `state.json` | 是 | 是 | 创建时 | 全部用户面、`bsim pack` | 通链 |
| 3 | 决策问题 | `RUN.md` | 文本 | 经 compass | H0 | `CURRENT.md`、`bsim list`、brief | 半通链 |
| 4 | 目标 / 预期结果 | `frame/GOAL.md` | 散文 | 否 | H0 | 人读、brief 叙事 | 无消费者 |
| 5 | 成功指标 `SM-*` | `frame/GOAL.md` | 表格 | 否 | H0 | 人读、H1/H2 卡 | 无消费者 |
| 6 | 固定约束 `FC-*` | `frame/GOAL.md` | 表格 | 否 | H0 | basis `frame_ref` 解析 | 有消费者 |
| 7 | 决策偏好 `DP-*` | `frame/GOAL.md`，**可选表** | 表格 | 否 | H0 | basis 行的 `frame_ref`（constraint / decision_preference）；brief 不引用 | 只有结构消费者 |
| 8 | 风险姿态 | `frame/GOAL.md` **自由文本** | 否 | 否 | H0 | 无（brief 另有 `criteria.risk_posture`，是事后字段） | 孤儿 |
| 9 | 证据面 / 敏感度 | `sources.json` 逐条 | 是（逐条） | 否 | 写 source 时 | web 围栏、`sources` gate | 案件级口径缺失 |
| 10 | 研究计划 | `research/plan.json`，H0 授权 | 是 | 否 | H0（opt-in） | web 白名单、`research accept` | 通链但可选 |
| 11 | 方法 | `reference/method-library.md` + preset skills | 否 | 按需 | 写死在 pack | 各 phase skill | 单一学派 |
| 12 | 输出形态 | 无 | — | — | H0 口头问 | — | 无落点 |
| 13 | 全局时间窗 | 无（只有 SM 行内 `horizon` 列） | — | — | H0 口头问 | — | 无落点 |
| 14 | 评审团镜头 | `panel/RUBRIC.md` 自由文本 | 否 | 否 | Lead 临场定 | 面板 gate 只看文件形状 | 无目录 |
| 15 | 跨案例偏好 | 无（T-010 deferred） | — | — | — | — | 明确不做 |

## 2. 断点一：只有两个变量走完全链

**事实。** `newState` 在 init 时写入 `run_type` / `language`
（[state.mjs:78-100](../../../../packages/bizsim-pack/src/lib/state.mjs)），`deriveCurrent`
把它们渲染进 `CURRENT.md`（[state.mjs:310-341](../../../../packages/bizsim-pack/src/lib/state.mjs)），
Lead preset 的 `agent-instructions` 把 `CURRENT.md` 列为 instruction file
（[preset.patch.yml:35](../../../../packages/bizsim-pack/presets/lead/preset.patch.yml)）。
`CURRENT.md` 在 `status` / `advance` / `decide` / `publish` 时由 `bsim` 重写。

**推论。** 这条链是「启动声明 → 状态 → 每轮可见」的完整样板。它之所以能成立，不是因为有人做了
一套 settings 框架，而是因为这两个变量各有一个 state 字段、一个 writer、一个派生视图。**新偏好
要复制的是这条链，不是另造一个设置文件。**

## 3. 断点二：`run_type` 的「何时选」自相矛盾

三条实读证据放在一起就成立：

1. `intake` 技能第 4 步：「Choose `run_type`」
   （[SKILL.md:20](../../../../packages/bizsim-pack/presets/lead/skills/intake/SKILL.md)）。
2. `run_type` 在 `newState` 写一次（[state.mjs:85](../../../../packages/bizsim-pack/src/lib/state.mjs)）；
   决策类型表里没有它（[ledger.mjs:49](../../../../packages/bizsim-pack/src/lib/ledger.mjs)）；
   `bsim init --type` 之外没有写入路径（`rerun` 只回 `basis`，不改 `run_type`）。
3. 新推演表单把它放在「高级」勾选之后
   （[client.js:1765-1773](../../../../packages/bizsim-pack/src/client/client.js)），
   默认 `decision_review`（[new-case.mjs:41](../../../../packages/bizsim-pack/src/cockpit/new-case.mjs)）。

**推论。** H0 的「选」没有任何机器后果：Lead 在卡里报一个值、人确认，state 里还是 init 那个。
这不是文案瑕疵，是**声明点与确认点分离**。任何新偏好如果照抄这个形状，会重犯同一个病。

**建议（只记方向）。** 要么把选择收回到创建入口并让 H0 只确认，要么给 H0 一个真的改写路径
（决策类型 + state 字段 + 过渡规则）。二者选一，不能继续两处都说。

## 4. 断点三：H0 问了但没落点

`intake` 技能第 6 步要求在 H0 卡里给：run type、问题、frame 摘要、horizon 与 risk appetite、
`output format`、研究预览、BP 摘要与 top gaps、候选授权
（[SKILL.md:27-31](../../../../packages/bizsim-pack/presets/lead/skills/intake/SKILL.md)）。

| 问的 | 落点 | 结论 |
|---|---|---|
| `output format` | 全仓只有这一处出现 | 问完即弃 |
| 全局 horizon | 只有 `SM` 表每行的 `horizon` 列（[GOAL.md:16](../../../../packages/bizsim-pack/scaffold/templates/run/frame/GOAL.md)） | 没有案件级时间窗 |
| risk appetite | `## Risk posture` 一段自由文本（[GOAL.md:40-42](../../../../packages/bizsim-pack/scaffold/templates/run/frame/GOAL.md)） | 人读；无枚举、无下游 |
| 材料敏感度（入口表单） | 前端拦截后丢弃（[client.js:1648,1676-1680](../../../../packages/bizsim-pack/src/client/client.js)） | 不进 `createCase`、不进 state |

**同一类病的另一个样本。** 敏感度在表单里像一个「案件级口径」，但真正的围栏是按
`basis/sources.json` 的逐条 source 判定的（`simulation-basis` spec「A restricted run fences
the shell」）。用户在入口选的东西，和他实际得到的约束，不是同一个对象。

## 5. 真实 case 证据

`runs/` 下十个 case 的 `frame/GOAL.md` 实读（命令：逐 case 取 `state.run_type`、`DP-*` 行数、
`## Risk posture` 首行）：

| case | run_type / schema | DP 行 | 风险姿态首行 |
|---|---|---|---|
| `case-dc-site-east-china-2026` | `decision_review` / 10 | 5 | 保守（conservative）。理由：租约、装修、供电报装都是不可逆…… |
| `case-haitai-2` | `decision_review` / 9 | 6 | **Conservative on people, balanced on capital.** |
| `case-haitai-lead` | `decision_review` / 9 | 5 | 同上（DP-1..5 与 `haitai-2` 逐字相同） |
| `case-haitai-ai-cost` | `decision_review` / 9 | 4 | balanced — the plan's upside is material … |
| `case-acceptance` / `-2` / `-pev-live` | `decision_review` / 10 | 1（空行） | balanced |
| `case-c2-e2e` / `case-live-e2e` / `case-parity3` | `quick_review` 或 `decision_review` / 9–10 | 1（空行） | 模板占位串 |

四个真实 case 足以支撑三条判断：

1. **枚举的第三值在这十个 frame 里从没被用过。** 没有一个 case 写 `aggressive`；`balanced` 出现
   四次，`conservative` 三次——其中两次还是「复合姿态」。
2. **复合姿态是常态，不是异常。** 海泰的「对人保守、对钱平衡」带推导：2.40亿 ÷ 800 人 = 30万，
   所以裁员的证据门槛必须更高（本机 `runs/case-haitai-2/frame/GOAL.md` 的 `## Risk posture`）。
   这不是口味，是从「不可逆性 + 下行集中度」推出来的结论。
3. **同一个 BP 的重复手写是真实成本。** `case-haitai-ai-cost`（10-23 10:03）、
   `case-haitai-lead`（10-23 14:01）、`case-haitai-2`（10-24 01:48）用同一份 30,908 B BP、
   同一个操作者，`DP-*` 分别 4 / 5 / 6 行，前两份的 DP-1 内容不同。**这正是 T-010 触发器描述的行为**
   （「重复同一处 DP/准则编辑」），只是当时没人把它记成一次偏好复用需求。

## 6. 一套做法的形状证据

不是「方法不好」，是「方法只有一套，所以散文在替它干活」：

- 驱动树最低四组写死 `revenue / cost / cash / delivery`
  （[30-simulation-method.md:56-62](../../../../docs/design/30-simulation-method.md)）。
- 闭式计算器只有五个公式，前三个单位是 `EUR`
  （[calc.mjs:6-32](../../../../packages/bizsim-pack/src/lib/calc.mjs)）。
- 三个 analyst lens 用同一份四节模板：`market` / `finance` / `ops` 三份 template
  的节标题逐字相同（`scaffold/templates/run/work/*.template.md`）。**lens 是标签，不是方法。**
- DC 案例的驱动全在 `cost` 组，公式是中文手写（`到户价 × 8760 × PUE ÷ 12`）；
  `model.json` 自己的 note 承认「registry 表达不了的成本算术写在 Scenario Matrix 里」
  （本机 `runs/case-dc-site-east-china-2026/scenarios/model.json` 的 `note`）。

**推论。** 当方法是一套固定模板时，案例差异只能落在三处：手写公式、`DP-*` 散文、`Risk posture`
散文。这三处恰好都没有机器读者——所以「偏好」今天不可复用、不可校验、不可比较。

## 7. `DP-*` 在混装两类东西

| 类 | 例子 | 应该住哪 |
|---|---|---|
| 案例特有的交易取舍 | DC 的 DP-1「可达性硬筛 → 全成本 → 工程分」的排序；DP-4「上海自建暂排除，保留翻面口」 | frame（案例事实） |
| 跨案例的**倾向** | 海泰 DP-1「保护交付能力与关键医院关系优先于按期达标」；DP-2「证据先于规模化」 | 可复用偏好（倾向） |
| 跨案例的**程序** | DC DP-3「无原文按假设 + 显式标记，不加权凑数」 | 可复用偏好（程序） |
| 分析结论伪装成偏好 | 海泰 DP-6「2.40亿 ÷ 800 = 30万，所以裁员要过更高门槛」 | assessment（判断），不是偏好 |

**建议。** 未来的偏好对象必须能区分这四类；否则「把 DP 做成可复用设置」会把案例结论变成模板，
把程序挪出案例，把判断降级成偏好。

## 8. 负证据与限制

1. 未跑 `pnpm test` / `pnpm verify`；本页不含任何门禁结论，只含源码与文件实读。
2. 未做真页面取证：新推演表单的「高级」行为由源码读出，未点过真实页面。
3. `runs/` 是本地 dev 数据，不是仓库跟踪资产；十个 case 里六个是夹具，四个是真实/近似真实推演。
   本页只把四个真实 case 当证据，夹具只用于证明「占位符不会被 gate 拦住」。
4. `case-haitai-lead` 与 `case-haitai-2` 的 DP-1..5 逐字相同，来源未核实（可能是手工拷贝或
   夹具复用）；「重复手写」的判断主要依赖 `case-haitai-ai-cost` 与另两份的差异。
5. 未核对 `agent-instructions` 的具体注入时机（每轮还是每次装配）；「每轮可见」按 DSH 的
   instruction-file 语义写，未做时序实验。
6. 未读 `docs/design/40-cockpit.md` 全文；cockpit 只读约束引自 `openspec/specs/cockpit/spec.md`
   与 run 手册，见 [carriers](2026-11-12-carriers-and-scope.md)。
