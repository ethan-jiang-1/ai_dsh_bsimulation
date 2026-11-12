---
topic: simulation-preferences
intent: 把 company 仓的「启动设置」题当外部证据逐项对照：哪些形状可迁移、哪些因作用域/可移植性/只读面不可迁移、BizSim 已有的更强载体如何让解法更轻。
---

# 与 company 启动设置的对照

> 材料性质：外部证据对照。company 仓不在本仓跟踪范围，路径以代码字体标注；
> 本页只引用其**结论与机制**，不复述其 58 行盘点。基线：company 侧 `_backlog/research/startup-settings/`
> 与 `company/_backlog/issues/2026-11-12-startup-settings-landing.md`，读到 2026-11-12 的状态。
> 本仓侧引用以本线程其他材料为准，不重复。

## 0. 一句话

company 那题把「模型每次都要问/猜的启动变量」做成了**启动时声明一次、下一轮生效的约束**；
BizSim 要迁移的是这个**对象**，不是它的**载体**。载体在 BizSim 必须换，因为两边的
作用域、可移植性和只读面不同。

## 1. company 解成了什么

一屏能说完：

1. **入口**：composer 工具栏一个「显示当前状态」的按钮，点开右栏「项目策略」，三行
   （做什么 / 怎么交付 / 参考资料）。
2. **语义**：每行第一项恒为「自动 = 不约束」；其余选项从公司内容目录动态枚举。
3. **存储**：workspace 级 `.dsh-company/startup.json`（原子写），与 home 级
   `company/settings.json` 明确分家。
4. **注入**：新增 `systemPrompt.section`（order 501），`text` 是每次 assembly 求值的 provider，
   活读设置文件——改完下一轮生效。
5. **边界**：设置只存「选哪个」，规则正文与政策数字留在内容层。

## 2. 逐项对照

| company 的形状 | BizSim 的对应物 | 可迁移 | 理由 |
|---|---|---|---|
| composer 工具栏按钮 | 新推演表单 + H0 卡 | 部分 | BizSim 的写入面是创建入口与 H0；cockpit 只读 |
| 右栏面板（非 modal） | 无对应；cockpit 只读 | 否 | 只读合同 + 「不把 cockpit 当写入面」 |
| `startup.json`（workspace 级） | `frame/GOAL.md` + 可选 `runs/_defaults.json` | 部分 | BizSim 的 H0 authority 已经是 frame；再开一个文件是第二家 |
| 活读 thunk（下一轮生效） | `CURRENT.md` 注入（`bsim` 重写） | 部分 | 注入面在，但 BizSim 的 case 要求冻结，不能活覆盖 |
| 「自动 = 不写 = 不约束」 | 「推导后必须声明」 | 否（语义要改） | frame gate 要求每段有内容；不变量是「不许静默补全」 |
| 选项从内容目录动态枚举 | 方法族/镜头/输出形态的目录 | 是 | 与 company 的 product-types 同一手法 |
| 软强制（prompt）+ 硬强制（解析链） | skill 约束 + gate | 是 | 本仓本来就是 gate 文化 |
| 公司默认（profile）⊕ workspace 覆盖 | 部署级默认 ⊕ case 级声明 | 部分 | BizSim 的部署级是 profile，不是公司；case 级才是主形状 |

## 3. 不可迁移的三件

**3.1 活覆盖（最重要）。**
company 的「生效值 = 覆盖 ⊕ 默认」由 thunk 在每次求值时合并。它的 run 是会话产物，不是可搬的档案。
BizSim 的 case 能 `export/import`，「同一 case 同一程序」写在 D77；活覆盖会让一个冻结的 case 在默认
改动后漂移，且 `agent_pack` 摘要盖不住。见 [carriers](2026-11-12-carriers-and-scope.md) §3 的推演。

**3.2 自持 modal。**
company 自建 modal 是因为 DSH 的 settings modal 没有公共 opener。BizSim 不需要走这条路：
它的写入面是创建入口、H0 和 `bsim` 命令，cockpit 只读。照搬 modal 会先违反只读合同。

**3.3 profile 作用域。**
company 的 DSH settings 是 profile 级，等价于「公司级默认」。BizSim 的 profile 是**部署**级
（一次安装、一个 home、可顺序服务多个 workspace），不是「这个项目怎么跑」。把偏好放 profile，
第二个项目会继承第一个的选择——这正是 company 自己否掉方案 b 的理由，在 BizSim 更严重。

## 4. BizSim 有而 company 没有的

这决定了 BizSim 的解法应该更轻，而不是更重：

| BizSim 已有 | company 没有 | 后果 |
|---|---|---|
| `frame/GOAL.md`（H0 authority，含 `DP/FC/SM/risk posture`） | 无等价对象 | 偏好有现成的家，不必新开 storage |
| `frame_run confirm` 人类决策 | 无 H0 合同 | 声明与确认可以分开，且可追溯 |
| `basis_digest` / freeze / gates | 内容层无 digest | 偏好一旦进 frame，天然靠近「冻结」语义 |
| `run_type` + roster + PEV | 无推演强度概念 | 严格度不必重造，只需不与方法族混淆 |
| 可移植 case（export/import/accept-pack） | run 不搬 | 必须冻结，不能活覆盖 |
| T-010 触发器（跨案例偏好已 deferred） | 无此裁决 | 跨案例层的边界已经有人想过，不必重开 |

## 5. 迁移清单

> 取的是**手法**，不全是 v1 范围；v1 范围见 [carriers](2026-11-12-carriers-and-scope.md) §4。

**取：**

1. **字段盘点法**：每个候选必须点名现家、现值、消费者、作用域；点不出消费者的不进 v1。
2. **「自动」的产品语义**：但改成「推导后必须声明」，并在 gate 里用 `source: derived + note` 表达。
3. **目录驱动枚举**：方法族/镜头/输出形态从内容目录读，加一项不改代码。
4. **软硬两档**：skill 先约束行为，gate 再校验形状；不追求一步到位的「硬强制」。
5. **一个状态按钮式的入口**（如果做 UI）：显示当前 posture，不是齿轮。对应到 BizSim 是
   新推演表单的摘要行，或 H0 卡的一行回显。

**不取：**

1. 活覆盖与 thunk 合并。
2. 自持 modal / 右栏写入面板。
3. profile 作用域。
4. `startup.json` 这种与 H0 并行的第二存储。
5. 「自动 = 不约束」的语义。

**后置：**

- 跨案例 operator profile（T-010）：先证明「拷贝 + 冻结」的形状，再谈活 store。
- 方法包目录：先证明有第二个真实消费者（DC 与海泰已经接近，但还没到「同一族被复用两次」）。
- 硬强制解析链：BizSim 的解析链不在命令里，而在 skill 与 gate 里；「硬」的落点是 gate，不是命令。

## 6. 限制

1. company 侧材料是**外部仓**、单一时间点；本页没有重跑它的任何命令，只读结论。
2. 本页没有把 company 的 58 行逐项映射到 BizSim——那会变成第二份盘点，且大部分行在 BizSim
   没有对应物。对照停在「形状」层。
3. company 的 UX 视觉稿（右栏、状态按钮）未读图，只读文字描述；本页对它只做「可迁移/不可迁移」
   的判断，不做像素级结论。
4. 两边的「项目」粒度不同：company 的 workspace 是项目；BizSim 的 workspace 是项目、case 是问题。
   本页的对照以「case 级偏好」为主，项目级只出现在 S2 预填。
