---
topic: preventive-quality-foundations-and-borrowing
intent: 消化 DSH FAQ 29/30 的第一性原理，对照 ai_dsh_company 与 ai_dsh_deep_research 的实践成败，明确 ai_dsh_bsimulation 应借鉴什么、不该照搬什么
---

# 底座与跨仓借鉴：FAQ 29/30 与两兄弟仓给了我们什么

## 一、FAQ 29 与 FAQ 30 的第一性原理

本次研究的理论根基来自 DSH 消化专题的两篇底座材料：`deepseek-harness/_faq_on_digested/29_keyless-meaning-boundaries/` 与 `deepseek-harness/_faq_on_digested/30_schemastery-basics/`。它们不是“多写测试或换个 schema 库”的口号，而是把**缺陷为什么产生**与**绿灯到底证明什么**拆成两条硬公理。

### 1. 来自 FAQ 29（`keyless` 语义与证明边界）的四条硬边界

1. **`keyless` 的唯一判据是“是否向真实模型服务商发网络请求”，不是“是否在简化假环境里跑”**。`replay ⊂ keyless`：主力回放模式（`dsh-llm-replay` + `session-snapshot`）用当前工作区的真实 `dsh` profile、真实 Cordis Loader、真实上下文拼装与真实工具派发重演全链路，只替掉模型吐字那一格。
2. **静态读旧日志不是回放**。FAQ 29 `01-how-replay-works.md` 明确指出反模式：只把上次存下来的 `session.jsonl` 读出来做字段断言，哪怕今天改坏了插件加载、工具派发或提示词拼装，静态旧日志也不会红。
3. **同属 `keyless` 仍有五档证据强度**，低档绝不能背书高档结论：
   - 档 1：已入库录制会话回放（真 profile + 真请求头/sidecar + 真工具执行 + 独立 `workspace.expected/`）；
   - 档 2：本地 `refresh` 重算期望（改写期望必须逐行人工审 `git diff`，否则如 DSH `postmortem 0002` 会把 `UNKNOWN_TOOL` 刷成“新标准”）；
   - 档 3：包内局部挂载 `llm-replay` 的集成测试；
   - 档 4：脚本化 mock 服务端 / 无模型 Loader 冒烟 / `*-no-call` 哨兵假 Key；
   - 档 5：无会话往返的组装输出断言（只证外层壳，不证智能体循环）。
4. **`with-key` 与 `keyless` 永不互相替代**：*"A no-key test proves plumbing; only a with-key run proves the agent works against a real model."* 且外部效果必须由独立 `workspace.expected/`（不被 `record`/`refresh` 改写）读取磁盘核对，而不是信模型自述。

### 2. 来自 FAQ 30（Schemastery 与 DSH 质量实践）的六条设计纪律

FAQ 30 的真正精华不在 Schemastery API 本身，而在 `03-repo-quality-practices.md`、`04-assessing-quality-claims.md` 与 `05-practical-design-disciplines.md` 提炼的**防错设计律**：

| 纪律 | 核心法则 | 对应的经典反模式 |
|---|---|---|
| **D1 减事实先于加检查** | 先删除第二份事实源，再谈一致性校验（DSH `#4587` 删掉独立 Settings 文件，由插件 Config 统一拥有并投影） | 保留两份配置/规则/映射，再给它们写一个同步器或事后门禁 |
| **D2 正确性放必经路径** | 校验与提交放到拥有状态的公共操作中（DSH `#4579` 删掉外围 `volatile-hmr` 通知，收回 `Entry.update`） | “每新增一个调用者/命令/入口，作者都要记住手工补三步检查” |
| **D3 显式生命周期与失败态** | 写清值何时生效、进行中操作保不保旧值、以及失败后磁盘 / raw / 内存 / 实例各自是什么状态 | 只断言 `throws`，或捕获异常写日志就当恢复了状态；盲目建全局事务却背不动复杂度（DSH 非事务 Loader 撤回） |
| **D4 分离纯解析与副作用** | 区分 compare / preview / validate / commit 谁允许副作用；不要让 `validate` 静默改写输入 | 边扫描边修、校验带隐藏副作用、或用宽容解析器替代硬裁决 |
| **D5 显式声明能力上限** | 机器输出必须报告 limitation 与 unknown，不能让“生成了合法 JSON/空数组”冒充“足以判断” | 畸形/缺失输入静默降级为空列表，下游误判为“零错误/零节点” |
| **D6 真入口 + 可控并发 + 负控** | 经过真实发布入口（防 `postmortem 0001`：178 单测全绿 / 100% 覆盖仍漏 Loader 崩溃）；等待被观察状态而非 `sleep(100)`；用受控 Promise 主动安排交错并发；每条守卫必须见过目标回归变红 | 只测内部 helper、用 `setTimeout` 赌时序、只测 happy-path、或把“门禁/schema 全绿”等同于领域任务正确（`04` 明确反绝对化） |

FAQ 30 `05` 结尾留下了一把衡量任何预防方案是否真的有效的**唯一尺子**：

> **“这个方案让未来每次修改少维护了哪一份事实、少记住了哪一步，同时保住了哪些明确的行为？”**

如果一个方案只是新增了更多门禁、更多台账、更多提醒文档，却没有删掉事实副本或调用者义务，它就没有带来收敛。

---

## 二、两兄弟仓怎么落地，哪些值得借、哪些踩了坑

两兄弟仓（`ai_dsh_company` 与 `ai_dsh_deep_research`）在 `2026-11-20` 基于同一套 FAQ 做了深入研究与首批试点，它们走出了**两条互补且高度可对照的路线**：

| 维度 | `ai_dsh_company`（`quality-prevention`） | `ai_dsh_deep_research`（`preventive-quality`） | 对 `ai_dsh_bsimulation` 的启示 |
|---|---|---|---|
| **切入痛点** | C13–C17 跨轮补洞：同一 `content` 合同族从“存在→非空→schema→跨引用→双消费者同义”连补五轮 | 已有 D54/D55 类级守卫与资产账，新写的 `start-lock` 仍重犯活 owner 超龄被抢、双入口各自加锁；`plan-index` 与 `plan-gate` 双读漂移 | 本仓兼具两种病灶：既有跨轮相邻输入逃逸（`args`、`document`、`surface`），又有已有原语未覆盖新消费者（`cockpit` 绕开 `document.mjs` / `paths.mjs` / `ledger.mjs`） |
| **核心招式 1：测试资产升级** | 把具名 BUG 样本升级为**随成员增长的动态合同矩阵**（遍历真实盘面 + 注入未写死新成员 + 删/空/漏登记）+ **独立业务锚点** + **隔离分支负控与消费者接线负控** | 提炼可复用**行为性质 + 操作序列**（锁状态模型：活 owner 超龄、旧 release、写入失败）+ 隔离真进程双入口竞争 + 旁路负控 | **强烈借鉴**：本仓 `checks/mutants/run.mjs` 仍停在 2026-11-14 的 14 个静态点位，且全仓缺少“枚举全部命令/消费者并做接线负控”的动态矩阵 |
| **核心招式 2：生产源头预防** | ① `bootstrap` 用判别联合类型排除非法内部计划组合（已落地）；② 研究 `delivery-rules` **共享纯领域解码，失败政策留给各消费者**（不统一成同一个 error/fallback），配明确 go/no-go 实验 | 拆清 **D（共享单一严格节点表 decoder，删 gate 第二读；已落地）** 与 **P（生产期写入强制，未展开，先证无旁路才谈强制）**；明确区分“推荐路径”与“唯一写方” | **强烈借鉴 D/P 分离与“共享解码 + 各自失败政策”**：本仓 `src/cockpit/` 需要只读不崩，而 `src/lib/gates/` 需要 fail-closed；两者应共享解码事实，不强求统一报错策略 |
| **流程/文档做法** | 不建新门禁/新总账，只把“输入域/消费者/独立期望/删了哪项同步义务”折进既有方法；探索卡不再设“至少找 N 个 BUG”配额 | 试点 A（在 `guides/60` 与 review skill 增加有限准入）+ 试点 B（统一 `start-lock` supervisor）；**并用冷读盲评 A4 实测规则是否真管用** | **关键反面教训**：`ai_dsh_deep_research` 的 **A4 准入盲评失败了**（冷上下文未按预期命中封存项，出现标签泄露）！这直接证明：**只靠指南/Skill 里的文字准入规则极易失效，真正可靠的是把约束压进生产公共操作与自动发现的跨消费者测试** |
| **证据诚实度** | 区分旧 bug 回归 / 相邻输入逃逸 / 策略变化；不做无根据的“缺陷率下降”外推 | 明确列出 `NOT-RUN`（如沙箱 `ps` EPERM、负载过高未跑 `client-load`）；A4 失败不刷样本、不改 expected | 与本仓 `CHARTER.md` 和 `docs/evaluation.md` 高度同频，可直接沿用 |

---

## 三、本仓已有什么底座，还缺什么层？

对照 FAQ 29/30、两兄弟仓以及本仓 pinned `vendor/dsh`（`dsh-v0.2.1-rc.5`），先盘点**不要重复造轮子**的既有资产，再定位真实空白：

### 1. 本仓已经建好的底座（必须复用，不叠新层）

- **证据车道与门禁体系**：`CHARTER.md` §1–§13、`docs/testing.md` 四车道（`spec`/`e2e`/`entry`/`checks`）、`checks/test/suite-census.json`、`checks/verify/verify.mjs` 的 21 项仓库门禁、`pnpm backlog:prove-red` 可重跑反补丁红绿实验。
- **单一产物文法与写入/包含原语**：`packages/bizsim-pack/src/lib/document.mjs`（G1–G16、G21）、`packages/bizsim-pack/src/lib/md.mjs`、`packages/bizsim-pack/src/lib/paths.mjs`（G17–G18 `assertContainedPath`）、`packages/bizsim-pack/src/lib/write.mjs`（G19–G20 `writeAtomic`）、`checks/gates/document-only.mjs`（CHARTER §12 静态守卫）。
- **变异基线 runner**：`checks/mutants/run.mjs`（已支持 `--only`、配置校验与 clean-tree 恢复）。
- **组装面快照**：`snapshots/surface/assembled.json`（由 `checks/release/profile-smoke.mjs` 在真实 tarball 安装后记录 preset、skill 描述、client inject 与 `--dump-config` 组成，并在 `pack-install` 门禁校验）。
- **pinned `vendor/dsh` 测试底座**：`vendor/dsh/packages/test-support/README.md` 确认 pinned 版本已自带 `llm-replay`、`session-snapshot`、`loader-smoke`、`client-runtime`、`remote-mock`、`agent-loop-testkit`、`llm-mock-server`。

### 2. 对照 FAQ 29/30 暴露的真实空白

| 空白层 | 本仓当前状态（源码事实） | 与 FAQ 29/30 的差距 |
|---|---|---|
| **多消费者共享事实与必经路径** | 多个核心原语只收口了“事故发源地”，相邻消费者继续各自解析/各自校验/各自拷贝常量（详证见 `2026-11-21-bsim-recurrence-audit.md`） | 违背 D1（减事实先于加检查）与 D2（正确性放必经路径） |
| **随成员/入口增长的动态矩阵** | 大多数 bug 修复留下的是“一个具名反例 + 一条 `prove-red`”；`checks/mutants/run.mjs` 停在 2026-11-14 的 14 个静态点位，覆盖不到 2026-11-16..19 新增的 6 大缺陷家族 | 仅锁定“已见样本”，相邻输入轴与消费者接线退化无法自动报警 |
| **可控并发与异步状态机抽象** | 客户端 `src/client/store.mjs` 与 `src/client/settings.mjs` 各自手写 `fetch` / `seq` / `alive` / retry；`useProcess` 仍无序号守卫 | 违背 D2 与 D6（统一所有权 + 受控 Promise 交错测试） |
| **模型载体 ↔ 机器契约的派生闭环** | `presets/*/skills/*`、`scaffold/templates/*` 与 `src/lib/gates/*`、`src/lib/state.mjs` 靠事后正则抽查；`tests/evidence/recorded-turn.spec.mjs` 只静态读取旧 `snapshots/session/lead-short/session.v4.jsonl` | 命中 FAQ 29 反模式（静态读录像而非真跑 `llm-replay`）；模型可读契约与代码契约长期双写漂移 |
| **有界探索退出契约** | `_backlog/issues/2026-11-17-exploratory-tree-move.md` 持续滚动至 Round 36+（1860 行），缺固定范围/预算的“类级毕业并退出”机制 | 探索成为主质量来源而非有预算的新假设发现手段 |
