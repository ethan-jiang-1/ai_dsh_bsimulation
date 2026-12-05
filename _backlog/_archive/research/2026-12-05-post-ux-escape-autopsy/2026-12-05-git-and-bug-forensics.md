---
topic: post-ux-escape-autopsy
intent: 采样基线 HEAD f0c76488（2026-12-05）的只读实证：近 10 天代码扩张、538 张归档缺陷时间线、BUG-425..547（123 张）MECE 尸检、测试/门禁资产投向分布，以及 6 组关键漏网现场取证
---

# Git 演进、缺陷波次与测试资产实证基线（2026-11-25 → 2026-12-05）

> 采样基线：`HEAD f0c76488`（`2026-12-05`），对照 `2026-11-25` UI/UX 第一波之前基线 `05a7694d`。所有统计均直接来自仓库 git 历史、`_backlog/_archive/bugs/`（538 张）、`checks/test/suite-census.json`、`checks/quality/coverage-baseline.json`、`checks/mutants/run.mjs` 与 `probes/analyze/defect-families.json`。

## 1. 近 10 天产品面扩张与缺陷波次对照

### 1.1 生产代码扩张（`05a7694d` → `f0c76488`，不含编译产物 `client/client.js`）

| 目录 | 2026-11-25 | 2026-12-05 | 净增 | 增幅 | 对应主要特性波次 |
|---|---:|---:|---:|---:|---|
| `packages/bizsim-pack/src/client` | 19 文件 / 3,220 行 | 34 文件 / 7,650 行 | +4,430 行 | **+138%** | 11-26 Native UX Elevation、11-28 Decision Studio / What-If / Live Expert Room、12-03 Hero Brand、12-04 Executive Concierge Intake |
| `packages/bizsim-pack/src/host` | 4 文件 / 695 行 | 6 文件 / 1,781 行 | +1,086 行 | **+156%** | 默认工作区配置、凭证继承、trace 导出、session 隔离与回执 |
| `packages/bizsim-pack/src/cockpit` | 6 文件 / 1,428 行 | 7 文件 / 2,293 行 | +865 行 | **+61%** | `detail=studio`、`POST /bizsim/intake/import`、鉴权与投影扩展 |
| `packages/bizsim-pack/src/hitl` | 2 文件 / 166 行 | 2 文件 / 300 行 | +134 行 | **+81%** | `tools/pre-execute` 壳命令/外联/ANSWERS.json 防护 |
| `packages/bizsim-pack/src/lib/ingest*` | 0 文件 / 0 行 | 4 文件 / 2,345 行 | +2,345 行 | **全新** | `cd2a8e48`（12-04）零依赖纯 Node PDF 1.4/1.5 + OOXML（DOCX/PPTX）+ ZIP 解析内核 |
| `packages/bizsim-pack/src/lib`（全部） | 55 文件 / 10,778 行 | 60 文件 / 15,593 行 | +4,815 行 | **+45%** | 含上述 `ingest*`（2,345 行）与门禁/状态/发布加固 |
| `packages/bizsim-pack/scripts/bsim` | 24 文件 / 2,938 行 | 25 文件 / 3,202 行 | +264 行 | +9% | `bsim ingest`、`init --inbox` |
| **生产代码合计（不含 `client.js`）** | **112 文件 / 19,428 行** | **136 文件 / 31,208 行** | **+11,780 行** | **+61%** | 10 天内新增 61% 生产代码，且新增重心全部在 **客户端 UI、宿主集成、复杂二进制解析器、安全拦截** |

### 1.2 三次 UI/UX 特性浪潮与随后的缺陷爆发时间线

| 日期窗口 | 重大特性提交 | 随后开卡数 | 严重度分布 | 关键观察 |
|---|---|---:|---|---|
| 11-02 ~ 11-25（前 24 天） | CLI 协议、门禁文法、单拥有者、领域 Linter | 280 张（`BUG-1..280`） | P0=0, P1=56, P2=223 | 全期 **0 个 P0**；主要在 CLI、Markdown 门禁与路径收口 |
| 11-26 ~ 11-28 | **UI/UX 波次 1 & 2**：`0314a945`/`a6024c4b`/`69df788d`（Native UX Elevation）+ `6cf4624d`/`afd41c12`/`83e90768`（Decision Studio、What-If Lab、Live Expert Room、Quickstart Dock）+ `aea6e4c1`/`297c3096`（默认工作区） | 40 张（`BUG-281..320`） | P0=0, P1=27, P2=13 | P1 占比跳升至 **67.5%** |
| 11-29 ~ 12-01 | 测试治理（`test:client:whole`、54 mutants、`baseline-guard`、`escape-rate`）、DSH chrome 隐藏 | 16 张（`BUG-321..336`） | P0=0, P1=9, P2=7 | 治理落地期，新特性暂停 |
| 12-02 ~ 12-03 | `prevention-odds` 研究与 `defect-family-loop` 落地；`0100d106` Hero 品牌化 | 88 张（`BUG-337..424`） | P0=0, P1=9, P2=79 | 12-03 的 64 张（`BUG-361..424`）全部定为 P2；探索章程 R1/R2 系统扫出 8 个家族 |
| **12-04 ~ 12-05（48 小时）** | **UI/UX 波次 3**：`cd2a8e48`（纯 Node PDF/OOXML/ZIP 解析）+ `c73df46b`（Executive Concierge Intake UI + 3-path triage） | **123 张（`BUG-425..547`）** | **P0=13, P1=83, P2=27** | **P0/P1 占比飙升至 78.0%（96/123）**；仓库历史上**全部 13 个 P0** 均出现在这 48 小时 |

> **关键方法论澄清**：12-03 ~ 12-05 的开卡激增同时包含两个因素——(a) 新特性（特别是 UI/UX + 纯 Node 解析器）引入的新缺陷，以及 (b) 多轮高强度探索测试/对抗审计把早期潜伏缺陷（如 `BUG-546` 潜伏于 11-26、`BUG-543` 潜伏于更早期的 `SKILL.md`）集中翻出。因此**绝对开卡数不能单独等同于退化率**，真正决定反思方向的是：**这些缺陷为什么在所有门禁、单测、覆盖率、变异体和整机测试全绿的情况下依然存在？**

## 2. 近期 123 张缺陷（`BUG-425..547`，12-04 ~ 12-05）MECE 根因分桶

| 桶 | 失败机制 / 逃逸通道 | 数量 | 占比 | P0 | P1 | P2 | 代表缺陷 |
|---|---|---:|---:|---:|---:|---:|---|
| **C7** | 门禁 / 文档文法 / 简报 / 计算器 / 协议边界 | 24 | 19.5% | 1 | 17 | 6 | `BUG-528`(P0 降级绕过)、`BUG-491/494/495/500/505/507/508/531/532/542` |
| **C4** | 安全 / 路径 containment / 外联 / 防篡改正则打地鼠 | 22 | 17.9% | **7** | 14 | 1 | `BUG-477`(P0)、`BUG-514→520(P0)→538(P0)`、`BUG-518→522`、`BUG-486/487→540`、`BUG-519`(P0)、`BUG-529` |
| **C3** | 客户端 UI/UX 状态、窄屏布局、水合竞态与交互数学 | 21 | 17.1% | 0 | 14 | 7 | `BUG-433/434`(390px 重叠/溢出)、`BUG-481`(水合前覆写)、`BUG-515`(切案滑块状态泄漏)、`BUG-516`(缺 readiness 崩溃)、`BUG-439/469/482` |
| **C1** | 手写零依赖 PDF / OOXML / 文件夹摄取解析器 | 19 | 15.4% | **3** | 12 | 4 | `BUG-430`(P0 Chrome PDF)、`BUG-437`(P0)、`BUG-440`(P0)、`BUG-442/443/445/449/450/465/466/473/474/476/526` |
| **C8** | 案件迁移（export/adopt/publish）/ CLI / Home 优先级 | 12 | 9.8% | 0 | 9 | 3 | `BUG-432→524`(export/adopt 丢 manifest)、`BUG-525`(adopt 后 publish 失败)、`BUG-489→541`(BSIM_HOME/DSH_HOME) |
| **C2** | DSH 宿主/客户端真实契约失配（假 Stub 致盲） | 10 | 8.1% | **2** | 5 | 3 | `BUG-425`(P0 `insertText` 缺 `TokenSpan`)、`BUG-458`(P0 重启丢案)、`BUG-546`(调用不存在的 `layout.openMainPanel`)、`BUG-547`(`openFile` 路径基准错误)、`BUG-435`(不存在图标)、`BUG-478/503`(Config schema) |
| **C5** | Cockpit 投影 / Process / 路由读写者漂移 | 9 | 7.3% | 0 | 7 | 2 | `BUG-533`(F1 48 小时内复发)、`BUG-534..537`、`BUG-436/485` |
| **C6** | 模型面（`SKILL.md` / `templates/`）与运行态门禁双轨漂移 | 6 | 4.9% | 0 | 5 | 1 | `BUG-497/512/513/543/544/545` |
| **合计** | | **123** | **100%** | **13** | **83** | **27** | **其中 C1+C2+C3+C5（UI/UX 与 Guided Intake 扩展面）= 59 张（48.0%，5 P0 / 38 P1）；C4 独占 7/13（53.8%）P0** |

补充对照 `BUG-368..424`（12-03，57 张，均记入 `probes/analyze/defect-families.json`）：`bilingual-numeric-strictness`(11)、`launcher-host-truth`(10)、`projection-writer-sync`(8)、`case-writer-lock`(8)、`bounded-session-scan`(7)、`ui-async-lifecycle`(7)、`route-auth-and-binding`(4)、`per-segment-degradation`(2)。

## 3. 测试资产与门禁投向实证审计（我们的防御力究竟花在了哪）

### 3.1 `suite-census.json` 分布（235 个套件 / 2,477 条静态 `test()` 用例）

| 资产域 | 套件数 | 占比 | 用例数 | 占比 | 实质覆盖内容 |
|---|---:|---:|---:|---:|---|
| 仓库治理与自检（`tests/checks/`） | 67 | **28.5%** | 619 | **25.0%** | 测仓库自身的门禁、OpenSpec/backlog 脚本、发布工具、文档链接 |
| 核心库（`tests/lib/{run,case,method,evidence,delivery}`） | 44 | 18.7% | 501 | 20.2% | 状态机、归档、计算器、trace、ingest 合成样本 |
| CLI 端到端（`tests/cli/`） | 31 | 13.2% | 323 | 13.0% | 子进程 `bsim` 命令行退出码与磁盘效应 |
| 静态包/文档/提示词契约（`tests/contracts/` 非客户端） | 27 | 11.5% | 198 | 8.0% | 正则、字节预算、文档结构、YAML 形状 |
| 运行门禁与文档文法（`tests/lib/gates/`） | 16 | 6.8% | 237 | 9.6% | `G1..G21` 文法与各阶段 check（用测试手写夹具） |
| **客户端/Cockpit 单元测试（假 ctx / 假 React）** | **14** | **6.0%** | **218** | **8.8%** | 14 套中有 **7 套手造假 `ctx`**、**6 套手造假 `setReact`** |
| Cockpit 后端路由与投影（`tests/lib/cockpit/`） | 12 | 5.1% | 201 | 8.1% | 路由鉴权、投影、process、一致性 oracle |
| Host 与 HITL/Egress（`tests/lib/host/` + `tests/hitl/`） | 12 | 5.1% | 124 | 5.0% | 宿主钩子、外联与拦截规则 |
| 安装与真入口（`tests/entry/` + `tests/installation/`） | 5 | 2.1% | 21 | 0.8% | tarball 安装、home 解析 |
| 录制回放与快照（`tests/evidence/`） | 4 | 1.7% | 20 | 0.8% | 录制 turn 回放 |
| **真实 DSH 进程内运行态契约（`tests/contracts/dsh-*.spec.mjs`）** | **3** | **1.3%** | **15** | **0.6%** | Loader、bundle patch、SlotRegistry/dispose |
| *（轨道外）* `dsh-whole-client.vitest.ts` | *1* | — | *1* | — | **仅 1 个 `it(...)` 用例**；不在 `pnpm test`、不在 `pre-push` |

### 3.2 四项关键防线指标的「表面全绿 vs 真实覆盖」

1. **23 道 `pnpm verify` 门禁（`checks/gates/index.mjs`）**：其中 **17 道** 检验仓库流程/文档/发布/OpenSpec/hygiene/rejected/surface/terms，仅 **6 道** 触及产品源码（`pack`、`pack-install`、`host-boundary`、`static-shapes`、`complexity`、`document-only`）。
2. **`static-shapes`（`checks/gates/static-shapes.mjs:31-49`）**：对全部产品与客户端 `.mjs` 跑 `tsc --allowJs --checkJs --strict false --strictNullChecks true --noImplicitAny false --types node`。因为 `--noImplicitAny false` 且未引入 `vendor/dsh` 类型声明，跨 DSH 边界的 `ctx`、`layout`、`inputActions`、`PRIMITIVES` 全部隐式为 `any`。同时 `src/client/` 内存在 **152 处 `typeof ... === 'function'`**、**20 处 `ctx.get(...)`**、**7 处 `dshIcon(...)`**（缺失静默返回 `null`）。
3. **54/54 变异体（`checks/mutants/run.mjs`）**：覆盖 33 个文件（`src/lib` 30、`checks/gates` 7、`src/cockpit` 5、`src/client` 5、`src/host` 3、`scripts/bsim` 2、`src/hitl` 2）。以下**高频出事区全部为 0 变异体**：`src/lib/ingest*.mjs`（0）、`src/cockpit/projection.mjs`（0）、`src/client/surfaces/{intake-actions,quickstart,decision-studio,tool-views,brief,settings}.mjs`（0）、`src/client/enhancements.mjs`（0）、`src/client/what-if-calc.mjs`（0）、`presets/` 与 `scaffold/`（0）。
4. **覆盖率基线与 `baseline-guard.mjs` 漏洞（`checks/quality/coverage-baseline.json` & `checks/quality/baseline-guard.mjs:180-185`）**：
   - `client` 轨道分支地板仅为 `66%`（host/lib 为 `85.5%`），总允许未覆盖行 `409` 行。
   - `baseline-guard.mjs:180-185` 仅阻止**已有文件**提高 `maxUncovered`，对**新加入基线的文件**不设任何 `maxUncovered` 上限。结果 12-04 新引入的 `ingest-pdf.mjs` 一次性以 **`maxUncovered: 108`** 过关、`ingest.mjs` 以 **`57`** 过关、`ingest-ooxml.mjs` 以 **`21`** 过关、`intake-actions.mjs` 以 **`29`** 过关——而覆盖率未覆盖行 Top 10 与 BUG-368..547 故障热点文件高度重合：

| 文件 | `maxUncovered` | `BUG-368..547` 触及次数 | 变异体数 |
|---|---:|---:|---:|
| `src/lib/ingest-pdf.mjs` | **108** | 10 | 0 |
| `src/cockpit/routes.mjs` | **40** | 14 | 3 |
| `src/client/enhancements.mjs` | **31** | 4+（含 BUG-546） | 0 |
| `src/client/surfaces/brief.mjs` | **30** | 4（含 BUG-516） | 0 |
| `src/client/surfaces/intake-actions.mjs` | **29** | 7（含 BUG-425 P0） | 0 |
| `src/client/dsh-primitives.mjs` | **25** | 3（含 BUG-435 链） | 0 |
| `src/lib/ingest-ooxml.mjs` | **21** | 8（含 BUG-440 P0） | 0 |
| `src/client/surfaces/decision-studio.mjs` | **21** | 5（含 BUG-515） | 0 |
| `src/lib/gates/pev.mjs` | **18** | 9（含 BUG-510/518/522） | 0 |
| `src/host/default-workspace.mjs` | **17** | 7 | 1 |

## 4. `defect-family-loop`（12-03 落地）的实证复盘：两项证伪均已触发

`2026-12-02-prevention-odds` 押注「以缺陷家族取代防线/文件/卡作为预防单位」，并在 `2026-12-03` 落地 `defect-family-ledger`、`family-oracle-pilot` 与 `probe-evidence-rule`。48 小时后的实测数据：

1. **家族账本机制 24 小时失活**：`probes/analyze/defect-families.json` 范围停在 `BUG-337..BUG-424`；此后的 **123 张归档缺陷（`BUG-425..547`）中，123/123 的 frontmatter 全为 `family: none`**（全仓 538 张卡中非 `none` 的 `family` 数量为 **0**）。原因：`tools/backlog/templates/bug.md` 默认 `family: none`，无任何 gate 或 `backlog:move` 校验要求新卡归族。
2. **F1 试点 oracle 在 48 小时内被同族击穿**：`prevention-odds` §6 明确写下可证伪点——「同族 60 天内不再出新卡」。但 12-05 的 `BUG-533`（`pendingHitl` 在 `candidate_selection=build_alternatives` 后隐藏待审卡）直接命中 `F1: projection-writer-sync`。查看 `probes/e2e/consistency.mjs:159-188` 可见：oracle 的完备性检查仍采用手写 3 条 `if (phase === ...)` 分支，而不是从写者 `DECISION_PHASES` × `decisionRejection` 自动穷举，导致 oracle 复刻了读者的同构遗漏。
3. **整机回归车道归零**：`pnpm probe:escape-rate` 输出 `regression lanes: spec=333 e2e=118 checks=51 wholeClient=0 entry=0 mutant=0`——在全部 538 张卡中，**0 张**将永久回归沉降到 `dsh-whole-client.vitest.ts` 或 `entry` 车道；哪怕是 `BUG-425`（DSH `InputFacade` 签名）和 `BUG-546`（DSH `LayoutController` 方法名）这样纯粹的宿主契约缺陷，永久回归仍然写回了假 `ctx` 的 `cockpit-*.spec.mjs`。

## 5. 六组典型「全绿漏网」现场证据

| 现场 | 缺陷卡 | 交付时全绿的检查 | 真正致盲原因 |
|---|---|---|---|
| **1. 假 Stub 自证** | `BUG-546`（11-26 埋入，12-05 才在真机发现） | `cockpit-client.spec.mjs`、`static-shapes`、`test:client:whole` 全绿 | 源码写 `if (typeof layout.openMainPanel === 'function')` 静默吞掉；`cockpit-client.spec.mjs` 自己造了一个带 `openMainPanel` 的假 `layout`；真实 `vendor/dsh` `LayoutController` 只有 `selectPanel` |
| **2. 假 Stub + 存在性先红** | `BUG-425`(P0)、`BUG-435`、`BUG-547` | `2026-12-04-concierge-intake-ui-and-lead-triage` Delivery Record 135 项全绿 + `test:client:whole` 全绿 + 3 张截图 | 先红仅测到 `ERR_MODULE_NOT_FOUND`；fake `inputActions.insertText(text)` 仅 1 参，未测真实 `InputFacade.insertText(text, span)`；`dshIcon` 缺图标返回 `null`；3 张截图都是 1280/960px 静态图，从未点过导入按钮或跳转按钮 |
| **3. 静态 DOM 与窄屏盲区** | `BUG-433`(P1)、`BUG-434`、`BUG-515`(P1) | `dom-replay.mjs` 绿、`cockpit-studio.spec.mjs` 绿 | `dom-replay.mjs` 只在孤立 505px `<div>` 里渲染 `decisionDocument`，从不渲染真实 DSH `[data-composer-card]`（390px 重叠 13px）；`cockpit-studio.spec.mjs` 只做单次静态渲染，从未在同一挂载实例里切换 `runPath` |
| **4. 合成玩具样本自测自证** | `BUG-430`(P0)、`BUG-437`(P0)、`BUG-440`(P0) 等 19 张 | `2026-12-04-intake-ingest-and-convert` 全绿、`ingest.spec.mjs` 绿、`baseline-guard` 绿 | 用写解析器的同一代理手造 20 行合成 PDF/DOCX 字节，并称其为 "real PDF bytes"；`baseline-guard` 放行 `ingest-pdf.mjs` 新文件 `maxUncovered: 108`；真实 Chrome `printToPDF` 一跑即炸 |
| **5. 正则黑名单打地鼠** | `BUG-514 → 520(P0) → 538(P0)`、`BUG-518 → 522`、`BUG-486/487 → 540` | `tests/hitl/hitl.spec.mjs`、`egress.spec.mjs` 每轮均 `prove-red` 绿 | 试图用 `ANSWERS_SHELL_MUTATION_RE` 拦截拥有任意 `bash`/`pwsh` 的代理；修完 `cat >` 立刻被 `human/./ANSWERS.json`、`ln -sf`、`python3 -c` 和 workspace 相对路径绕过 |
| **6. 模型面与门禁脱节** | `BUG-543`(P1)、`BUG-544`、`BUG-545`、`BUG-497`、`BUG-512`、`BUG-513` | `presets.spec.mjs`、`carrier-consistency.spec.mjs`、全部 `gates/*.spec.mjs` 绿 | `synthesize/SKILL.md` 教 Lead 写 `id` / `basis refs` / `plan effect`，而 `gates/assessment.mjs` 强拒非 `d-id` / `basis_refs` / `plan_effect`；所有门禁测试都用手写合法夹具，从未把 `SKILL.md`/`scaffold/templates/` 当可执行输入跑过 `bsim check` |
