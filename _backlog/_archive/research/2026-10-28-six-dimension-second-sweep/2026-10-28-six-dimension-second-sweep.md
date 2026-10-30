---
topic: six-dimension repo cleanup, second sweep
intent: Re-audit disclosure, layering, acceptance, context rot, test assets, and feedback paths after the 2026-10-27 sweep; fix the integrity gaps a fresh agent can still fall into.
---

# 六维大扫除第二轮 — fresh-agent 审计（2026-10-28）

- date: 2026-10-28 (Asia/Shanghai)
- kind: **review snapshot**，不是权威；引用前先复跑
- scope: `vendor/`、`runs/`、`runtime/` 之外的全部 live carrier
- method: fresh agent 通读 + 实跑 + 真实页面观察；每个结论带命令或文件路径

## 实际跑过什么

| 检查 | 结果 |
|---|---|
| `pnpm verify` | PASS，13 gates |
| `pnpm test` / `pnpm test:coverage` | PASS，646/646；96.07 行 / 85.06 分支 / 96.11 函数（floor 85） |
| `pnpm test:page` | PASS：真实 Chrome 渲染 client decision document；`runtime/e2e/dom/report.json` + PNG |
| `pnpm openspec:check` | PASS（在 verify 内） |
| `pnpm openspec:audit` | 75 archived，75 complete，0 incomplete |
| `pnpm backlog:status` | 0 live cards，0 in-flight change |
| `pnpm run release:smoke` | PASS：5 rows、shared、standalone 三段 |
| `probes/e2e/page-replay.mjs`（v9 case） | **真的打开了页面并渲染 Decision brief**：`report.surface=document`，截图 `runtime/e2e/audit-20261028b/decision-v9.png` |
| `probes/e2e/page-replay.mjs`（legacy case） | **按预期拒绝**：`surface=state`，错误为 “predates the decision brief”，不再 false green |
| `probes/e2e/session.mjs`（真实模型轮次） | PASS：页面出现 `BIZSIM-AUDIT-OK`，session cwd 精确匹配，1 turn / 0 tool error，3.0s |
| `bsim trace runs/case-haitai-lead` | 1721 events、12 turns / 312 steps、7 tool errors；能定位 last tool error |

## A− closeout（2026-10-28）

三轮落地把两个 B+ 维度抬到 A−：

| Phase | 交付 | 证据 |
|---|---|---|
| 1 | tests/lib 7 组；run helper 拆 bundle + barrel | 645 tests；archive 2026-10-28-test-tree-layering |
| 2 | 测试类型矩阵；错误分支；branch floor 85 | 646 tests；96.07/85.06/96.11；archive 2026-10-28-test-coverage-uplift |
| 3 | 真实 Chrome DOM gate；pnpm test:page；CI dom-smoke | report/PNG；archive 2026-10-28-real-dom-gate |
| 4 | client section/export 守卫 | archive 2026-10-28-client-section-guard |

最终六个维度均达到 A−；产品行为未变。
## 评分

| # | 维度 | 等级 | 一句话结论 |
|---|---|---|---|
| 1 | 文档/代码的清晰度与渐进披露 | **A−** | 入口链、`Read when`、src/tests 地图、case 60 行预算都在；`run-protocol` 829 行由 15 号 map 承接，D75 决定不按行数拆 |
| 2 | 代码与测试的结构层次 | **A−** | CLI→commands→lib→gates 干净、无环；helpers 已拆；tests/lib 按 7 组分层；client.js 是预构建 bundle 但有 section/export 守卫 |
| 3 | 文档-执行-验收整体结构 | **A−** | 权威链、L0–L4、122/122 spec-trace 都在；L1 依赖本机已构建 dist，是 fresh clone 的主要摩擦 |
| 4 | 上下文腐化/偏移 | **A−** | 腐化是局部的、已修；真正的根因是“事实写进散文，守卫只抓短语” |
| 5 | 测试资产的组织与覆盖 | **A−** | 646 个 keyless 测试、96/85/96；六类测试矩阵；真实 Chrome DOM gate（`pnpm test:page` + CI `dom-smoke`）；错误分支与 floor 85 |
| 6 | 反馈通路（日志/端到端/复现） | **A−** | 真页面 + 真模型轮次 + session log 对得上；本轮修掉 page replay 的假绿与 report 互相覆盖 |

## 发现与证据

### 1. 文档/代码渐进披露

**成立。** `AGENTS.md` 105 行只做路由；`docs/00-index.md` 用“问题 → 读哪里”收口；
`docs/` 每篇有 `Read when` 和 final `See also`；case manual 有 60 行/500 词预算测试；
skills 20–55 行；`src/README.md` 用 5 个入口 + 7 个 lib 组收口，`tests/README.md`
有“按关注点找 suite”。

**问题。**
- `docs/00-index.md` 漏了 `45-cockpit-copy.md`，而它是品牌/文案边界的 owner。→ 本轮补入。
- `checks/README.md` 的 gate 列表少了 `pack-artifact`/`pack-install`，且整张表没有
  `release/` 行；fresh agent 对照 `verify` 的 13 个 PASS 会以为多出来两个。→ 本轮补入。
- `packages/bizsim-pack/README.md` 和 `docs/guides/66-standalone.md` 仍用
  `dsh-bizsim-pack-0.1.0.tgz`，当前是 0.1.6。→ 本轮改成 `<version>` 占位并指向
  `_dist/安装手册.md`，避免每次 bump 再烂一次。
- `openspec/specs/run-protocol/spec.md` 829 行、41 条 requirement，覆盖 state、
  decisions、PEV、case identity、trace、export、publish、archive、research、calc。
  spec-trace 能一行定位，但直接读 spec 的人要扫 829 行。本轮新增
  [15-run-protocol-map](../../../../docs/design/15-run-protocol-map.md)，41 条按 6 个 concern 分组，
  并由测试守住 1:1；D75 决定按行为/owner 而不是行数拆，T-017 只是 trigger。

### 2. 代码与测试的分层

**成立。** `src` 不 import `scripts`，import 图 0 环；`cli.mjs` 只做命令表，
`commands/*` 只编排，`lib/*` 拥有逻辑，`gates/*` 一文件一门；`module-surface`
钉住公共 export。

**问题。**
- `sectionBody` 在 5 个 gate + `navigation.mjs` 各抄一份（6 份），`headerValue`
  在 assessment/pev/plan/final 各抄一份（4 份）。这是“平铺暴露”的典型：每个文件
  自带一份看似独立的小解析器，改一处边界就得改六处。→ 本轮收进 `md.mjs`，
  并补 `md.test.mjs` 的边界测试。
- `src/lib/brief.mjs` 从 569 行拆为 25 行 facade + `brief-core` 264 /
  `brief-readiness` 128 / `brief-render` 202；总行数因 import/header 略增，但每个
  seam 可独立读/测。拆后 render 82.52%、readiness 77.78%、core 87.20% 分支；
  `gates/authorize` 也补到 92.86%；剩余是 CLI/dev 错误路径，不是结构问题。
- `tests/lib` 43 个文件平铺是 D74 的显式决定，README 已按 8 个 concern 分组，
  本轮核对 43/43 无漏登记、无 phantom。移动会牵动 `docs/spec-trace.md` 的 43 条
  proof 路径，收益不抵一次大 churn；保留，但不再增加新的平铺文件。
- `tests/cli.test.mjs` 与 `tests/cli/` 同名双入口，是真实发现成本。本轮已并入
  `tests/cli/surface.test.mjs`，同步 7 条 spec-trace proof 路径、package globs
  和 tests 地图；`pnpm test` 583 通过。移动后 `tests/cli/` 是 CLI 套件的唯一入口。

### 3. 文档-执行-验收整体结构

**成立。** specs > docs > `_backlog` 的权威链明确；L0–L4 各有 owner 和最小检查；
`docs/spec-trace.md` 122 条 requirement 各有 1 个不同 proof；`pnpm verify`（结构）
与 `pnpm test`（行为）分开；product gate 与 dev gate 分开。

**问题。**
- L1 的默认路径需要 `vendor/dsh/apps/web/dist`，该目录被 submodule `.gitignore`，
  且 `dev/README.md` 记录 client bundle 步骤当前失败。fresh clone 能跑 L0，却可能
  卡在 L1。`--dsh-bin "$(command -v dsh)" --no-overlays` 是可用的替代路径，本轮
  已写进 README、evaluation 和两个 probe 的错误提示。
- `docs/evaluation.md` 的 “Not run: clicking the workspace control” 是 2026-10-25
  的历史范围；2026-10-27 的 autoselect 已能选择已注册 workspace。读快了会以为现在
  仍未验证。已在 L1 行补当前能力，历史段保持原样。

### 4. 上下文腐化/偏移

**明确腐化（已修）。**
- `docs/00-index.md` 把 2026-10-23 已关闭的 gap program 写成 “The active research
  program”，而 program README 和 `_backlog/research/README.md` 都写 “closed /
  Active programs: None”。这是入口地图里的状态腐化，fresh agent 会顺着它去读
  archive。→ 改为 closed，并保留历史链接。
- 同一段写 “The 40 changes before `shape-v2-closeout`”，实际是 43 个（44 个含边界
  本身）。`stale-phrases.test.mjs` 曾经用 `the 40 archived changes are shape v1`
  抓过一次，文档改写成 “The 40 changes...” 就绕过了。→ 去掉数字，改为 “The
  changes before ...”；D50/D51 的 “40” 也分别改为 “a growing change list” / “changes archived at
  the v2 boundary”，避免下一次再腐化。
- 两处当前命令仍用 0.1.0 tarball 名，当前版本 0.1.6。→ 改占位。
- D36 说 “there is no cockpit cases home”，D43 已让 cases home 落地。→ 在 D43
  记录 “supersedes D36's no-cases-home clause”，不改历史行。
- `README.md` 的 Open 写 “a clean single-session T-004 rerun”，但 T-004 在
  `_backlog/triggers.md` 已 resolved；真正未完成的是更强的 “clean single-session
  L4 rerun”。→ 改成 L4 表述，避免和 trigger 表打架。

**结论。** 不是全仓腐化，而是 **状态/数字/版本一旦写进散文就没有 detector**。
现有的 doc-structure 守卫能抓“footer 后追加”“表断裂”“src 漏登记”，抓不到
“active/closed”“40/43”“0.1.0/0.1.6”。这类事实要么链接单一状态源，要么不写数字。

### 5. 测试资产

**成立。** 583 个 keyless 测试，类型覆盖 unit（`tests/lib`）、contract
（`tests/contracts`）、CLI 序列（`tests/cli`，含 init→closed）、安装/发布
（`tests/installation`、`checks/` 负例）、dev gate 自身（`tests/checks`）。
95.35/81.21/95.59 高于 floor；spec-trace 1:1 由测试守；本轮新增 16 个测试
（decision surface 分类、报告留存、可移植路径、md helper 边界、brief 深度规则）。

**问题。**
- 弱分支：商品模块 `authorize` 92.86%、`brief-core` 87.20% 已达标；剩余低分支
  主要在 CLI/dev 错误路径（如 `commands/brief` 50%），不再追覆盖率数字。
- 没有真实 DOM/视觉回归：cockpit 的 keyless 验证是 fake React 树 + 字符串/样式
  断言；真实页面靠 `probes/e2e` 人工观察。`page-replay` 现在能无模型验证
  Decision 文档层，但仍需要一个已存在的 session。
- `tests/lib` 平铺已在上节说明；`tests/helpers/run.mjs` 519 行是共享 builder，
  承担 43 个 suite 的构造，暂可接受。

### 6. 反馈通路

**本轮最重要的发现：page replay 曾经假绿。**
- `runs/cockpit-smoke` 是 `run_schema_version: 7` 的 legacy case；Decision tab 显示
  “This case predates the decision brief; FINAL is available”。
- 旧探针在 `document.body.innerText` 里等 `--expect FINAL`；这条 fallback 文案本身
  就含 `FINAL`，于是报告 `ok: true`，截图却是 fallback。2026-10-27 的
  `runtime/e2e/replay2/report.json` 与本次第一次实跑都复现了这一点。
- 修复后：只读 `.bsim-doc`（渲染出的 brief），legacy/error/not-ready/no-workspace
  的 `.bsim-state` 直接判红并给出原因。实测：
  - v9 `case-haitai-lead` → `ok: true`, `surface: "document"`, 截图可见
    “Decision · case-haitai-lead / Conditional go”；
  - legacy `cockpit-smoke` → `ok: false`, `surface: "state"`,
    “Decision view rendered a state, not the decision brief...”。

**第二个发现：report 会互相覆盖。** 两个 probe 都把 JSON 写到
`<out-dir>/report.json`；同目录第二次运行会覆盖第一次的成功报告。本轮实测中，
一次 legacy 失败就把 v9 成功的 report 盖掉了。修复：每次运行同时写
`<out-dir>/reports/<ISO>.json`，`report.json` 只保留 latest；失败另有
`failures/<ISO>.json`。实测同目录保留 v9 成功 + legacy 失败两份。

**成立的部分。** 真页面 + 真模型轮次：页面出现 `BIZSIM-AUDIT-OK`，
`session-9f840692...` 的 cwd 精确匹配 `runs/cockpit-smoke`，1 turn / 0 tool error，
3.0s；`bsim trace` 能从同一份 log 投出 events/turns/tool errors/last tool error。
这些不是“应该有”，是本次跑出来的。

## 根因（不是单点）

1. **事实写在散文里，守卫按短语写。** “40” 被改写一次就绕过；active/closed 没有
   任何测试。修法不是再加一条短语，而是链接单一状态源或不写易腐数字。
2. **断言打在 body 上，而不是打在表面上。** 页面证据必须绑定到具体 surface
   （`.bsim-doc`/`.bsim-state`）；`FINAL` 这种全局词不能证明 brief 渲染。
3. **共享解析器被复制。** 6 份 `sectionBody`、4 份 `headerValue` 是“每门自带小工具”
   的惯性；收进 `md.mjs` 后，边界只需修一次。
4. **证据文件名不唯一。** 报告只写 `report.json`，默认“最后一次就是证据”；加上
   日期副本后，失败/成功都不再互相擦除。

## 本轮已落地

| 修复 | 文件 | 验证 |
|---|---|---|
| Decision surface 分类；legacy/error 不再假绿 | `probes/e2e/preflight.mjs`、`page-replay.mjs` | 单测 3 项；v9 实跑绿、legacy 实跑红 |
| 每次 probe 保留 dated report | `probes/e2e/report.mjs`、`session.mjs`、`page-replay.mjs` | `tests/checks/probe-report.test.mjs`；同目录两份报告 |
| `sectionBody`/`headerValue` 收进 md | `src/lib/md.mjs` + 6 个 gate/navigation 文件 | `md.test.mjs` 5 项；全量 583 |
| URL.pathname 可移植性 | 8 个 test 文件 + `portable-paths.test.mjs` | 新守卫通过 |
| brief 分支测试；删除未使用的 `hasProcess` | `tests/lib/brief.test.mjs`、`src/lib/brief*.mjs` | brief 22 项；全量 583 |
| brief 拆为 facade + 3 个 seam | `src/lib/brief-core.mjs`、`brief-readiness.mjs`、`brief-render.mjs` | brief 22 项 + `module-surface`；`verify` 13 gates |
| authorize 拒绝路径：missing state / legacy / no row / refuse / no basis | `tests/lib/human-control.test.mjs` | 分支 50% → 92.86%；全量 583 |
| CLI brief 的 no-brief 路径 | `tests/cli/brief.test.mjs` | 全量 583 |
| tests/lib 地图守卫：43 个 suite 不许漏登记 | `tests/contracts/doc-structure.test.mjs` | 583 通过；与 src map 同构 |
| 00-index：closed program、去 40、补 45；D50/D51 去数字 | `docs/00-index.md`、`docs/decisions.md` | `pnpm verify` |
| checks map 补 release/ 与两个 gate | `checks/README.md` | `pnpm verify` |
| 版本占位 + 构建阻塞说明 | 根 README、AGENTS、pack README、66 | `pnpm verify` |
| D43 标注 supersede D36 | `docs/decisions.md` | `pnpm verify` |
| README 的 T-004 表述改为 L4 | `README.md` | 人工核对 trigger 表 |
| CLI 测试并入单一目录 | `tests/cli/surface.test.mjs`、package.json、spec-trace | `pnpm test` 583；spec-trace 1:1 |
| run-protocol 阅读地图 + 1:1 守卫 | `docs/design/15-run-protocol-map.md`、`tests/contracts/spec-trace.test.mjs` | 41/41 一次且仅一次；583 通过 |
| D75：run-protocol 不按行数拆 | `docs/decisions.md` | 边界决定；T-017 仍为 trigger |
| e2e 前置检查 + none-surface 等待 | `probes/e2e/preflight.mjs`、`page-replay.mjs` | 缺依赖在 spawn 前失败；`none` 不早退；v9 实跑绿；583 通过 |
| 入口文档披露预算守卫 | `tests/contracts/doc-contract.test.mjs` | AGENTS/README/CHARTER/00-index ≤130 行；583 通过 |

## 仍然开放（按优先级）

1. **T-017 的 observable trigger**。D75 决定不按 829 行拆；等“second consumer”
   或“one run-protocol change has to pass two unrelated reviews”出现时再开 change。
   15-map 是当前阅读面。
2. **L4 clean single-session rerun**。这是人的/真实模型的长流程，不是本轮能补的
   静态证据；README 已如实保留 Open。
3. **P3a 完整 DSH 页面**。spike 被 onboarding/session cache 挡住；P3b 已提供真实
   DOM document gate，P3a 保留为后续观察，不冒充已覆盖。

## 已决定的边界（[D75](../../../../docs/decisions.md)）

- **run-protocol**：保持一个 behavior/ownership capability，不按 829 行拆；15-map
  + 1:1 guard 是阅读与新鲜度面，T-017 只是 trigger。
- **page evidence**：L1 是真实浏览器 probe，缺 dist/dsh/chrome 在 spawn 前 fail-fast；
  P3b 用真实 Chrome + React 渲染 client decision document（`pnpm test:page`，CI
  `dom-smoke`），不引入 jsdom。P3a 完整 DSH 页面仍待 onboarding/session fixture。
- **为什么不是 trade-off**：这两个都是边界决定，不是“文档太大就拆”或“为了 CI
  绿就造 DOM”的折中；真正剩余的长期项是 L4 clean run（人/真实模型）。

## 诚实边界

- 本轮没有重跑 T-004 的 clean single-session L4；只观察了 L1 页面/模型轮次和
  既有的 T-004 证据。
- 页面证据是本机 `runtime/` 下的 PNG + JSON；不跟踪，不替代 human review。
- 646 个测试不能证明 brief 的 prose 质量；spec-trace 仍只校验 proof 名称存在，
  不解析断言内容（CHARTER §4 的诚实 limit）。
- 本轮修复的是“可观测的假绿/腐化”，不是全仓语义新鲜度的自动保证。
- P3b 证明的是 client document/CSS 在真实 Chrome 中渲染，不是 DSH slot/host 的完整
  页面；完整页面仍由 `page-replay` 人工探针负责。

## See also

- 入口链：[AGENTS](../../../../AGENTS.md)、[00-index](../../../../docs/00-index.md)
- 验收面：[evaluation](../../../../docs/evaluation.md)、[spec-trace](../../../../docs/spec-trace.md)
- 反馈与 trace：[70-feedback-and-traces](../../../../docs/design/70-feedback-and-traces.md)
- 探针：[probes](../../../../probes/README.md)
- 上一轮：[2026-10-27 cleanup sweep](../2026-10-27-six-dimension-cleanup-sweep/README.md)
