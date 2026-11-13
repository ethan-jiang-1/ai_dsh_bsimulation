---
topic: test-asset-fence
intent: 回答"测试资产该更新、补充还是淘汰"，并给出一套按成本分级、以"最便宜的证伪"为准则的围栏模型
---

# 测试资产围栏：用最少的慢资产守住最大的面

## 0. 结论摘要

1. **围栏不缺数量，缺成本纪律。** 151 个测试文件、1,122 个用例；`docs/spec-trace.md`
   的 169 条需求各有一个具名证明（其中 6 条是 `human:`）；行覆盖 97.17% / 分支
   85.97%。没有发现"有规格却无证明"的洞；历史弱点是客户端生命周期——现在由
   "假 hooks 数据流 + 契约 + 一个真入口"三层守住，中间层的计时器与 harness 正是
   这次要修的对象。
2. **本机一次全量 `pnpm test`，真实 home 下 122.9–157.3s，空 home 下 32.4–39.3s**
   （各跑两次，比值 3–5×）。两个用例各 105–142s，占 JUnit 总耗时的 49–56%（并行
   执行，不等于墙钟占比）。单跑 `writeTrace` 用例：68.3s → 0.25s。慢的主因不是
   资产本身，是**环境泄漏**：测试隐式读了开发者真实的 DSH home。
3. 这个泄漏同时违反仓规"假设没有 `~/.dsh`"：本机 home 有 43 个会话组、3,926 个
   日志文件、3.6 GB；CI 的 runner 通常没有这个 home（推断，本次未读 CI 日志），
   所以 **CI 绿掩盖了本机 3–5× 慢和可移植性风险**。
4. **同一个扫描也是产品成本。** `freezeTraceSummary` 在 run 转 `closed` 时调用
   `traceFacts` → `childSessionsForRun` → `findWorkspaceSessions`，对真实 home 做
   全目录、全日志扫描。测试修好会把这条成本藏起来，所以它要另开一张产品卡（§7 C）。
5. **端到端层没有越位，但要写成政策。** `probes/e2e/dom-replay.mjs`（Chrome、无
   模型、PR）是 `ui` 接缝唯一的真入口证明；`dsh-page` 只在 dispatch；模型轮是人工
   受控观察，不是门。19 个 probe 里没有一条出现在 `spec-trace` 的证明列。
6. **处置顺序：先修泄漏（bug）→ 再收口跑器与成本分级（tooling change）→ 最后才
   谈补测试。** 不建议为了覆盖率数字补测试；分支缺口只在"这个分支编码了行为"时补。

一句话：**围栏的形状是对的，问题是"快"还不是默认值，而且有一个产品侧的同因成本
被测试挡住了。**

## 1. 现状基线（2026-11-13，本机）

### 1.1 资产分布

| 层 | 目录 | 文件 | 用例 | 行数 | 典型成本 | 备注 |
|---|---|---:|---:|---:|---|---|
| 单元 / 夹具集成 | `tests/lib/**` | 60 | 531 | 9,349 | 10–200ms | 23 个套件会 spawn CLI（见 `tests/lib/README.md`） |
| 契约（源码/文档形状） | `tests/contracts/` | 19 | 155 | 2,983 | 1–10ms | 纯文本/结构断言，最便宜的一层 |
| 门禁自测 | `tests/checks/` | 46 | 281 | 4,724 | 1–20ms | 每个 gate 的负例；新增门禁几乎都带一条 |
| CLI 子进程 | `tests/cli/` | 21 | 192 | 3,350 | 0.3–3s | 命令面、退出码、stderr、生命周期 |
| 安装逻辑 | `tests/installation/` | 5 | 22 | 413 | 0.2–5s | 假 host；真 tarball 在 `pack-install` gate |
| 真入口 / 探针 | `probes/**` | 19 个脚本 | — | — | 秒–分钟 | 不在 `pnpm test`；`dom-replay` 在 PR |
| 发布 / 安装 | `verify` 的 pack 门 | 2 | — | — | 十秒–分钟 | 只在 pre-push / CI / release |

合计：151 个 `.test.mjs`，20,819 行，1,122 个用例。

### 1.2 时间

同一台机器、同一套 1,122 个用例，各跑两次：

| 场景 | 墙钟 | JUnit 合计 | 最慢单用例 |
|---|---:|---:|---:|
| 真实 home（第一次，冷缓存） | **157.3s** | 501.0s | 142.3s |
| 真实 home（第二次，热缓存） | **122.9s** | 430.9s | 105.7s |
| 空临时 home（第一次） | **32.4s** | 195.8s | 4.8s |
| 空临时 home（第二次） | **39.3s** | 257.8s | 4.9s |

四次都是 1,122 pass / 0 fail。比值 3–5× 随缓存与机器负载变化；**不要引用单一
157s 或单一 5× 当常数**。空 home 两行的 Node duration 是 31.4s / 38.5s，墙钟多出
的约 1s 是启动开销。JUnit 的 total 等于各文件耗时之和（文件并行、区间重叠，
所以大于墙钟）；它适合回答"哪两个用例最贵"，不适合回答"整轮多快"。

这轮测试发生在 **pre-push / CI**：`verify:fast` 不含测试（每提交只跑 15 个结构门）。
所以 122–157s 是推送前的等待与 CI 成本，不是每个 commit 的阻塞；这降低了紧急度，
但不改变"同一个套件在 CI 与本机行为不同"的可移植性问题。

### 1.3 覆盖与追踪

- 插桩范围：`packages/bizsim-pack/**`，87 个文件；行 97.17%（11,469 行）、分支
  85.97%（4,418 分支）。门槛 90/85/90，分支是绑定约束（余量 0.97 个点）。
- 客户端 `client.js` **不在插桩范围**：它以文本加载（`new Function`），客户端一半
  的产品代码没有覆盖率数字；它的契约由 `tests/contracts/client-*.test.mjs` 与
  `cockpit-*` 钉住，真入口由 `dom-replay` 钉住。
- `spec-trace`：169 条需求，证明分布 `tests/lib` 103、`tests/cli` 37、
  `tests/contracts` 16、`tests/checks` 10、`tests/installation` 3、`human:` 6、
  probe 0。**需求围栏没有一条落在 probe / e2e 上**：6 条是显式 human，其余由
  keyless 资产证明；端到端是额外证据，不是承重墙。

### 1.4 成本热点

两次真实 home 运行里，两个用例合计 210.0–280.5s，占 JUnit 合计的 49–56%：

| 用例 | 真实 home（冷 / 热） | 空 home | 倍数 |
|---|---:|---:|---:|
| `tests/cli/surface.test.mjs` :: session link, feedback, trace, and the trace gate are wired | 142.28s / 105.71s | 0.91s | 156× / 116× |
| `tests/lib/evidence/trace.test.mjs` :: writeTrace derives TRACE.md in place | 138.17s / 104.22s | 0.04s | 3,455× / 2,606× |

单跑第二个用例（同一文件、背靠背）是更干净的因果证据：68.3s → 0.25s 墙钟。

空 home 下剩下的热点：`did-settlement` 单条 4.8s（8 个变体各 spawn 一次 CLI）、
`openspec-config` 4.1s（扫模板）、`cli/concurrency` 3.4s（锁等待，本质是 2s
deadline）。这些是"可解释的慢"，不是泄漏。

## 2. 围栏模型：每一层只证明它证得了的事

准则：**每个断言用能证伪它的最便宜资产。** 不是"金字塔比例"，是"最低可行类"。

| 类 | 是什么 | 预算 | 适合证明 | 不适合证明 |
|---|---|---|---|---|
| U 单元 | 进程内、纯函数或小夹具 | < 50ms/例 | 解析、状态迁移、门禁规则、文本契约 | 进程边界、真实渲染 |
| I 集成 | 临时 fs / 假 host，不 spawn | < 500ms/例 | 跨模块接线、原子写、路由分发 | CLI 退出码、环境变量 |
| C 进程 | spawn `bsim` / 子进程 | < 3s/例 | 命令面、退出码、stderr、并发、锁 | 库内规则（除非规则只从 CLI 可达） |
| D 入口 | 真浏览器 / 真 host | < 60s/次 | 装得上、挂得上、看得见 | 逻辑正确性、边界组合 |
| E 发布 | 真 tarball / 真安装 / 升级 | 分钟级 | 安装、升级、卸载、制品身份 | 日常行为 |

三条使用规则：

1. **从最低类开始。** 新测试先问"U 或 I 能不能让它红"；不能，才升级，并在
   Delivery Record 里说出"低类证不了的那一条"。
2. **D 类一个接缝最多一个。** `ui` 一个（`dom-replay`），真 host 一个
   （`dsh-page`，dispatch）。再加就是重复付费。
3. **类不是身份，是成本。** 同一个文件里可以混类；按用例算，不按目录算。

## 3. 诊断：一个根因（F1/F1b）、两个中问题（F2/F3）、两个观察项（F4/F5）

### F1（真问题，最贵）测试隐式读开发者的 DSH home

- 机制：`writeTrace` / `traceRun` → `childSessionsForRun` →
  `findWorkspaceSessions` → `sessionsRoot()` 读 `process.env.DSH_HOME`。home 里
  有真实会话时，它对每个日志做 `summarizeSessionLog`（读 cwd / preset / 父子关系）。
- `withHome(undefined, fn)` 只在回调内 unset；`writeTrace(runDir)` 和 `bsim trace`
  在回调外跑，于是落回环境里的真实 home。
- 本机 home：43 个组、3,926 个日志、3.6 GB → 单用例 68s（冷）/ 约 40s（热）。
  空 home：0.04–0.14s。
- 两次全量运行差 22%，是页缓存与机器负载；单用例背靠背的 68.3s → 0.25s 才是干净的
  因果证据。结论不变，但**引用时给区间**。
- CI 通常没有这个 home，所以这条只在开发机发作；但它同时意味着**测试结果依赖机器
  状态**，与"假设没有 `~/.dsh`"直接冲突。
- 附带风险：至少是读；是否有测试在 ambient home 下写入（profile、session 链接）没有
  逐一审计。这正是要加护栏的理由。

### F1b（产品侧同因）关账 / trace 会扫全部会话

- `traceFacts()` 无条件调用 `childSessionsForRun()` → `findWorkspaceSessions()`；
  `freezeTraceSummary()` 在 run 转 `closed` 时调用（`lifecycle.mjs:168`），
  `bsim trace` 与 `check --gate trace` 也走同一路径。
- 也就是说，带 linked session 的 run 在真实 home 上**关账**时，可能先做一次全目录、
  全日志扫描（本机 3.6 GB）。测试的 68s 只是这个成本的一个影子。
- 边界：`bsim trace --orphans`（`ledger.mjs:77`）本来就需要全量发现，修复时必须保留
  它；要优化的是 facts/trace/close 这条"已知 linked session"的路径。
- 本研究的范围是测试资产，所以这条**不在 A/B 的实施范围**；它应另开产品卡（§7 C）。
  如果只修测试，等于把成本藏起来。

### F2（真问题，但小）真实计时器

`tests/contracts/cockpit-settings-client.test.mjs` 有 5 处
`await new Promise(setTimeout)`（320 / 620 / 650ms），约 2.9s，用来等重试与卸载后
的竞态。Node 22 有 `mock.timers`；bundle 内部用全局 `setTimeout`，可拦截，但
promise 链要 `tick` + flush，改造要小心。**优先级低于 F1**，但方向明确：测试不应
靠真实墙钟等待。

### F3（真问题，中）客户端 harness 漂移

- `loadBundle` 有 5 处定义（4 个契约文件各一份，`client-hooks` helper 一份）；
  `textOf` 有 4 处。同一份 bundle、同一类 React stub 抄了多份；行为断言不同
  （shell / documents / surface / client），但**加载器与文本提取器**是重复的，
  漂移风险高于收益。
- `tests/helpers/client-hooks.mjs` 自陈 "not React and proves no rendering
  fidelity"，仍被 1 个文件使用。按 `docs/evaluation.md`，它只能算
  `accepted-contract consistency`，不能给 `ui` 接缝发 `deterministic test`。现在
  有 `dom-replay`，正确动作是**保留逻辑断言、写清分类**，不是删文件。

### F4（观察，不是缺陷）CLI 子进程占比高

41 个文件出现 `bsim([...])`，共 448 个调用点；一次 `bsim --help` 本机冷 0.46s、
热 0.10s。全部 spawn 的 CPU 量级约 45–90s，但墙钟影响远小于 F1。`tests/lib/README.md`
已把 23 个"由 CLI 驱动"的 lib 套件列成清单，并由 `doc-structure` 守住。A 修完后套件
32–39s，**现在不值得为一刀切下沉冒公共门变薄的风险**；降为观察项。

### F5（缺口，不立卡）低分支文件

`start.mjs` 42.9% 分支、`ledger.mjs` 64.7%、`setup.mjs` 71.1%、
`profile-patch.mjs` 77.3%、`routes.mjs` 78.6%、`session-link.mjs` 88.2%。读过未覆盖
行之后：

- `start.mjs` 54–58 是信号转发（难测、低价值）；
- `setup.mjs` 38–44 / 72–73 / 159–164 是"目录不是目录 / profile 不是 DSH profile /
  pack 身份不符"的守卫；
- `profile-patch.mjs` 58–62 / 76–78 / 132–134 是 flow-style 拒绝；
- `ledger.mjs` 93–95 / 109–111 / 136 是未链接 / events 分支。

只有守卫与拒绝分支适合便宜单测，而且**没有缺陷证据**。降为观察项：等这些分支真的
出 bug，再补"先红检查"。

### F6（政策缺口，便宜）没有成文的端到端规则

现状是对的（PR 只跑 `dom-replay`；`dsh-page` dispatch；模型轮人工），但没有一句话
挡住下一个人为了一个逻辑断言再加一个浏览器套件。`docs/evaluation.md` 已有证据类别
规则，缺的是**测试资产层**的对应一句：D 类只用于入口存在性。一句话就够，不需要
新章节。

## 4. 实验：同一个套件，两个 DSH_HOME

```sh
# 真实 home（本机 shell 的 DSH_HOME）
time pnpm test

# 隔离 home
EMPTY=$(mktemp -d)
time env DSH_HOME="$EMPTY" pnpm test
```

四次结果：真实 home 157.3s / 122.9s，空 home 32.4s / 39.3s（1,122 pass 全部）；
两个热点用例 142.3s → 0.91s、138.2s → 0.04s（第一次），热缓存下仍是 105.7s →
0.91s、104.2s → 0.04s。单跑第二个用例：68.3s → 0.25s（墙钟）。

这不是"测试写得慢"，是**测试读了一个不属于它的、大小不可控的外部状态**。所以修法
不是优化断言，是钉住环境，并加一条能红的护栏。

## 5. 处置清单

| 动作 | 资产 | 证据 | 预期收益 | 代价 / 风险 |
|---|---|---|---|---|
| 更新 | 测试跑器：套件级临时 `DSH_HOME`（Node 包装脚本，跨平台） | F1 实验 | 本机 84–125s；dev/CI 一致 | 少数测试依赖 unset 语义，需显式 `withHome`；runner 自身要有测试，且 `suite-discovery` 必须覆盖它 |
| 补充 | 护栏：套件启动时 `DSH_HOME` 必须指向 runner 创建的临时目录，否则失败 | F1 | 防复发；把"假设没有 `~/.dsh`"变成机械检查 | 需要标记"显式隔离 home"的合法用例（runner 传标记即可） |
| 更新 | 两个热点用例：优先由 runner 覆盖；若 runner 暂不落地，再显式 `withHome` | F1 | 单跑从分钟级到毫秒级 | 改动小，但它们是"公共门"测试，要保留断言 |
| 更新（可选） | `cockpit-settings-client`：2–3 条代表用例改 `mock.timers` | F2 | −2s；去 flaky | 改造 promise/timer 交互需小心，收益在 A 之后只占 ~6% |
| 合并 | 4 份重复 `loadBundle` + 4 份 `textOf` → 一个共享的 client harness helper（拟建，名字待定） | F3 | 少漂移；少重复 | 四个文件的 stub 略有差异，要保留可配置 |
| 更新（分类） | `client-hooks` 的用例标为 `accepted-contract consistency`；不再作为 `ui` 的 deterministic 证明 | F3 + `evaluation.md` | 防"假 mount 冒充真入口"复发 | 不改断言，只改标签与文档 |
| 更新（文档） | `tests/README.md` 增成本分级与一句 D 类政策；`tests/lib/README.md` 已有 CLI 清单 | F6 | 挡住下一次加 e2e | 一句话即可，不新增章节 |
| 不改 | `tests/checks/` 的 46 个门禁负例 | — | 最便宜、最有效的一层 | 继续按"新门禁带负例"生长 |
| 不改 | 真 tarball 安装 / 升级 / `release:preflight` | — | E 类，release/CI 必需 | 不要挪进 `pnpm test` |
| 范围外（另卡） | 产品侧：known-linked run 的 trace/facts/close 不再扫全部会话 | F1b | 关账与 trace 从分钟级降到与 linked 组成正比 | 不是测试资产；`--orphans` 的全量发现必须保留 |

**淘汰结论：** 没有发现该整份删除的测试文件。要退役的是 4 份重复的加载器实现、
`client-hooks` 的"渲染证据"身份，以及"端到端可以证明逻辑"的旧习惯。`spec-trace` 的
169 条证明、`tests/checks` 的 281 个门禁负例、`installation` 的 22 个用例都没有
证据表明该删。

**观察项（不现在做，给触发条件）：**

- **CLI 下沉试点**（原 C）：A 修完后套件 32–39s；热 spawn 0.10s。若套件稳定超过
  60s，或 CI 反馈时间成为瓶颈，再做 3 个套件的试点；否则不动，保留公共门的接线价值。
- **低分支单元**（原 D）：未覆盖行多为信号转发与守卫分支，且没有缺陷证据。等这些
  分支真的出 bug，再按"先红检查"补。
- **fast/slow 子集**：若 32–39s 仍不适合每提交跑，再拆 `pnpm test:fast`；这是独立
  决定，不要和 A 混在一起。

**不建议做的：**

- 不引入 jsdom / Playwright / 浏览器测试跑器；`dom-replay` 已经用 Chrome 解决
  入口问题，再加一套是第二个 e2e 维护面。
- 不为覆盖率数字批量补测试；分支缺口先读再补。
- 不把所有 CLI 驱动的 lib 套件下沉；公共门有真实的接线价值。
- 不删除 `client-hooks` 的逻辑断言；它抓的是 store 数据流，仍有价值，只是不能
  冒充渲染证据。

## 6. 端到端政策（建议写成一句话，放进 `tests/README.md`）

> 端到端资产只证明"真入口存在且能工作"：一个接缝最多一个，优先无模型、PR 可跑；
> 逻辑正确性一律由 U/I 层证明。新增 D 类必须先回答"哪条断言是 U/I 证不了的"。

保留清单：

| 资产 | 何时跑 | 证明什么 | 不证明什么 |
|---|---|---|---|
| `probes/e2e/dom-replay.mjs` | PR（`dom-smoke`） | 真 React/Chrome 下文档与 composer 入口渲染 | store 逻辑、模型回答质量 |
| `probes/e2e/dsh-page.mjs` | dispatch | pack 在真 npm `dsh` 里装得上、页面出得来 | 产品运行、权限 |
| `probes/e2e/session.mjs` | 人工 | 一次真模型轮 + 会话日志归属 | 成功声明（受控观察） |
| `release:preflight` | release | 真 tarball 安装 / 升级 / 卸载 | 日常行为 |

## 7. 建议的卡与 change 集（研究产出，未开卡）

按"先修缺陷、再收口、产品另算"排序：

| # | 卡 | 类型 | 建议 change | 边界 |
|---|---|---|---|---|
| A | 测试隐式读取开发者的 DSH home：真实 home 122.9–157.3s vs 空 home 32.4–39.3s，两个用例占 JUnit 的 49–56% | bug | 1 个 fix change（tooling，`skip_specs`） | 跑器 + 护栏（两个热点用例随 runner 自然修复） |
| B | 测试资产成本分级：harness 合并、假 mount 分类、D 类一句话 | issue (Task) | 1 个 tooling change（`skip_specs`） | `tests/README` + 共享 client harness（拟建）+ `client-hooks` 分类；timer 可选 |
| C | **产品侧**：关账 / trace 对 known-linked run 仍扫全部会话 | issue (Task) | 1 个 change（行为/性能，按 `run-protocol` 或 host 边界定） | 另开，不属于测试资产；`--orphans` 的全量发现保留 |

建议先做 **A**；**B** 紧随；**C 单独评估**——A 会把 C 的成本藏起来，所以 C 不能被
"A 修好了"当作已解决。A 和 B 不要合并成一个 change：A 是既存缺陷，B 是政策与去重，
失败模式不同。

不立卡、只留触发条件：

- **CLI 下沉试点**：套件 > 60s，或 CI 反馈成为瓶颈。
- **低分支单元**：这些分支真的出 bug 时，按"先红检查"补。
- **fast/slow 子集**：32–39s 仍不适合每提交跑时。

## 8. 可证伪点

- **"3–5× 是常数"**：不是。它随页缓存与负载变化；引用时给区间，并且用单用例
  68.3s → 0.25s 做因果证据，不要用单次全量数字。
- **"隔离 home 会掩盖真实 home 的 bug"**：会——如果真有"在用户 home 上工作"的
  产品行为，它应该由**合成 fixture home**（可造的 2–3 个会话）证明，而不是由开发者
  的个人数据证明。F1b 就是现成例子：测试修好后，关账的全量扫描仍在，必须另卡。
- **"成本分级会变成官僚"**：预算只做评审用语，不做门禁；一旦开始为类吵架，就退回
  到"最低可行类"一句话。
- **"mock 掉真实计时器会漏竞态"**：逻辑竞态由 mock 证明，墙钟竞态只能由真入口或
  一次受控观察证明；不要假装单元能证明调度。
- **"产品修了扫描，测试就不用隔离"**：不对。测试仍不该读个人数据；产品修复只是
  让测试慢得不那么明显，不能替代 hermetic runner。
- **"32–39s 还是太慢，不能每提交跑"**：那就拆 fast/slow 子集（`pnpm test:fast`），
  而不是加更多门禁；这是下一步的独立决定。

## 9. 复算命令

```sh
# 计数
find tests -name '*.test.mjs' | wc -l
grep -rho "test(" tests --include='*.test.mjs' | wc -l

# 墙钟（两个 home）
time pnpm test
time env DSH_HOME="$(mktemp -d)" pnpm test

# 单用例
node --test --test-name-pattern="writeTrace derives" tests/lib/evidence/trace.test.mjs

# 覆盖
pnpm test:coverage   # 读 runtime/reports/test/lcov.info

# 成本热点（最近一次 junit）
node -e "..."       # 见 2026-11-13-test-inventory.md 的解析片段
```

## 10. 复核记录（第二遍）

第一版结论是"157s → 31.4s，5×；建议 A/B/C/D 四张卡"。第二遍做了四件事，改了四处判断：

1. **复跑全量，按相反顺序各两次。** 真实 home 是 157.3s / 122.9s，空 home 是
   32.4s / 39.3s；比值 3–5×，不是固定 5×。第一版把单次 157s 当常数，已改成区间；
   单用例 68.3s → 0.25s 仍是最干净的因果证据。
2. **顺着 `writeTrace` 往上查调用方。** 发现 `freezeTraceSummary` 在关账时也走
   `traceFacts` → 全量会话扫描（`lifecycle.mjs:168`）。这不是测试资产的缺陷，是
   产品侧成本；测试修好会把它藏起来。新增 §7 C，并明确 A 不覆盖它。
3. **读了未覆盖分支的代码。** `start.mjs` 54–58 是信号转发；`setup` / `profile-patch`
   / `ledger` 的缺口多是守卫与拒绝分支，且没有缺陷证据。原 D（补分支单元）从"建议卡"
   降为"观察项"。
4. **重估 CLI 下沉。** 实测一次 `bsim --help` 热 0.10s；A 之后套件 32–39s。原 C
   （下沉试点）的收益不足以抵消公共门变薄的风险，降为"套件 > 60s 再考虑"。

不变的部分：A 仍第一，B 仍第二；端到端没有越位；没有整份该删的测试文件；不为覆盖率
数字补测试。**如果只记一句：先钉住环境，再把产品侧被藏起来的成本单独处理。**

