---
topic: 2026-12-29-simulation-engine-architecture
intent: 对四套候选架构进行独立红蓝对抗审查，暴露各方案在 DSH 宿主/CLI 隔离、治理护栏、上下文预算与中小老板 UX 上的致命点，收敛出最合理的推荐架构及待人裁决分歧。
---

# 四套候选架构与红蓝对抗审查

> **方法论**：在完整核实 `vendor/dsh` 源码与本仓门禁后，构建 4 套非稻草人候选架构，由独立冷启动的**红队（Red Team Architecture Critic）**与**蓝队（Blue Team DSH & Product Architect）**分别在无偏置上下文中独立攻防，再于本文汇总交锋、收敛推荐方案并列出待 Review 裁决点。

---

## 1. 四套候选架构定义

| 方案 | 一句话定位 | 核心机制 |
|---|---|---|
| **方案 A：单包开闭内核 + JSON 声明式 DSL + 统一 `DeclarativeLab`** | 一切留在 `dsh-bizsim-pack`，用纯 JSON 配方与通用表单实现极低门槛扩展 | 5 核心引擎内嵌；消除硬编码分支；新增“案例内快照 JSON 公式图（Tier-2 DSL）”让定制者/模型免代码定义新算子；前端用一套通用 `DeclarativeLab` 渲染所有引擎 |
| **方案 B：DSH 多插件伴生生态（`dsh-bizsim-engine-*`）** | `dsh-bizsim-pack` 转型扩展宿主，新引擎做独立 DSH 插件包 | 宿主开放 `ctx.bizsim.registerMethod()`；前端声明 `bizsim.studio.lab` 槽位；引擎 #3–#5 与定制引擎各自打成 tarball 通过 `dsh plugin add` 安装；CLI 扫 `$DSH_PROFILE_DIR/package.json` 发现扩展 |
| **方案 C：DSH `ctx.ptcRuntime` 沙盒脚本 + `ctx.mcpManager` 外部计算器** | 借 DSH 重型计算能力把算账外包给 TS 沙盒或 Python MCP 服务 | 定制引擎写成沙盒 TS 脚本跑在 `ctx.ptcRuntime`，或接外部 Python/OR/蒙特卡洛 MCP 服务；`bizsim-pack` 只管治理外壳并记录签名计算回执 |
| **方案 D：三层混合架构（5 引擎单包内核 + 声明式 DSL 层 + DSH 伴生插件/槽位缝）** | 试图同时覆盖内置核心、零代码定制与外部代码插件三类人群 | Tier 1：5 引擎同构内嵌；Tier 2：案例快照 JSON 声明式引擎规范；Tier 3：立即开放 Cordis `ctx.bizsim` 外部注册 + 客户端 `bizsim.studio.lab` + CLI 动态包发现 |

---

## 2. 八维横向对比矩阵

| 维度 | 方案 A（含 JSON DSL） | 方案 B（多插件生态） | 方案 C（PTC/MCP 后端） | 方案 D（全三层混合） | **收敛方案 A+（红蓝收敛版）** |
|---|---|---|---|---|---|
| **DSH 原生契合度** | 高（宿主服务/Skill），客户端偏封闭 | 形式最插件化，但违背 `R-002` 单包交付 | 利用 `ptcRuntime`/`mcp`，但对抗客户端与 CLI 架构 | 高，但提前透支未验证的外部插件层 | **最高且克制**：用足 `ctx.bizsim`、Lead 专属静态 `sim-engines/SKILL.md`、`ctx.tools.include`（`bizsim_methods`）、`SlotFactory` 自定义子槽、`settings.section`、`tool.call.toolview` |
| **Host-CLI-Browser 三端一致性** | 内置 5 引擎 100%；JSON DSL 在边界校验失守 | **断裂**：`cli.mjs` 看不到 Cordis 内存；扫 profile 包破坏可移植性 | **彻底断裂**：CLI 离线不可重算，浏览器滑块无法跑 Node/Python | Tier 2/3 同时引入 A 和 B 的断裂面 | **100% 闭环**：5 大同构引擎在 Host、独立 `bsim` CLI、浏览器 `<16ms` 滑块共享同一零依赖纯 TS 内核 |
| **新增引擎 #3–#5 成本** | 中低（但 DSL 开发与测试负担极重） | 高（多包发版、跨包版本锁定、安装复杂） | 原型快，过 `CHARTER §3` 门禁成本极高 | 最高（3 套注册/兼容/测试矩阵） | **最低**：先封 10 处泄漏 + `method-kit.ts` + `chart-kit.tsx`，每引擎只写 1 内核 + 1 适配器 + 1 `ENGINE.md` + 1 精简 Lab |
| **未来易定制/可扩展性** | DSL 看似灵活，实则陷入 Greenspun 陷阱 | 适合有外部团队时，当下零外部消费者 | 易写一次性脚本，难审计难交付 | 表面全能，实则“样样半熟” | **清晰分层**：包内单目录四件套真开闭 + 行业参数模板（对接 `T-021`）+ 预留已狗食的 DSH 槽位，外部伴生包挂新触发器 `T-038` |
| **模型自动选型 & `R-015` 预算** | 若盲目注 `systemPrompt.section` 违背 `R-015` | 多包文案易冲突，难控目录字节 | 工具 schema 膨胀，易诱导模型瞎写公式 | 需同时教模型三层机制，认知负担重 | **最优**：显性引擎 ID + `ENGINE.md` frontmatter 单一事实源 + 按需 `bizsim_methods`/`bsim methods`，零触碰 `patchBytes` 红线并根治 `T-034` |
| **治理诚实度 (`R-032`/`R-033`/`egress`)** | **红灯**：JSON DSL 变相允许 LLM 自编公式自证 | **红灯**：CLI 动态 import 破坏保密案件 `egress` 与 `behaviorDigest` | **红灯**：外部回执可伪造/漂移，绕过 `egress.ts` | **双红灯**：同时继承 A 与 B 的安全/审计洞 | **金标准**：全封闭审计公式 + 显式会计守恒律（`EPSILON=0.01`）+ 严格单位/定义域拦截 + 零出网泄漏 |
| **中小老板沙盘说服力** | **弱**：统一 `DeclarativeLab` 退化为平庸灰表单 | UI 风格易割裂，缺插件时白屏 | **极弱**：无零延迟前端滑块交互 | 夹杂通用表单与外挂槽位，体验不稳 | **突破性**：共享零依赖 SVG 图表原语 + 5 套针对性业务视觉（瀑布图/队列回本线/压款堆叠带/断流谷底）+ 5 真实样例首屏一键挑衅试算 |
| **长期维护复杂度** | 高（自研 DSL 与历史方言兼容债） | 高（多 tarball 兼容矩阵与 9 接口 ABI） | 高（外部进程、依赖漂移、超时故障） | **极高（3× 矩阵爆炸）** | **可控**：单一发布单元 `packages/bizsim-pack`，零运行时 npm 依赖（`R-003`） |

---

## 3. 红队致命击杀清单（为什么 B、C、纯 A-DSL、全量 D 必须淘汰）

### 3.1 淘汰方案 C（`ctx.ptcRuntime` / `ctx.mcpManager` 做计算权威）—— 5 记绝杀
1. **摧毁 `bsim` 独立校验与可移植性（`CHARTER §2`、`R-021`）**：`bsim check --gate scenario` 在无宿主进程中独立复核计算结果；若改靠“签名回执”跳过重算，密钥在包内可被绕过、在 `$DSH_HOME` 则 `bsim export` 异机必废，外部 Python 版本漂移直接破坏确定性。
2. **打穿保密案件出网/子进程围栏（`R-029`、`src/hitl/egress.ts`）**：`egress.ts` 在 `restricted`/`secret` 案件严格限制 `SHELL_TOOLS` 与 `WEB_TOOLS`，但外部 HTTP/stdio MCP 与任意 PTC 脚本绕过此围栏，存在老板核心财务数据外泄风险。
3. **杀死浏览器 `<16ms` 交互滑块（`R-037`）**：驾驶舱滑块靠 `src/shared/` 零 Node 依赖在浏览器内存瞬时重算；PTC/MCP 无法在浏览器运行，要么退化为高延迟服务端请求，要么同一引擎用 Python 和 TS 写两遍。
4. **违背零依赖离线安装（`R-003`）与实验包禁令**：小老板 5 分钟装机不可能配 Python/MCP 守护进程；且 DSH 的 MCP 配置界面 `client-ui-connectors` 位于 `experimental/`，被 `checks/gates/host-boundary.ts` 明令禁止。
5. **正当保留窄定位**：MCP 仅适合作为**远期只读上游取数通道**（把抖店/美团/ERP 原始数据导进 `input/materials/` 进 Basis），绝不替代确定性 `bsim calc`。

### 3.2 淘汰方案 B（核心引擎拆成 `dsh-bizsim-engine-*` 伴生插件生态）—— 4 记绝杀
1. **Host-vs-CLI 脑裂崩溃**：`deep-tools.ts` 的 `bizsim_case`/`bizsim_project`/`bizsim_transition` 全部起子进程调 `scripts/bsim/cli.mjs`；`cli.mjs` 看不到 Cordis 内存里的 `ctx.bizsim.registerMethod()`，`bsim advance` / `bsim check` 直接在 `state-core.ts:398` 报 `unknown simulation method` 崩溃。
2. **CLI 扫 `$DSH_PROFILE_DIR` 动态 `import()` 引发安全与审计破洞**：`egress.ts` 豁免 `./bin/bsim` 的前提是它只跑闭集哈希代码；动态加载外部包既在保密案件引入任意代码执行风险，又让外部引擎改算法却**完全不改变 `state.json#agent_pack.behaviorDigest`**（违背 `R-011`），且离开该 profile 异机导出直接不可读（违背 `R-044`）。
3. **直接撞墙 `R-002` 与 `simple-reliable-control.md`**：在零外部第二消费者前提下把 5 个核心引擎拆成多个 tarball，会把中国小老板的“5 分钟单包安装”变成多包版本地狱（且 `plugin-market-bundle` 为禁止的实验包）。
4. **9 接口平台 ABI 过重**：一个能过全链路门禁的引擎不仅要算账，还要对接 `scenario-render`、`brief-crosscheck`、`panel-render`、`iteration-diff`、`gate-hints`、双语字典与 Studio 投影——过早冻结公开第三方 ABI 会把架构锁死。

### 3.3 砍掉方案 A/D 的 Tier-2（案例内 JSON 声明式公式图 DSL）—— 3 记绝杀
1. **摧毁 `R-032` 的认识论根基（LLM 自编公式自证）**：`bsim calc` 封闭公式库存在的唯一目的，就是防止模型自己编一条漏掉退货率或错除分母的公式还让门禁亮绿灯。一旦允许案例里自带 JSON 公式图并由 `bsim calc` 执行，门禁只能证明“错公式算对了数”，失去真伪校验价值。
2. **Greenspun 第十定律 + `R-033` 量纲崩塌**：真实中小生意的核心算法——`funnel-cohort` 的二维下三角留存卷积、`inventory-working-capital` 的 FIFO 账龄与提前期库存队列、`pricing-channel-mix` 的零和分流校验——都无法用简单无环 JSON 算式优雅表达。强行扩展会重造一门难调试、缺量纲守卫的影子语言（且触发 `T-034` 模型反复猜语法撞熔断器）。
3. **无真实人类作者**：国内中小老板和普通业务顾问不会手写 JSON AST 公式图；给零人类消费者维护一套永久向下兼容的 DSL 方言属于纯工程负债。

### 3.4 砍掉方案 D 的 Tier-3“过早外部加载器” & 方案 A 的“一刀切通用 `DeclarativeLab`”
- **外部 CLI 动态加载器**：当下外部第二消费者为 0，强建半残跨进程插件加载器直接违背 `openspec/policies/simple-reliable-control.md`。
- **一刀切通用 `DeclarativeLab`**：`cashflow-lab.tsx`（782 行）真正打动老板的是安全垫红带、现金断流谷底与「账面盈利但现金断链」高亮预警。把 5 个引擎压缩成一套千篇一律的通用滑块+KPI 表单，会亲手抹杀产品唯一的说服力，且任意 JSON 文本会破坏 `CHARTER §10` 双语词典键对齐门禁。

---

## 4. 红蓝交锋的 4 大关键分歧与收敛结论

| 分歧焦点 | 红队质疑 | 蓝队反击与强化 | **最终收敛方案（供 Review）** |
|---|---|---|---|
| **1. 引擎自说明如何兼顾“显性 ID + 类 SKILL frontmatter”与 `R-015` 字节硬限？** | 当前 `patchBytes` 仅剩 64 B、`skillCatalogBytes` 仅剩 347 B、`start/SKILL.md` 仅剩 30 B；直接挂 5 个独立 Skill 或灌入 `systemPrompt.section` 必破门禁 | 用 `ctx.skills.registerProvider` 从引擎注册表动态生成虚拟 Skill + 新增 `bizsim_methods` 只读工具，零重复文案且直接根治 `T-034` | **统一采用「单引擎一份显性 `ENGINE.md`（YAML frontmatter + 建模流程正文）」作为单一事实源**；在 DSH 暴露形态上列出 **S1（1 个聚合路由 Skill + `bizsim_methods` 按需读取，0 预算突破）vs S2（5 个独立虚拟 Skill，需微调描述或评审调高 `skillCatalogBytes`）** 交由人类 Review 定夺（详见 `engine-manifest-and-five-engines.md`） |
| **2. DSH 自定义客户端子槽 `bizsim.studio.lab` 是一期就用，还是全推迟？** | 外部伴生插件消费者目前为 0，不要造第三方客户端 SDK；且对抗审计证实双处重复声明 `children` 或在 root 态 `GuidePage` 渲染 `session` 子槽会直接抛 `SlotAssemblyError` | **5 个内置引擎本身就是 5 个真实消费者！** 改用 DSH 官方 `SlotFactory`（`'bizsim.studio.lab.host'`, `scope: 'root'`）唯一声明 `children: { 'bizsim.studio.lab': { kind: 'keyed', scope: 'root' } }`，零冲突复用 | **采纳“内部狗食 DSH `SlotFactory` 子槽，推迟外部动态 CLI 加载器”**：一期以单声明者 `SlotFactory` 替换硬编码 `STUDIO_LABS` 并经 `dsh-plugin-lifecycle.spec.ts` 实测；外部伴生插件生态正式登记为新触发器 `T-038` |
| **3. 5 个独立引擎会不会与 `multi-period-cashflow` 重叠，或卡住复合型生意？** | 电商往往同时有投流退货 + 备货压款 + 现金流谷底；若 5 引擎各自重写现金流会严重重复，单选也难覆盖复合场景 | 划清 5 条正交物理/会计主轴（禁止互抄），提取共享 `primitives.ts`；一个案件坚持**单一主引擎**保单写者与单账本，次要维度走 `analyst`/`critic` 辅视角或同工作区兄弟案（`T-006`） | **采纳“正交主轴 + 共享原语 + 主引擎/辅视角”**：短期严守单主引擎避免双账本脑裂；同时让 `funnel-cohort` 与 `inventory-working-capital` 的分期输出保持结构规整，为远期若真实 L4 案例证实刚需时桥接“复合现金流”留好代数接口 |
| **4. 通用 `DeclarativeLab` vs 独立定制 Lab 如何避免 5×800 行代码爆炸？** | 通用表单丢失业务说服力；手写 5 份 800 行 Lab 又会触发 `pnpm dup` 与维护灾难 | 抽离共享零依赖可视化原语套件 `chart-kit.tsx` + `StudioLabShell`（坐标轴/红线/瀑布图/堆叠带/滑块组/回对话草稿），每个引擎组合原语写出 ~200 行领域定制 Lab | **完全采纳“可组合视觉原语 + 领域精调薄 Lab”**：既保留每个引擎的杀手级视觉（毛利瀑布、真实 CAC 红线、压款堆叠带、断流谷底），又守住 `R-003`、`R-042` 与 `pnpm dup` |

---

## 5. 收敛后的最终推荐架构：**方案 A+（单包真开闭内核 + 显性 Frontmatter 自说明 + DSH 原生槽位狗食）**

一句话概括：**守住单包零依赖、全闭源公式审计与 Host-CLI-Browser 三端同构的硬核底线；用 DSH 最原生且不越界的能力（`ctx.bizsim`、`ctx.skills.registerProvider`、`ctx.tools.include`、`SlotCore` 自定义子槽、`settings.section`、`tool.call.toolview`）把 5 大中小老板推演引擎做成“显性 ID、自说明、可自动匹配、可预模拟改选、首屏可拉滑块验真”的开放封闭架构。**

### 明确拒绝建造清单（防范围蔓延）
- **拒绝**：在核心引擎中引入 `ctx.ptcRuntime` 或 `ctx.mcpManager` 替代确定性 `bsim calc`。
- **拒绝**：把核心 5 引擎拆分为多个 DSH 伴生 tarball 或在 `cli.mjs` 扫描 `$DSH_PROFILE_DIR` 动态 `import()` 外部包。
- **拒绝**：允许案例目录内自带任意可执行 JSON 公式图 DSL（防止 LLM 自编公式自证，守卫 `R-032`/`R-033`）。
- **拒绝**：用一套平庸通用 `DeclarativeLab` 取代领域针对性 SVG 视觉。
- **拒绝**：在 H0 一槌定死且永不可改引擎，或在每个常驻 `preset.patch.yml` / `systemPrompt.section` 塞长篇引擎文案（守卫 `R-015`）。
