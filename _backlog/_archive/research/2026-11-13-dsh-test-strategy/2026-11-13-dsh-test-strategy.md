---
topic: dsh-test-strategy
intent: 把 DSH 的证据系统拆到可迁移的程度，用我方实测与 26 张 bug 卡定位差距，给出"该借/不该抄"与三波落地，回答"为什么我们总在调测试资产"
---

# DSH 测试策略对照：从"测试资产"到"证据系统"

> 基线：`vendor/dsh` `0.2.1-rc.5`（2026-11-13）；我方 HEAD + `runtime/reports/test/*`。每个数字的复算命令在 [census](2026-11-13-test-census.md)。
> 立场：DSH 的**规模**是它的成本结构决定的，不值得抄；它的**形状**是它的失败史决定的，值得抄。而在抄形状之前，得先承认一件事——我们的测试资产一半是设计的（证据等级、spec-trace、门禁负例），另一半是被一次次 bug 推着长出来的（客户端 harness、文本断言）。

## 0. 结论先行

1. DSH 的测试不是"更多测试"，是一套**证据系统**。分层的合法性来自"这个失败类只能在这一层看见"；绿色的合法性来自"跳过=红、缺 key=红、refresh 要人审、未覆盖行=死代码"。那份政策只有 55 行，只干一件事：keep a green suite meaningful。
2. 我们的资产在**数量**上不寒酸（153 文件 / 1,126 用例 / 41.2s），但在**形状**上缺三样：①没有"按失败类选证据"的决策表；②没有"组装后的产物"这一层证据（模型可见面全靠正则）；③客户端 26 张 bug 卡里 13 张落在 harness 结构上看不见的那一半。
3. 反复调测试资产的根因不是纪律差，是**三个结构耦合**：断言绑在文案上（grep 口径 80/153 个文件读产品源做正则）、客户端 harness 随 bug 长大（inert → live → 统一）、成本不可见（一个 41s 混合池，`lib/` 里 24/60 个文件在起子进程）。结构不换，调整就不会停。
4. 该借的顺序按性价比，不按 DSH 的篇幅：**证据车道 + 政策页 + 跳过即红**（便宜、当天见效）→ **客户端真入口车道**（对准 13 个 bug）→ **模型可见面快照**（对准 80 个文本断言文件）→ **逐文件执行下限**（长期正确，但必须先有车道，否则一次红 83 个文件）→ **bug→守卫回路**。
5. 不该抄的同样重要：vitest 迁移、250 个快照场景、一次性 per-file 100%、18 个门聚合、with-key 当必需门。比例（DSH 95.7% 用例在 unit）是三条规则的**结果**，照抄比例只会得到最坏组合——贵的没少，便宜的不宽。

## 1. DSH 的骨架：五条 + 成本政策 + 决策程序

### 1.1 绿的意义来自证据链，不来自测试数量

[docs/testing.md](../../../../vendor/dsh/docs/testing.md) 开篇："the rules that keep a green suite meaningful." 落成四处机制：

- CI 的 `all-checks-passed` 把 `skipped` 与 `failure`/`cancelled` 一起判红——"没跑"不算"过了"。
- with-key e2e 缺 secret 时 preflight **硬失败**，不是静默跳过；原文："Self-skip keeps secretless CI and keyless contributors unblocked; **it is not a cost signal**."
- 快照 CI 钉 `DSH_SNAPSHOT=replay`：PR 只能证明"当前代码仍等于已提交的期望"，不能生产新期望；每个 diff 人工 review。
- 未覆盖行是**死代码探测器**："An uncovered line is often dead code the gate flags for deletion, not a missing test to bolt on."

这四条合起来回答的是一个我们没系统回答的问题：**绿了，凭什么算数？**

### 1.2 分层按"失败类能见度"选，按"入口真实性"排

七层不是金字塔。DSH 文档里几乎不出现 integration test，它被拆成三种入口真实性递增的证据：REAL composition（真 Loader 读 test-only `cordis.yml`）、profile 级集成、built smoke（built `lib/` + plain node）。每一级只买"低一级结构上看不见"的失败类。

95.7% 的用例落在 unit，不是审美选择，是三条规则推出来的结果：per-file 100% 把每一行逼进 unit；"模型/协议/人可见变更同 PR 加强制快照"把组装逼进 snapshot；"product-visible 插件必须有非 unit 证据"把加载路径逼进 Loader/built 冒烟。

### 1.3 空间机械穷尽

一个测试文件属于哪一层，由**后缀 + 目录唯一决定**；8 份运行配置各自认领、include/exclude 互斥。共享 fixture 刻意放在 include 之外（例如 [tool-fs 的 harness](../../../../vendor/dsh/packages/fs/tool-fs/tests/harness.ts)：import 它不会重复注册别人的 `describe`）。豁免必须逐条、带理由、带移除条件。没有"谁都能跑"的中间地带，所以"有一份测试没人跑"很难发生。

命名是同一件事的另一个面：文件名决定层与所有权——`*.e2e.ts` 不进 unit，各包的共享 harness（`harness.ts`）不被任何 include 选中；用例标题是**行为命题、现在时、不用 "should"**（`describe('disposal leaves the two-state status contract balanced')`）；期望文件的命名也被单独的门守护——`expected-filenames` 禁止 `golden`，强制 `expected`。DSH 把"名字"当契约用：读到名字就知道它属于哪条车道、谁维护、能不能当证据。

### 1.4 真实入口是脊柱

unit（真依赖，只 mock 模型/网络/时钟）→ REAL composition → built artifact → shipped profile + 一个 prompt。这条脊柱的学费是 [postmortem 0001](../../../../vendor/dsh/docs/postmortem/0001-acp-default-export-drops-inject.md)：178 个绿测试 + 100% 行覆盖，ACP 在真编辑器连上的瞬间崩——因为所有测试都从"手搭的插件对象"进入，从不经过 Loader 的 `unwrapExports`，也从不经过真实的 fiber 拓扑。原话："Coverage proves lines *ran*; it says nothing about whether the feature works *the way it ships*."

### 1.5 漏一次，长一条规则

postmortem → 政策一行 + 一条守卫测试 + 包级常驻条令。0001 同时滋养了政策（"test the real entry path"）、[packages/AGENTS.md](../../../../vendor/dsh/packages/AGENTS.md)（plugin exports 形态、`ctx.get`）和 45 个 spec 里的导出守卫。政策只有 55 行，因为**每一行都是一道疤**，理由写在 54 篇 note 里，不占政策的行数。

### 1.6 一条成本政策

- 真实推理在这里便宜（厂商把成本内部化），所以 e2e 不按 token 削减，而按"可信事件 + 独立 workflow + preflight"隔离。
- 手动 lane（`.perf` / `.stress`）显式命名、绝不进 required。
- 本地不默认全量：[dsh-pre-push-checks](../../../../vendor/dsh/.agents/skills/dsh-pre-push-checks/SKILL.md) 让每个 diff 选**最窄**的证据；穷尽覆盖与平台矩阵归 CI。

### 1.7 决策程序（本专题对 DSH 实践的提炼，不是它的成文文件）

五步：**分类**（这次改动可能破坏哪一类：schema / prompt / loader / persistence / browser / perf…）→ **选层**（能看见该失败类的**最便宜**一层；"最便宜"不等于"最低"）→ **证明会红**（引入目标回归，看证据变红，再恢复）→ **验证世界**（断言外部文件/日志/持久状态，而不是被测者的自报）→ **判够并记账**（七问 + PR 账本，缺的显式登记为"未覆盖"）。

七问的骨架：会红吗；来自真实入口吗；验的是世界吗；模型/协议/人可见输出被钉住了吗；在该类变更的最低层吗；跳过时是可见空缺吗；并发/平台/teardown 下可重复吗。账本里最重要的一行不是"我测了什么"，是**"显式未覆盖：哪一类、为什么现在不做、留下什么"**——它把漏从作者脑子里的空白变成登记过的缺口。

一句话：DSH 把"该测什么"变成"这次改动可能破坏哪个失败类，哪一层是能看见它的最便宜的一层"，再把"够了没有"变成七问和一份账本。

## 2. 差距表（每条带实测）

| # | 维度 | DSH | 我们（实测） | 后果 |
|---|---|---|---|---|
| 1 | 分层机制 | 后缀→8 份配置→8 条车道，互斥穷尽；共享 fixture 在 include 之外 | 目录分**关切**（lib/contracts/cli/checks/installation），一个 glob 一条 41.2s 命令；`lib/` 里 24/60 文件起子进程（其中 21 个被 README 清单 + 契约测试锁住），`contracts/` 0/20 | 改一个库测试要等全池；慢车道没有独立预算；成本增长不可见 |
| 2 | 执行下限 | per-file **100%** 绝对地板 + 逐条豁免；未覆盖=死代码 | 总分支地板 85.5 + 83 个 known 文件"有 lcov 记录即可" + 新文件 90/85；client 6,240 行（产品 35%）不插桩、也不过形状门 | known 文件可静默烂到任意低；产品三分之一既无形状门也无覆盖门 |
| 3 | 入口真实性 | unit→REAL composition→built→shipped profile smoke；手搭 `ctx.plugin` 明文不算证据 | `pack-install`（真 tarball→真 profile `--dump-config`）很强；`dom-smoke` 只在 PR，两个文档之一是真 React 挂载；客户端 6 个契约套件用 `new Function` + 自造 React 运行时 | postmortem 0001 的同类风险仍在：手搭挂载全绿，真实加载路径无人证明 |
| 4 | 组装产物 | 250 个 recorded-session 场景，强制同 PR；prompt/schema 由 sidecar 钉住 | **0 个**；53 个模型可见 md/yml 由 80 个测试文件的正则钉住 | 提示词/skill 一变就要改测试；没有"模型到底看到了什么"的可评审 diff |
| 5 | 防漏面 | M1 空间 / M2 执行 / M3 变更类 / M4 真入口 / M5 验世界 / M6 跳过可见 / M7 复盘 | M3/M5 强（负例、vacuity、closeout、CLI 层验世界）；M1 半（防孤儿不防错层）；M2 弱（总地板）；M4 半；M6 弱（无"skip 即红"门）；M7 缺（三个复发） | 漏法从最薄的那一面穿过去，而且不会留下新守卫 |
| 6 | 可靠性 | 131 行纪律 + 单向归因："单跑才绿 = spec 缺陷" | 每文件 hermetic home（刚落地，122–157s→32–39s）+ 6 处固定 sleep；无归因规则 | flaky 的默认解释是"CI 慢"，不是"spec 缺陷" |
| 7 | 证据选择 | pre-push skill 按面选最窄证据，禁止复跑已过检查 | 本地门分 tier，但测试只有一个全量入口；commit 不跑测试，push 跑全部 41s | 两头都不对：要么零测试证据，要么全量 |
| 8 | 测试代码自身 | 测试全量过 tsc + 全仓 lint + 克隆门**显式**忽略 tests | 测试不过 tsc、仓库无 lint；两套客户端 harness 并存 | helper 漂移、死代码无人拦 |
| 9 | 政策载体 | 55 行政策 + note 讲理由 + skill 讲操作 + postmortem 讲事故 | evaluation（验收面）+ tests/README（操作+成本+覆盖）+ CHARTER + dev-loop 四处分写，**缺一张"变更类→最低证据"表** | 每次选证据靠临场判断，"加个测试"成了默认动作 |
| 10 | 学习回路 | postmortem → 政策 + 守卫 + 包条令 | bug 卡有根因/修好判据，**没有"哪条检查本该红"**；research 有复盘但不落到卡的结构 | 三个复发（doctor skill-root / init 前校验 / 覆盖率口径，见 census §5） |

### 2.1 两个词表的错位

我们有一套成本分类 U/I/C/D/E（unit <50ms、integration <500ms、process <3s、entry <60s、release 分钟级），它是**"多贵"**的词表。DSH 的七层是**"能看见什么"**的词表。两者正交：

- 便宜且入口真：对一个真状态机的纯函数测试——U 类，但它是确定性证据。
- 昂贵且入口假：用假 app 跑的浏览器测试——D 类的成本，`accepted-contract` 的价值。

我们的目录（lib/contracts/cli/checks/installation）编码的是第三种东西：**关切**。所以同一份资产会同时被"按关切找"和"按成本算"两套读法撕扯，而真正决定证据价值的那根轴——入口真实性——既不在目录里，也不在命令里。车道文法应该编码 **成本 × 入口**：`*.spec.mjs`（进程内）、`*.e2e.mjs`（起产品进程）、`*.entry.mjs`（真浏览器 / 真 profile / 真 tarball）。

### 2.2 手段对照：DSH 有的工具/手法，我们有没有对位

| 手段 | DSH | 我们 | 判断 |
|---|---|---|---|
| 脚本化模型 | `MockAdapter` / `RecordingAdapter`（真 adapter 子类，记录请求） | 无对位：模型在外部，我们只伪造宿主（`tests/helpers/fake-dsh.mjs`） | 现状合理，但模型可见面因此没有证据 |
| 故障注入服务器 | `llm-mock-server`（连接重置/断流/限流/坏 JSON/慢成功，带种子） | 无：失败路径靠测试里临时 stub 抛错 | 缺"恢复策略"这一类证据 |
| Loader 冒烟 | `runLoaderSmoke` 双模式（src / built `lib/`）子进程 | `pack-install` 从真 tarball 起真 profile；`probes/session/preset-mount-probe.mjs` | 有，但不在测试车道里，且无 src/built 双模式 |
| 录制回放 | `llm-replay` + `session-snapshot`（250 场景） | 无；公共包 `@deepseek-ai/dsh-llm-replay` 可引 | 最大的证据缺口 |
| 客户端测试台 | `client-runtime`（jsdom slot 档 / 整体 boot 档） | 两套自造 React 运行时（最近刚统一） | 缺"真 host 挂载"档 |
| 期望输出 | `tests/expected/` + 快照 sidecar | 无独立期望层；正则即期望 | 缺可评审的 diff |
| 性能门 | benchmark + 预算校准测试（预算数字自己有测试） | 无 | 现在不需要；但"慢"没有门 |
| 静态门 | 46 个 `verify-*.ts` + doc-sync 文档门家族 | 17 个 `checks/` 门 | 同源，规模小一号 |
| 命名门 | `expected-filenames` 禁 `golden` | 无 | 10 行可补 |
| 平台矩阵 | Windows/Wine/sandbox 矩阵，自跳过即失败 | ubuntu+macOS keyless；windows canary 非阻断 | 规模不同，暂不抄 |

## 3. 为什么老是调测试资产

### 3.1 断言绑在文案上，不是行为上

按 grep 口径，80/153 个测试文件读产品源、preset 或 scaffold，再做文本断言（`grep -rl "src/client\|src/lib\|presets/\|scaffold/\|SKILL.md" tests`，代理指标，含少量注释/常量命中）；全仓 1,168 条 `assert.match`。而模型可见面有 53 个 md/yml、0 个组装快照。

于是：改一句 SKILL.md、加一行 `inject`、改一个 tab 标题，都要动测试。这不是"测试脆弱"，是**测试测错了对象**——它测的是文本，不是"模型/用户到底看到什么"。DSH 把稳定文本 pin 进快照 sidecar（system prompt / tool schema 各一个 owner），让文本变化变成一次可评审的 diff，而不是散在 20 个正则里。

### 3.2 客户端 harness 随 bug 长大

[tests/helpers/client-bundle.mjs](../../../../tests/helpers/client-bundle.mjs) 里那个 `hookedReact`，注释就是它的边界："state keeps its initial value, **effects never run**"。客户端 `parts/` 有 26 个 `useState`、22 个 `useEffect`——这 22 个 effect 行为在那套 harness 下**结构上不可达**。

11-12/13 那波 13 个客户端 bug（31-settings-store 的 5 轮连环、bind 失败、owner guard、入口文案）全部落在 effect/timer/store 路径上。修 bug 时补了 `hooksRuntime`（effects 真跑、依赖比较、settle 循环），代价是 6 处真 sleep；最近一次提交（`e55c5f6`）又把两套统一成 `client-bundle.mjs`。

**这是典型的"用测试资产追 bug"**：每一轮都让 harness 更像 React 一点，但从没先回答"客户端哪一层必须被证明、用哪个入口证明"。DSH 有三级答案：组件 spec（jsdom，真 props）→ REAL composition（真 host）→ web snapshot（真浏览器，必经门）。我们只有第一级和半个第二级。

### 3.3 门禁与流程耦合

`openspec-flow.test.mjs` 自建立起被改过 12 次；最近三次（`9968ef4`、`bfaabc3`、`f96c613`）全部跟着流程变更走：landing-semantics、observable-done、closeout-evidence。这本身健康（测试描述行为），但它说明**验收模型还在动**：规则还在长，测试资产只能跟着长。DSH 把这类变化收敛到 55 行政策 + note：政策不轻易动，动一次就带一条守卫。

### 3.4 成本不可见

一个 41.2s 的混合池：最贵 10 个文件占 52% 的工作量；`lib/` 里 24 个文件起子进程；最贵单例 6.65s。没有车道就没有预算，没有预算就没有"这次改动该跑哪几条"的选择。于是所有调整都发生在同一个池子里：加文件、改断言、放宽地板——**能调的是资产，不是形状**。

### 3.5 从提交信息读出的模式：好实践被逐个"围栏化"

先把"返工"量出来：最近 60 个提交里，19 个碰产品代码，其中 **14 个（74%）同时改测试**；另有 **15 个（25%）只改测试或门禁**，一行产品代码都没动。改动带着测试走是健康的一半；四分之一个提交是纯资产工，才是"老要调整测试资产"的数字。

再看这些提交的动词，几乎是同一个：

- `e55c5f6` "Land the **test-asset fence**: hermetic test home and one client harness"
- `f96c613` "Land the **closeout evidence gate** and the **vacuity rule**"
- `70df8af` "Land the **real entry probe** and close unrun-proof-closeout"
- `9968ef4` "Land **observable-done**: the change shape now asks where it was seen"
- `bfaabc3` "Land **landing-semantics**: landing is an outcome, not a gate state"
- `3669ffb` "Fix ten exploratory findings and land the **binding ownership guard**"

每一条单看都对：都是从一个真实缺陷里提炼出的证据规则，而且都带了门。合起来却是一个"围栏"模式——**围栏建在上一个 bug 落下的地方，不是建在失败类分布的地方**。所以下一只 bug 总能落在所有围栏之外，然后再立一道。这不是吸收 practice 不够，是吸收的**顺序**错了：先有孤立围栏，后想总体形状。

DSH 的 M7 之所以有效，不是因为它"复盘"，是因为它规定复盘必须同时产出三样：政策一行、守卫一条、**以及这条守卫属于哪个面**——所以下一次复盘能看见上一次的围栏，而不是从头再立。

一句话诊断：我们优化的是"测试文件"，DSH 优化的是"证据的形状"。文件可以无限长，形状只有一个。

## 4. 我们比 DSH 更该保留的六样

不要在一场"向 DSH 学习"的运动里，把自己已经做对的东西拆了：

1. **[docs/spec-trace.md](../../../../docs/spec-trace.md)**：176 条 requirement 1:1 对到一条具名测试，且由 `spec-trace.spec.mjs` 守。DSH 没有这张表（它靠政策 + 快照 + 评审）。这是独有的"需求→证据"骨架；应该保留，并让它指向**车道**而不只是文件。
2. **`accepted-contract consistency` 这个中间证据等级**（[evaluation.md](../../../../docs/evaluation.md)）。DSH 对"手搭挂载"是一票否决；我们用三个等级把"证明了契约"和"证明了入口"分开，更诚实。保留它，但要用真入口把 `ui` 面的等级顶上去。
3. **Delivery Record 的 `未执行的检查` + closeout 门**：归档门拒绝"点名自己未跑任务"的 change，vacuity 规则拒绝空输入。这是把"skipped=失败"下沉到单个 change 的粒度。
4. **每文件 hermetic home**（[checks/test/preload.mjs](../../../../checks/test/preload.mjs)）：每个测试文件一个空 temp `DSH_HOME`，把"读到开发者 home"变成一条会红的守卫。与 DSH 的 "own each acquired resource" 同源，刚用 122–157s→32–39s 证明了价值。
5. **keyless 必需 + controlled observation 显式标注**：我们不是模型厂，没有"推理便宜"的前提；把真模型回合标成受控观察、不冒充门，是对的。with-key 政策不能照搬。
6. **一张已经真实维护的成本地图**：`tests/lib/README.md` 的 "Suites that drive the CLI" 列了 21 个直接起进程的套件，并由 `doc-structure.spec.mjs` 与源码逐条对齐（多一个少一个都红）。绝大多数仓库连"哪些测试贵"都不知道；我们知道了，只是还没把它变成开关。L1 不是从零建车道，是把这张表提升成机制。

另外，1,119 条用例标题里 **0 条 "should"**，全是行为命题——DSH 的命名纪律我们已经做到了；把它写进政策页固定下来即可，不需要重建。

## 5. 该借的（按性价比，不按 DSH 的篇幅）

| # | 借什么 | DSH 锚点 | 我们的最小形态 | 成本 | 会红的验收 |
|---|---|---|---|---|---|
| L1 | 证据车道 | 后缀→配置→车道；M1 | 三个后缀 + 独立命令 + discovery 门 | 0.5–1 天 | 错车道 / 未命中车道 → 红 |
| L2 | 政策页（一张表） | 55 行政策 + 05 的分类表 | 变更类→最低证据→组装证据，≤80 行 | 0.5 天 | 文档契约门 + 能据此选证据 |
| L3 | 跳过即红 + 车道计时 | `all-checks-passed` 判 skipped | junit → required lane `skipped>0` 红 | 1 小时 | 加一个 `test.skip` → 红 |
| L4 | 客户端真入口 + 导出守卫 | REAL composition + web snapshot | dom-smoke 提升为必需 + 四 tab + `'default' in` 往返 | 1–2 天 | 删 `inject` / 加 default export → 红 |
| L5 | 模型可见面快照 | recorded-session + sidecar | 真 profile 导出 roster/tools/skills | 1–2 天 | 改一句 description → 出 diff |
| L6 | 逐文件执行下限 | per-file 100% + 豁免账本 | 具名未覆盖行 + `TODO(owner)` 移除条件 | 2–3 天 | 删一个分支测试 → 该文件红 |
| L7 | bug→守卫回路 | postmortem → 政策 + 守卫 | 卡字段 + 门禁校验非空 | 0.5 天 | 缺字段 → 红 |
| L8 | 可靠性五条 | 131 行纪律 | 政策一段 + 6 处 sleep 改等待 | 0.5 天 | 缩到 20ms 仍绿 |

### L1 证据车道

- **机制**：DSH 的"空间完备"不靠自觉，靠文法。我们的目录已经分了关切，`tests/lib/README.md` 也已经有被门禁锁住的成本清单——但命令还是只有一个 glob，所以"知道哪些贵"没有变成"能只跑便宜的"。
- **最小形态**（2026-11-13 定稿，D129）：`*.spec.mjs`（进程内）、`*.e2e.mjs`（起子进程）、`*.entry.mjs`（真浏览器 / 真 tarball / 真 profile）；`tests/checks/*.test.mjs` 保持开发门车道。四条命令：`test:spec` / `test:e2e` / `test:entry` / `test:checks`，`pnpm test` 仍跑全部。把 [suite-discovery.test.mjs](../../../../tests/checks/suite-discovery.test.mjs) 从"每个文件被某个 glob 覆盖"升级为"**恰好命中一条车道**"；顺带一条 10 行的命名门（`golden` → 红，`expected` 才对）。
- **验收与反例**：把 `did-settlement.e2e.mjs` 改名 `*.spec.mjs` 后 `pnpm test:spec` 拒绝它（spec 车道起进程）；把一条 e2e 文件放回 spec 车道，discovery 门红。反例：只改名、不给独立命令与预算——形同虚设。

### L2 政策页

- **机制**：DSH 的政策-命令-理由各有一个家；05 的"变更分类表"是本专题的提炼，但那正是我们缺的那张表。
- **最小形态**：新建一页测试政策（路径待定，倾向 `docs/` 下的独立页）≤80 行，核心是一张表：变更类（纯逻辑/状态机、门禁判据、CLI 命令面、客户端 UI、preset/skill/scaffold、pack/安装/发布、文档/模板、工具自身）→ 最低证据 → 组装证据 → 反例。四条纪律（真实入口、验证世界、证明会红、跳过可见）各一句，其余全部链接。
- **验收与反例**：删掉 tests/README 里重复的段落，链接仍通；一个只读政策页的 agent 能选出证据。反例：写成第二本手册。

### L3 跳过即红 + 车道计时

- **机制**：DSH 的 `all-checks-passed` 把 skipped 判红；观察性门用 `allowFailure` 显式标出，而不是让跳过混进绿。
- **最小形态**：`posttest` 读 junit，required lane 里 `skipped > 0` 直接红，并打印每条车道的 wall。当前实测 0 skipped，所以门是绿的——它的价值在于"构造一个 skip 会红"。
- **验收与反例**：在一条 unit 测试里加 `test.skip` → `pnpm test` 红；删掉恢复绿。反例：维护一张无理由、无移除条件的"允许 skip 清单"。

### L4 客户端真入口车道

- **机制**：postmortem 0001 的教训——手搭的挂载路径全绿，真实加载路径无人证明；"a guard only guards if the regression fails it"。
- **最小形态**：把 [probes/e2e/dom-replay.mjs](../../../../probes/e2e/dom-replay.mjs) 从"PR 上的可选探针"提升为 required 车道的 `*.entry.test.mjs`，覆盖四个 tab 首屏 + 设置入口改值后的文案 + 一个错误态；真 bundle、真 React、真 host。假运行时契约套件保留为 `accepted-contract consistency`，不再冒充 `ui` 面的证明。
- **验收与反例**：删掉 `inject` 数组里的一项 → entry 车道红；同一文案的 zh/en 两脸各断言一次，只改一侧 → 红。反例：用 jsdom + 假 React 代替，等于今天。
- **同卡附一条 10 行的导出形态守卫**（postmortem 0001 的最小投影）：客户端的真实挂载路径是 `bootClient` → `ctx.plugin(Loader)` → 每个 manifest row 一次 `loader.create`（`vendor/dsh/packages/client/web/src/boot-client.ts:36`），而 Loader 的 `unwrapExports` 优先取 `.default`（`vendor/dsh/vendor/loader/src/index.ts:201`）。我们测试里的假 loader 只调 `factory`、从不 unwrap——所以 `client.js` 里只要出现一个 `export default`，生产的 `inject` 会被丢掉，而 5 个契约套件 + 1 个 harness 自测仍然全绿。守卫：`expect('default' in exported).toBe(false)` + 用真 `Loader.prototype.unwrapExports` 做一次往返（`@deepseek-ai/cordis-plugin-loader` 是 workspace 包，加一条 devDependency 即可）。验收：把 `export default apply` 加进 bundle → 守卫红，且 `dom-smoke` 也红（真 Loader 丢掉 `inject`，条目 pending）。

### L5 模型可见面快照

- **机制**：DSH 的强制快照不是"多一个测试"，是"组装后的产物必须可评审"（"package, e2e, mock-only, and rationale evidence does not replace the assembled transcript"）。
- **最小形态**：`pnpm surface:record` 启动真实 profile（keyless：`--dump-config` + skill root 列表），导出 preset roster、每个 role 的 tool faces（`request/header.tools`）、skill 目录与 description、scaffold AGENTS 的 hash → `snapshots/surface/*.json`；`pnpm surface:check` 比对，refresh 出 diff 人审。
- **验收与反例**：改一句 skill description → diff 出现；去掉某个 preset 的 `inject` → diff 出现。反例：用正则断言同一份文本——那就是今天的做法，只是换了文件名。

### L6 逐文件执行下限

- **机制**：per-file 100% 的意图是"未执行的行必须可见"（测试或具名豁免），不是"补测试"。注意 DSH 的做法是**绝对值**，不是"和上一轮比"——[coverage-gate.mjs](../../../../checks/quality/coverage-gate.mjs) 顶部注释说得很清楚：per-file 的**增量比较**因为 ±1–12pp 抖动被删掉了。删掉的是 ratchet，不是 per-file 本身。
- **最小形态**：对 `packages/bizsim-pack/src/**` 与 `scripts/bsim/**` 开 per-file 地板；known 列表从"有记录即可"改成"逐文件具名未覆盖行 + `TODO(owner)` 移除条件"；client 显式豁免并写明移除条件（进入 entry 车道，或迁移为可插桩模块），而不是静默排除。
- **验收与反例**：删掉 `posture.mjs` 一个分支的测试 → 该文件红，而不是总分支掉 0.1pp。反例：直接全仓 100% → 83 个文件同时红，门会被关掉。

### L7 bug→守卫回路

- **机制**：DSH 的 M7——每次真实漏测都换来一条新守卫，否则同类漏会复发。census §5 的三个复发就是缺这条回路的直接证据。
- **最小形态**：bug 模板加 `## 本该红的检查`；`修好判据` 加一行"永久回归资产（文件 + 用例名）"；openspec 门对 P0/P1 的 bug 卡校验两字段非空。这是把 [why-bugs-escape](../2026-11-13-why-bugs-escape/README.md) 的"空格"结论变成可执行的门，而不是再写一段提醒。
- **验收与反例**：拿一张已归档卡补字段，门红/绿各一次；三个复发面各补一条回归。反例：字段写成作文——需要评审抽样（例如每季抽 3 张复核）。

### L8 可靠性五条

- **机制**：DSH 的 131 行纪律压成五条：资源拥有到 teardown；单跑才绿 = spec 缺陷；只在外部边界 retry；按状态同步，不 sleep；超时预算是车道的预算。
- **最小形态**：政策一段；6 处固定 sleep 改为等 promise/事件（`settle()` 已存在）；"新增测试不得引入新的固定 sleep"作为评审项，先不做成门（门会被绕过）。
- **验收与反例**：把 650ms 改成 20ms 测试仍绿。反例：把"禁止 sleep"做成风格门，作者会用别的等待方式绕过。

### L9（可选，后置）recorded-turn replay

`@deepseek-ai/dsh-llm-replay` 是 DSH 的公共包（vendor 里 `0.2.1-rc.5`），可以挂进 test home，录一次真回合（有 key 时），replay 进 keyless 车道，钉住模型可见请求与持久化事件。它是 L5 的下一步，不是第一步：没有评审仪式就先做快照，等于给"refresh 即通过"铺路。

## 6. 不该抄的

1. **迁移到 vitest**：已经在 `node:test` 上跑 1,126 个用例，迁移只换来工具链风险。借"后缀即层"的概念，不借工具。
2. **250 个录制场景 / 1,675 个文件**：那是 343 个包、七个协议面的规模产物；我们一个面都还不完整，先做 1 个 assembled surface。
3. **一次性 per-file 100% 全仓**：83 个 known 文件会同时红，门会被关掉。先"新增/触碰 100%"，再逐个收。
4. **18 个门聚合 / 分区覆盖 / 自托管 runner / Wine**：我们的 CI 是 1 个 workflow、4 个 job，成本结构完全不同。
5. **with-key e2e 当必需门**：没有 key 政策；保持 controlled observation + 显式标注。
6. **把 postmortem 目录当第四种生命周期目录**：AGENTS 明说不要 notes 层；用 bug 卡字段 + research 材料承载。
7. **比例目标**（"unit 要占 95%"）：比例是规则的结果。照抄比例会得到最坏组合——贵的没少，便宜的不宽。

## 7. 分阶段落地（三波候选卡）

| 波次 | 卡 | owner 面 | 依赖 | 验收（会红） | 反例 |
|---|---|---|---|---|---|
| 1 形状 | `test-lane-grammar` | `package.json` + `tests/` + suite-discovery | — | 错车道/未命中 → 红 | 只改名 |
| 1 形状 | `test-policy-page` | `docs/` | — | 链接与去重检查 | 第二本手册 |
| 1 形状 | `test-skip-is-red` | `checks/` + junit | L1（车道名） | 加 `test.skip` → 红 | 无理由的 skip 白名单 |
| 2 证据 | `client-entry-lane` | `probes/e2e/dom-replay` + CI | L1, L3 | 删 `inject` → 红 | jsdom 假 React |
| 2 证据 | `model-visible-surface-snapshot` | presets/skills + `snapshots/` | L1 | 改 description → 出 diff | 正则换皮 |
| 3 下限与回路 | `product-file-floor` | `checks/quality/` | L1（按车道设预算） | 单文件分支缺失 → 红 | 全仓 100% |
| 3 下限与回路 | `bug-guard-loop` | `_backlog` 模板 + openspec 门 | — | 缺字段 → 红 | 字段写成作文 |
| 3 下限与回路 | `test-reliability-rules` | 政策页 + 6 处 sleep | L2 | 缩到 20ms 仍绿 | 风格门 |

顺序理由：L1/L2/L3 不改产品代码、当天见效，且是后面所有东西的地基（车道是证据的容器，政策是选择的依据，skip 可见是"绿算数"的前提）；L4/L5 对准两个最大的返工源；L6 长期最正确，但必须先有车道，否则一次性红一片；L7 独立，越早越好，因为它决定下一波由真实漏检驱动，而不是由品味驱动。

## 8. 代价与可证伪点

**代价**：

- L1 是一次 153 文件的机械改名，会产生一个大 diff。建议一次性 `git mv` + 门禁，不混行为改动。
- L4 让每个 PR 多一个 Chrome 车道（dom-smoke 现在已在 PR 上跑，成本已知，不是新增基础设施）。
- L5 会把"改文案"变成"必须 refresh 并人审 diff"，短期更慢；长期它是唯一能止住文本返工的机制。
- L6 首次会红一片，必须允许"具名豁免 + `TODO(owner)`"，否则团队会关掉门——这正是 DSH 的豁免账本存在的原因。

**可证伪（四条里，前两条不用写完代码就能验）**：

1. 如果 L1 之后，一次典型改动的本地证据时间没有下降（今天 commit 只跑 verify:fast、push 跑全量 41s），说明车道只是改名。
2. 如果 L5 的 diff 在 4 周内出现"refresh 后不看 diff 就提交"，它已经退化成 postmortem 0002 的共谋（快照 refresh 把错误接受成期望），应停掉 L5，回到 L4 + 正则。
3. 如果 L6 让新测试数量上升而 bug 数不变，说明地板在奖励"补测试"而不是"补分辨力"。
4. 如果三个复发面在 L7 之后仍复发，说明字段是作文。

## 9. 未决问题（需要 owner 定）

1. **client 的长期形态**：继续是"文本加载的 bundle"（那就显式豁免 + 浏览器入口车道），还是变成可插桩的真模块？这决定 L6 的边界，也决定 L4 的形态。
2. **要不要 recorded-turn 资产**：录一次真回合需要 key 和评审仪式；如果 owner 不准备长期维护"每个 diff 人审"，就先只做 L5。
3. **CI 预算**：每个 PR 多一个 Chrome 车道是否可以接受？dom-smoke 现在已在 PR 上跑，答案很可能是可以。
4. **改名范围**：153 个文件一次性改名，还是按目录分批？一次性更干净，但对 review 不友好。
5. **政策页放哪**：新建的政策页与 [tests/README](../../../../tests/README.md)（操作）拆开，还是合并？建议拆开——DSH 的 55 行能管住，是因为操作手册不在同一页。

## 10. 结论

现在就可以下的：**我们的缺口不在"测试不够多"，在"证据的形状"**——没有车道、没有组装产物、没有逐文件下限、没有 bug→守卫回路。这四样恰好是 DSH 用 55 行政策和三条规则推出来的；该借的是形状与决策程序，不该借的是规模与工具。

还不能下的：L4/L5/L6 的相对权重，要等 owner 回答 §9 的 1–3 之后才稳定——§7 给的是依赖顺序，不是最终优先级。本轮不替 owner 决定。

## 11. 附录：政策页表格草案（L2 的输入，未定稿）

把 DSH 的变更分类表缩到我们的面上。左列是"这次改了什么"，不是"改了哪个文件"；同一 PR 可以跨多行，每行各要一条证据。

| 变更类 | 最低证据 | 组装/入口证据 | 反例（不要这么做） |
|---|---|---|---|
| 纯逻辑 / 状态机（state、gates、calc、evidence 解析） | 单测：边界、畸形输入、精确上限 | 无（不要为纯逻辑写进程测试） | 用 `bsim` 子进程测一个纯函数 |
| 门禁判据（`checks/`、`lib/check`） | 单测 + 每条拒绝分支一个负例（构造违规，看它红） | `bsim check` 真跑一次（真 run bundle） | 只测"通过"的输入；空输入放行 |
| CLI 命令面（`scripts/bsim/commands`） | 进程测试：退出码、stderr、文件副作用，真临时 workspace | entry 车道跑一次真命令（`pack-install` 或 tarball） | 只 import 模块调函数，不验退出码 |
| 客户端 UI（`src/client/parts`） | 契约测试（`accepted-contract consistency`）：注册、文案键、纯文档树 | 真浏览器 entry：四 tab 首屏 + 设置入口改值 + 一个错误态 | 用假 React 断言 effect/竞态 |
| preset / skill / scaffold（模型可见） | 结构契约（YAML、description、inject 形态） | surface 快照（roster / tools / skills）+ diff 人审 | 正则断言提示词原文 |
| pack / 安装 / 发布（manifest、profile patch、版本） | `pack-artifact`（身份、digest、版本一致） | `pack-install`：真 tarball → 真 profile `--dump-config` + doctor | 只测安装*逻辑*就声称装过 |
| 文档 / 模板 / 流程（docs、openspec 模板） | 文档门（docs-links、terms、doc-contract） | 形状门（`openspec:check`） | 为改一句文档跑全量测试 |
| 测试自身 / 工具（helpers、preload、probes） | 自身测试 + 一条"会红"的守卫 | 无 | 改了 preload 不验证它真的生效 |

四条纪律写在表下，各一句：**真实入口**（证据取自发布形态，不是手搭的挂载）；**验证世界**（断言文件/日志/持久状态，不信自报）；**证明会红**（引入目标回归，见过红再恢复）；**跳过可见**（跳过是空缺，不是通过）。

## 12. 2026-11-13 owner 决定

Owner 的原则是"长期正确优先，不做短视的事"，三处岔路定为：

| 岔路 | 选择 | 为什么这是长期解 |
|---|---|---|
| 客户端 | **模块图**，不是只抽逻辑半 | 成本不是约束时，"抽逻辑"只缩小盲区；拼接构建与 `new Function` 才是根因。渲染代码不动，动的是模块边界与构建。 |
| 录制回合 | **做**，但顺序是"组装快照 → 一个场景回放"，refresh 必须有人写 review note | 证据的价值在评审，不在文件；没有评审仪式的快照是负债（postmortem 0002）。 |
| 153 文件改名 | **一次性**，拆两个提交（纯改名 / 命令+门禁+文档） | 机械改名用 `git mv` 可核；分批会留下"通用后缀"兜底，收尾更容易漏。 |

由此产出的卡：[test-evidence-shape](../../issues/2026-11-13-test-evidence-shape.md)（3 changes：车道 / 客户端模块图 / 模型可见面）。§8 的可证伪点仍然生效：如果 refresh 变成不看 diff，L5/L9 都要停。
