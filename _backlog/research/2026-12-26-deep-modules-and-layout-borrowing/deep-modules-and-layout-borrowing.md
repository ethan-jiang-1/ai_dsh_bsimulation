---
topic: deep-modules-and-layout-borrowing
intent: 对照 pstack 02-deep-modules-and-layout 六份正文，回答本仓能借什么、不借什么；含三项只读实验与一个 Strong 深化候选，不授权实现
---

# pstack 02-deep-modules-and-layout 全仓对标：深模块词表、机械边界与热点巡检，借什么、不借什么

> 基线：`e3525694`（2026-12-26，`dsh-bizsim-pack@0.7.3`）。
> 逐条映射见 [2026-12-26-02-mapping.md](2026-12-26-02-mapping.md)；
> 证据台账见 [2026-12-26-repo-evidence-ledger.md](2026-12-26-repo-evidence-ledger.md)；
> fresh-context 巡检见 [2026-12-26-hotspot-walk.md](2026-12-26-hotspot-walk.md)；
> 复跑脚本在 [candidates/](candidates/)。
> 本轮只读：未改产品源码、测试、`openspec/`、`docs/`；未立 issue/change；未跑 live 模型。

## 0. 一句话总判断

**02 不能当「再加几道门禁」读。** 它一半是本仓已经更硬的既有物（`src/client/` 域分层 + 零环门禁、文档指针/预算/地图门禁、module surface pin、gate 红证台账），一半是**锁定 module 之后才许用的判断法**（deep-module 词表、四类依赖、Design It Twice、hotspot scan）。照搬它的 `modules-root` 目录规范会先撞上 40 个文件的强连通块与 4 条顶层反向依赖：本仓的 module 单位是文件、唯一 publish unit 是单包，不适合整套照搬。

真要动的只有一件：**热度最高的一处交接——shell 触碰判定 seam**。它是一个 Strong 的 deepening 候选；本轮只交候选，因为 02 自己的 INDEX 写着「本页不是自主重构驱动器」，公开 interface 的选择归人类。

## 1. 材料主脊与去重

`02-deep-modules-and-layout` 是六份正文（INDEX 宪章 + 五个分支路由），39,470 字节：

| 文件 | 主脊 | 本轮判定 |
|---|---|---|
| `INDEX.md` | deep-module 词表、六条公理、7 种伪架构 | 借词表；其余本仓已一致 |
| `deepening.md` | 四类依赖、SDK-style port、Replace don't Layer | 无锁定簇，不执行 |
| `design-it-twice.md` | fresh-context、互斥硬约束、≥3 套 interface | 无未决高杠杆 interface，不触发 |
| `directory-and-boundaries.md` | 路径深度定公私 + 5 条机械 import 规则 | **不借整套**（见 §4） |
| `repo-navigation-and-rules.md` | 机械 vs 判断、反 Cache、1 跳指针 | 本仓已落地，且更硬 |
| `hotspot-architecture-scan.md` | git log 热点 → fresh context → 候选只读报告 | **本轮执行了一次**（§5） |

**去重**：已归档的 [2026-12-07-agent-progressive-disclosure-and-modularity](../../_archive/research/2026-12-07-agent-progressive-disclosure-and-modularity/README.md) 已经合流过 `codebase-design` 词表，并落地了 client 域分层、dom-replay 拆分和文档预算。本轮不重讲它；只补 02 相对那轮的增量：**目录/导入机械边界、导航规则落位、hotspot 巡检、Design It Twice**。另外 [shape-data-and-evals-borrowing](../../_archive/research/2026-12-26-shape-data-and-evals-borrowing/README.md) 的 `GATE_LIST <= 32` 冻结是它自己的待拍板建议，不是一份已注册的合同——这里只当风险参照，不当禁令。

## 2. 本仓已经更强、不要重造

| 02 的主张 | 本仓已有什么 | 为什么更强 |
|---|---|---|
| 机械边界一定要有确定性检查 | [`verify-client-domain-graph.ts`](../../../checks/gates/verify-client-domain-graph.ts)（:143-247）：`contract/` ← `<domain>/` ← assembly，零 sibling 跨引、零环、零债（删 baseline 文件也算错） | 不是口头约定；`client/README` 是它的地图 |
| Interface 要小、要有明确 surface | [`tests/contracts/module-surface.spec.ts`](../../../tests/contracts/module-surface.spec.ts)：11 pin 7 个 module 的导出面；`verify-plugin-entry-exports` 把 Loader 入口钉死；`export-jsdoc` | 每次加导出都是一次显式 diff |
| 不用行数阈值控制膨胀 | [`code-discipline.md`](../../../docs/engineering/code-discipline.md)：33-43；complexity 棘轮、jscpd、client graph | 比「拆成小文件」更接近 02 自己的反伪架构 |
| 规则要有产物，不要散文 | 32 道 `GATE_LIST`；`checks/quality/gate-red-proofs.json` 每个 gate 命名一条会变红的测试；`baseline-guard` 防静默放松 | 「Pass→Fail→Pass 证咬合」在本仓是台账+变异体 |
| 文档要指针化、别抄目录树 | `AGENTS.md:5-17` 七行入口链；每篇 `docs/` 开头都有 `Read when`；`doc-maps`（17 张地图）双向对齐；`surface` / `docs-links` | 地图会自己烂的同事实已被门禁拦住 |
| 有预算的常驻上下文 | [`process.ts`](../../../checks/gates/process.ts)：128-142：AGENTS 100 行预算（现 54 非空行）、`_backlog/AGENTS.md` 55（现 53）、openspec 60（现 56） | 预算比「应该更短」可执行 |
| 单事实源、多上下文词表 | `CONTEXT-MAP` 三个上下文 + [`docs/glossary.md`](../../../docs/glossary.md) + `terms` gate；`openspec/specs/` 权威 | 比 02 的 GLOSSARY 多一套退休词登记 |

**本轮顺手做的 5 个导航体检**（全部通过，无一需要动作）：全部 `docs/**` 首屏 `Read when` 都在；全仓 Markdown 的本地链接扫（临时脚本）无孤儿；`AGENTS.md` 里出现的 `pnpm` 命令 14 个，13 个能在 `package.json#scripts` 找到同名脚本，`pnpm install` 是内建命令；无 `export *` barrel；`src/index.ts` 无任何源码 import（只有注释提到），不存在「深 import 绕过入口」。详见 [evidence ledger §4](2026-12-26-repo-evidence-ledger.md)。

## 3. 一个仅存在于文字里的「公开入口」：`brief.ts`

[`src/lib/brief.ts`](../../../packages/bizsim-pack/src/lib/brief.ts)：1-2 的注释说它是 "Public brief surface; ... a caller keeps one import"，33 行、6 段 re-export。但复跑 [`brief-facade-imports.mjs`](candidates/brief-facade-imports.mjs) 实测：

- import facade 的文件共 12 个，其中非测试 4 个：`cockpit/cases.ts`、`lib/pack.ts`、`probes/eval/fixtures.ts`、`scripts/bsim/commands/brief.ts`；
- 另有非测试文件直接 import `brief-core.ts`（8 个）、`brief-readiness.ts`（3）、`brief-render.ts`（1）、`brief-crosscheck.ts`（1）；测试也绕过 facade 直接取内部（`brief-core` 的 17 个 importer 里只有 8 个非测试）。

判定：**facade 不是被门禁守住的 seam，是一句靠自觉的注释**。这与 02 的 "Mechanical rule, not prose" 正好相反。但这不是 bug，也没有现成调用故障；本轮不把它起草成卡，只记录为「要留就立机械边界、要删就按 Deletion Test 删注释」的候选。见 §7 Q3。

## 4. 明确不借的两个整块

### 4.1 `modules-root` + 路径深度定公私 + 5 条 import 规则

原文假定：一个 `<modules-root>/<module>/index.ts + lib/` 的目录约定，外部与测试只能穿根入口。本仓是**单一 publish unit**（[overview「Repo shape」](../../../docs/architecture/overview.md)：102-105：「Do not pre-split」）、**文件即 module**：`src/lib/*.ts` 的 exported function 就是 interface，测试直接 import 文件接口（不是某个包的私有子目录）。强行 adopt 会先改出一个 `modules-root` 的壳，再处理一层无必要的 `lib/` 私有目录；**额外结构不产生 depth**（02 自己的第一法）。

**实验否决了「顺手加 no-circular」**：`import-graph-scan.mjs` 跑出 163 个源文件 / 944 条 value-only 静态边，强连通块 **3 个**（37 files、2、2）；把 `import type` 算上是 **40/2/2**（1,015 边）。最大的块几乎把所有 `lib` 门禁和 `state.ts`/`navigation.ts` 串成一团。顶层目录亦有 4 条天然逆向边（下 §5 E1）。这个 before 状态不能挂零债门禁；要上，得先把 40 文件解耦，这是一个新问题，不是 02 读物能顺手做的。

### 4.2 其余「没有触发器」的抽象

- **Ports / Adapters / 四类依赖**：本仓没有 remote-owned / true-external 依赖的适配层；`one adapter = hypothetical seam`，没有第二个真实 adapter 就不造。
- **Design It Twice**：只对高杠杆不可逆的 interface 使用。本轮没有待决 interface（候选 1 也还没到「选哪个」）。
- **「一次删掉旧浅层单测」**：本仓的测试多是 contract/回归测试；不能把 02 的「删旧 test」当通用指令。

## 5. 三个只读实验

### E1 · 全仓 import graph（`candidates/import-graph-scan.mjs`）

- **value-only SCC**：3 个（37/2/2）；**全静态（含 `import type`）**：3 个（40/2/2）。两类 2 环：`host/session-link.ts ↔ host/ask-receipts.ts`、`host/typed-tools.ts ↔ host/retry-breaker.ts`。
- **顶层矩阵**：`cockpit→lib` 81、`host→lib` 49、`hitl→lib` 19、`index→host` 11 …… 逆向只 4 条：`lib/tamper-audit.ts→host/trace-log.ts`、`lib/trajectory-diagnose.ts→{host/trace-log.ts, cockpit/process.ts, cockpit/studio.ts}`。
- 结论：client 之外没有任何已宣布的层规则；加一条「lib 不向上 import」今天就会红 4 条边 / 2 个文件，一个可做的小 issue 候选，但不在本轮（见 §7 Q2）。
- 附带：0 条 `export *` barrel；`src/index.ts` 无源码 import。

### E2 · 热点（`candidates/hotspot-churn.sh`）

`git log --since=2026-12-01 -- packages/bizsim-pack/src/**`，当前存在 TS：`hitl/egress.ts` 32、`lib/state.ts` 25、`host/workspace.ts` 25、`cockpit/routes.ts` 24、`lib/shell.ts` 22、`cockpit/projection.ts` 22、`shared/contracts.ts` 21 …… 完整表见 ledger §3。

### E3 · fresh-context hotspot walk（`hotspot-walk-02` subagent）

按 02 的 Hotspot Architecture Scan 协议：fresh context、只读、每个疑似做 **Deletion Test** + **Surface Reduction Test**、只给候选、不给接口代码。**3 个候选，1 个 Top**：

1. **Shell 触碰判定 seam（Strong）** —— egress 从 29 个 shell export 里 import 18 个（其中 17 个生产消费者只有 egress；`shellWriteTargets`/`scanShellWriteTargets` 另被 trace-log/tamper-audit/role-guard 用）；`shellCommandTouchesProtected` 的整段 traversal 却住在 `hitl/egress.ts:1229-1321`，heredoc/statement 下标配对横跨两个文件；2026-12-01 以来 16 个 commit 同触 `shell.ts` 与 `egress.ts`；测试直接 import tokenizer 内部（`shell-parser-edge-cases.spec.ts:7-16` import 9 个 helper）。
2. **Cockpit 投影 wire interface（Worth exploring）** —— `RunProjection` / `ProjectionData` / `ProjectionBrief` 三份声明 + `cockpit-surface-parity.spec.ts:132` 手写 4 个 mapper。
3. **Session→case 访问解析（Worth exploring）** —— 7 个公开入口回答「这个 session 的 case 是什么」，各自的 view/reset/single-run 策略不同。

**本轮唯一推荐**：候选 1。它公开面可以从 29 个语法 export 收成「按给定路径谓词问：这条 shell 触碰吗」这一个 interface（不是搬家）；Deletion Test 通过（删 shell 语法会散回 egress/role-guard/trace-log 三处）。未改任何代码；interface 拍板属人。详见 [hotspot-walk 记录](2026-12-26-hotspot-walk.md)。

## 6. 推荐动作

1. **研究定性**：本页结论 + `已定性`。没有要立即做的机械改动。
2. **不新加第 33 道门禁**：全仓 no-circular / 顶层分层的行为在证明「有净收益、有 before 方案」之前不启；已用 E1 给出 red 的规模。
3. **唯一候选行动**：候选 1 已先立为 2026-12-26-deepen-shell-touch-seam，2026-12-27 并入 [2026-12-27-shape-runtime-contracts](../../_archive/issues/2026-12-27-shape-runtime-contracts.md)。design 见 [shape-runtime-contracts design](../2026-12-26-shape-issue-consolidation-audit/2026-12-27-shape-runtime-contracts-design.md)；它已定（包括 shell seam 的 interface 建议），等 owner 点头后 `待落地` → `openspec:new`。
4. **顺带可立的小卡**：把 `brief.ts` 的「public surface」要么变成被机械检验的唯一入口、要么删掉这个说法；以及修正 `lib → host/cockpit` 4 条层反向边（这两个都还没到待落地）。

## 7. 要人拍板

- **Q1**：候选 1（Shell 触碰判定 seam）要不要走 Design It Twice？还是这轮就此打住？
- **Q2**：`lib → host/cockpit` 的 4 条层反向边 + 40 文件大环，是当作下一张 issue，还是继续 YAGNI 不动？
- **Q3**：`brief.ts` facade：收成真的唯一入口，还是删掉它的「public」说法？
- **Q4**：要不要把 02 的 deep-module 词表写进 `docs/engineering/code-discipline.md`（只作 review 语言，不进 glossary）？本报告倾向不写，因为已有 "shallow helper bags" 一句且没有读取失败。

## 8. 限制

- 只做静态只读核查 + 一次 fresh-context walk；**没有跑 `pnpm test`**。写完研究文件后跑过 `pnpm openspec:check` 与 `pnpm verify:fast`：30 gates PASS，skip `pack-artifact` / `pack-install`。未跑 live 模型。
- hotspot 的 churn 窗口选 `since 2026-12-01`（1397 commits，含 TS 迁移的 rename 噪声）；同文件的另一个窗口（最近 250 个 commit）在 ledger §3 附了排名，二者一致。
- 「40/2/2」「37/2/2」这类 count 都可由 `candidates/import-graph-scan.mjs` 原样复跑，数字已由主控复核；subagent 的个别数与主控计数有差时就地修正（egress-only 由 15 更正为 17）。
- 02 原文在 `~/mattpocock-skills/_for_coding_agents/02-deep-modules-and-layout/`，是**外部读物**，不进仓。引它的时候用文件名+节名；本仓内不需要维护它。
