---
topic: six-dimension repo cleanup
intent: Find and fix documentation/code disclosure, layering, context rot, test-asset, and feedback-path gaps after repeated iterations.
---

# 六维大扫除 — fresh-agent 审计与清理（2026-10-27）

- date: 2026-10-27 (Asia/Shanghai)
- kind: **review snapshot**，不是权威；引用前先复跑
- scope: `vendor/`、`runs/`、`runtime/` 之外的全部 live carrier；`_backlog/_archive` 只作为历史抽查
- method: 单 agent 通读 + 实跑 + 真实页面探针；每个结论带命令输出或文件路径

## 实际跑过什么

| 检查 | 结果 |
|---|---|
| `pnpm verify` | PASS，13 gates |
| `pnpm test` | PASS，567/567（第二轮末次） |
| `pnpm test:coverage` | 94.99 行 / 79.22 分支 / 95.31 函数；floor 90/75/90 保持 |
| `pnpm openspec:check` | PASS |
| `pnpm backlog:status` | 清理前 10 个 live bug（全部已修）、0 live issue、14 个 active trigger、0 in-flight change；清理后 live cards 为 0 |
| `node probes/e2e/session.mjs` | 真实 GUI + Chrome + 模型轮次完成，页面出现 `BIZSIM-E2E-OK`；页面从 `case-haitai-lead` 自动切到 `cockpit-smoke`，session cwd 精确匹配；`runtime/e2e/autoselect/report.json` |
| `node probes/e2e/page-replay.mjs` | 无 prompt/模型打开既有 session 的 Decision 视图，`FINAL` 可见并截图；`runtime/e2e/replay2/report.json` |
| `bsim trace runs/case-haitai-lead` | 1721 events、12 turns / 312 steps、7 tool errors；能定位到最后一次 tool error |
| `bsim trace --orphans [--json]` | 同一 workspace 下列出 20 个未绑定 session；JSON 报告用于脚本化，仍不自动删除 |

## 评分

| # | 维度 | 等级 | 一句话结论 |
|---|---|---|---|
| 1 | 文档/代码的清晰度与渐进披露 | **A−** | 路由链和 `Read when` 已成型；但索引有一处过期，代码侧缺一张 `src` 地图，测试侧只能按目录猜 |
| 2 | 代码与测试的结构层次 | **A−** | 分层干净、无反向 import；`client.js` 有分段地图，`tests/lib` 用地图+D74 明确保留平铺 |
| 3 | 文档-执行-验收整体结构 | **A** | 权威链、L0–L4、spec-trace 1:1 都在；122 条 requirement 现有 122 个不同 proof |
| 4 | 上下文腐化/偏移 | **B** | 三处 footer/表格断裂 + 单状态源与索引过期 + 10 个已修 bug 仍留在 live 池；守卫只覆盖了 decisions，没有覆盖同类文件 |
| 5 | 测试资产的组织与覆盖 | **A−** | 567 个测试、覆盖率 94.99/79.22/95.31；document-layer replay 与弱门分支已补 |
| 6 | 反馈通路（日志/端到端/复现） | **A−** | 真页面可自动选 workspace 并完成轮次；document-layer replay 无模型；full-page replay 仍需 session selector |

## 发现与证据

### 1. 文档/代码渐进披露

**成立的部分。** `AGENTS.md`（104 行）只做路由；`docs/00-index.md` 用 23 行“问题 → 读哪里”收口；`docs/design`、`docs/guides` 每篇都有 `Read when:`；case 手册 59 行且明确“只读 skill 点名的文件”；skills 20–55 行。这是可用的预算式披露，不是把所有内容塞进入口。

**问题。**

- `docs/00-index.md` 把 `40-cockpit` 描述为 “UI, deferred to P5”，但 cockpit 早已落地（D28/D29、`docs/design/40-cockpit.md`、client tests）。索引是入口地图，这种过期描述会把 fresh agent 引向错误判断。→ 本轮已修。
- `docs/guides/61-run-playbook.md` 的 `## See also` 出现在文档中部，后面还有 “Failure, block, and rerun” 和 “Bounded public research” 两节；读者按 footer 停车会漏掉后半篇。→ 本轮已修。
- `docs/design/45-cockpit-copy.md` 没有 `## See also`，`docs/design/80-case-data.md` 用的是 `## Links`；而 `00-index` 自己声明“每个 docs 文档以 final `## See also` 收尾”。→ 本轮已修，并加了结构测试。
- 代码侧没有 `src` 级地图：`src/lib` 30 个模块、`scripts/bsim/commands` 15 个文件只能靠 `ls` 和 import 探索。→ 本轮新增 [`src/README.md`](../../../packages/bizsim-pack/src/README.md)，并用测试防止新模块漏登记。
- `probes/cdp/README.md`、`probes/session/README.md`、`checks/audit/README.md` 原先没有 live 入链（只能靠目录浏览）；`probes/README.md` 现在直接链三个子目录，`checks/README.md` 链 `audit/`。→ 本轮已修。

### 2. 代码与测试的分层

**成立的部分。** `cli.mjs` 只做命令表，`commands/*` 只做编排，`src/lib/*` 拥有逻辑，`gates/` 一文件一门；`src` 不 import `scripts`，`lib` 只向下依赖 `state/paths/ledger`。`tests/contracts/module-surface.test.mjs` 还把公共 export 钉死，属于“层次 + 接口”双约束。

**问题。**

- `src/client/client.js` 1516 行，`window.__ModuleLoader__.load` 单文件包裹；本轮补了顶部段落地图（字典 → host bridge → primitives/shell → pure helpers → surface → registration）和六个段头注释，未拆文件（要动构建链）。
- `tests/lib` 43 个 `*.test.mjs` 平铺，文件名可读但发现成本高；`tests/helpers/run.mjs` 519 行同时承担 basis/assessment/panel/PEV/final 的构造。→ 本轮在 `tests/README.md` 增加“按关注点找 suite”的表，未移动文件（移动会牵动 `docs/spec-trace.md` 的 proof 路径和相对 import，收益不抵风险）。
- `tests/` 的顶层分类比上一轮更干净：`checks/`（dev gate）与 `contracts/`（产品契约）已分开；但 `cli.test.mjs` 仍同时承担 25 个命令/flag 的“一命令一测”，文件 465 行。可接受，暂不动。

### 3. 文档-执行-验收整体结构

**成立的部分。** 权威链明确（specs > docs > _backlog），产品门与仓库门分开，L0–L4 各有 owner 和最小检查，`docs/spec-trace.md` 的 122 条 requirement 全部有 proof，`tests/contracts/spec-trace.test.mjs` 每次跑都校验 1:1 和 proof 文件存在。

**问题。**

- `docs/spec-trace.md` 被历史追加写坏成三段表：第 101、115 行有空白断行，第 121–130 行的说明和 `## See also` 插在表中间，最后 16 行又落在 footer 之后。机器还能 parse（测试按行过滤），但人看到的表是碎的。→ 本轮按 capability 重排为一张连续表，说明移到表后，footer 收尾。
- 6 条 cockpit 需求曾共用同一个 proof 名称，另有 8 组 2:1；`spec-trace.test.mjs` 只检查“test 文件里包含这个字符串”。本轮拆出命名子测试并重映射，122 条 requirement 现在各有 122 个不同 proof（`docs/spec-trace.md`）；CHARTER §4 的“test 名称不等于断言”仍是诚实 limit。
- `checks/README.md` 曾写 “Real-entry L1/L2 smokes are not implemented”，但 L1 的 `probes/e2e/session.mjs`、L2 的 keyless `release:smoke` 都已存在；fresh agent 会以为反馈面是空的。→ 本轮已改为准确表述。

### 4. 上下文腐化/偏移

**明确腐化。**

- 三处“在 footer 后继续追加”的断口：`docs/spec-trace.md`、`docs/guides/61-run-playbook.md`、`_backlog/triggers.md`。triggers 的第 25–26 行说明插在 T-016 和 T-017 之间，T-017–T-019 落在表外；`backlog:status` 还能读到它们，所以机器不报错，人读会漏。→ 本轮全部修复。
- `README.md` 的单一状态源仍写 “Open: ... a fresh end-to-end BP under the current gates (T-004)”，而 `_backlog/triggers.md` 的 T-004 已在 2026-10-23 resolved，`docs/evaluation.md` 也记录了 2026-10-26 的 controlled run；真正未完成的是“clean single-session rerun”。状态源过期比普通文档过期更贵。→ 本轮改为准确表述。
- 10 个 2026-10-26 的 bug 全部是 `状态: 已修`，但仍在 `_backlog/bugs/` live 池，`backlog:status` 把它们列成 “Live cards”；按 `_backlog/README.md` 的生命周期，修好的 bug 应进 `_archive/bugs/`。→ 本轮全部归档，live cards 归零。
- `docs/00-index.md` 的 “History” 仍指向 2026-10-22 的 fresh-agent sweep；本轮新 review 才是最新。→ 本轮更新。
- 守卫盲区：`docs/decisions.md` 早有“表必须连续”的测试（D13 的教训），但 spec-trace / triggers / See-also 没有同类守卫；`stale-phrases.test.mjs` 只匹配固定短语，抓不到“deferred to P5”这种语义过期。→ 本轮新增 `tests/contracts/doc-structure.test.mjs`，把“docs 页必须有 final See also”“治理表必须连续”“src map 必须覆盖模块”变成可执行约束。

**未构成腐化的部分。** TODO/FIXME 扫描仍是领域词（`Out Of Scope`、`TBD` 是 gate 的拒绝词），没有脚手架残留；`openspec/specs` 与 `docs/spec-trace` 的 requirement 集合一致；`_dist/安装手册.md` 的版本/包名/基线由 `pnpm verify` 钉住。

### 5. 测试资产

**成立的部分。** 567 个 keyless 测试，类型覆盖 unit（`tests/lib`）、契约（`tests/contracts`）、CLI 序列（`tests/cli`，含 init→closed）、安装/发布（`tests/installation`、`checks/` 负例）；覆盖率 94.99/79.22/95.31，高于 floor；spec-trace 1:1 由测试守，且 122/122 proof 不再共用。

**问题。**

- 没有浏览器 DOM 回归：cockpit 的验证主要是“把 bundle 放进 fake loader，断言注册/字符串/样式”，不是渲染一棵真实 DOM。e2e 探针需要模型和 Chrome，不进 `pnpm test` 是合理设计，但意味着 UI 回归只能靠人工观察。
- `T-005`（model-free replay）仍是 active trigger：页面症状的复现离不开模型调用，违反“失败必须可低成本复现”的理想。
- 弱覆盖门：`gates/review.mjs` 行覆盖 72.73%，`gates/scenario.mjs` 78.18%，`gates/sources.mjs` 85.71%；`scripts/bsim/commands` 的分支覆盖多在 42–60%。这些不是“没测”，而是错误分支/边界没测满。
- e2e 探针此前没有单元测试；workspace 预检是隐式行为。→ 本轮把预检抽成 `probes/e2e/preflight.mjs`，加 2 个测试；并给探针加了“已注册 workspace 菜单自动选择”，实跑通过。

### 6. 反馈通路

**成立的部分。** 真实页面链路是通的：本次实跑真的启动了 dev GUI、Chrome、输入框、模型轮次，页面出现 `BIZSIM-E2E-OK`，session log 的 cwd/preset/answer 与页面能对上；失败时保留 `report.json`、`failures/<ISO>.json` 和 `.failed.png`。`bsim trace` 能从真实 session log 投影出 events、turns、tool errors、last assistant、last tool error，`--events`/`--orphans` 也能用。这些不是“应该有”，是本次跑出来的。

**问题。**

- **workspace 绑定靠页面记忆。** 修复前带 `--workspace runs/cockpit-smoke` 运行时，轮次会发到页面记住的 `case-haitai-lead`，最后才判红并留下 orphan。→ 本轮改为输入前预检；若目标已注册，则打开 workspace 菜单点击对应行，成功后精确匹配 cwd；未注册则拒绝。实测成功：`runtime/e2e/autoselect/report.json`（cwd 精确匹配）；拒绝：`runtime/e2e/autoselect-fail/report.json`（`session: null`）。
- 自动化只能选择**已注册**的 workspace：页面菜单由 host 的 workspace registry 提供；不在菜单里的新目录仍需人工通过 native picker 注册。探针对此明确拒绝，不假装能选。
- `--chrome-profile` 的持久化是隐式前提；现在默认 profile 的记忆会先被校验/纠正，无法纠正就在输入前 fail-fast。
- orphan 会累积：`trace --orphans` 在一个 case 下列出 20 条。→ 本轮加了 `--orphans --json` 与文档化策略：列出 id/mtime、永不自动删除、不写入 case；清理仍是人的决定（T-018 只管 case retention）。
- 报告里的 `preset` 字段读的是“新任务 chip”，不是运行中 session 的 preset；本次页面显示 `Standard mode`，而 session log 是 `lead`。字段名会误导。→ 本轮改名为 `presetSeat`，并明确 `sessionPreset` 才是权威。

## 根因（不是单点）

1. **追加写的惯性**：新内容总往文件末尾加，footer 成了“看起来像结尾”的位置；三次断口都是这个形状。
2. **守卫按文件写，不按不变量写**：decisions 有连续性测试，spec-trace/triggers 没有；修复应抽成通用“footer 最后 + 表连续”。
3. **状态散在散文里**：README 的 Open 列表、00-index 的描述、checks/README 的能力声明，都没有和 triggers/evaluation 做一致性检查。
4. **生命周期最后一步靠人记得**：bug 的 `已修` 状态有了，归档动作没人做；`backlog:status` 只报 live，不提醒“已修未归档”。
5. **e2e 的隐式状态**：Chrome profile 记忆 workspace，探针却把“页面当前 workspace”当成“我指定的 workspace”；现在先纠正/拒绝，再发轮次。

## 已落地（两轮）

| 修复 | 文件 | 验证 |
|---|---|---|
| spec-trace 重排为单表、按 capability 分组、footer 收尾 | `docs/spec-trace.md` | `spec-trace.test.mjs` 2/2；结构测试 |
| triggers 表恢复连续，说明移到表后 | `_backlog/triggers.md` | 结构测试；`backlog:status` 仍读到 T-017–T-019 |
| playbook 的 See also 移到文末 | `docs/guides/61-run-playbook.md` | 结构测试 |
| 45/80 统一 final See also；00-index 修正 cockpit 描述 | `docs/design/45-cockpit-copy.md`、`80-case-data.md`、`docs/00-index.md` | 结构测试；docs-links |
| 新增 docs 结构守卫 | `tests/contracts/doc-structure.test.mjs` | 3/3 |
| 新增 src 地图并防漏登记 | `packages/bizsim-pack/src/README.md` | `doc-structure` 第 3 条 |
| tests 增加“按关注点找 suite” | `tests/README.md` | 文档检查 |
| README 状态源对齐 T-004/触发器和 evaluation | `README.md` | 人工核对；verify |
| checks README 不再声称 L1/L2 未实现 | `checks/README.md` | verify |
| 10 个已修 bug 归档 | `_backlog/_archive/bugs/*` | `backlog:status` live cards 0 |
| e2e 输入前 workspace 预检 + 自动选择已注册 workspace | `probes/e2e/session.mjs`、`preflight.mjs` | 单测 2/2；成功报告 `runtime/e2e/autoselect/report.json`，拒绝报告 `autoselect-fail/report.json` |
| e2e 报告字段 `preset` → `presetSeat` | `probes/e2e/session.mjs`、`README` | 实跑报告字段 |
| probes/checks 子 README 入链 | `probes/README.md`、`checks/README.md` | docs-links |
| proof 粒度：6 条 cockpit + 8 组 2:1 全部拆开/重映射 | `tests/contracts/cockpit-client.test.mjs`、`tests/cli/*`、`tests/lib/*`、`docs/spec-trace.md` | 122/122 requirement 各有不同 proof |
| 弱门覆盖：review/scenario/sources 的错误分支 | `tests/lib/human-control.test.mjs`、`scenario.test.mjs`、`sources.test.mjs` | review 100%、scenario 97.27% 行、sources 99.07% 行 |
| sources gate 在 BASIS 缺失时不再 `gate crashed` | `packages/bizsim-pack/src/lib/gates/sources.mjs` | 新负例断言 `missing basis/BASIS.md`，不出现 crash |
| client bundle 分段地图 | `packages/bizsim-pack/src/client/client.js`、`README` | 19 个 client 测试通过 |
| orphan session JSON + 不删除策略 | `scripts/bsim/commands/ledger.mjs`、`70-feedback-and-traces.md` | `tests/cli.test.mjs` JSON 断言 |
| tests/lib 保留平铺的显式决定 + 地图 | `tests/lib/README.md`、`docs/decisions.md` D74 | doc-contract 13/13 |
| model-free document-layer replay | `tests/contracts/cockpit-documents.test.mjs`、client exports | 3/3；无 Chrome、无模型 |
| full-page model-free replay | `probes/e2e/page-replay.mjs`、`probes/e2e/README.md` | 实跑 `runtime/e2e/replay2/report.json`：ok、sessionClicked、decisionClicked、PNG；无 prompt/模型 |

## 保留的诚实边界（非未修复项）

1. **浏览器 DOM 回归**：document-layer 是 fake React 树，不是真实 DOM；真实页面仍由 `probes/e2e/session.mjs` / `page-replay.mjs` 观察，不进 `pnpm test`。要变成 gate，需要一个能在 CI 里跑的无模型 Web 构建 + session fixture，属于后续独立 change。
2. **proof 语义**：122/122 已经一 requirement 一 proof 名称；`spec-trace.test.mjs` 仍只检查名称存在于文件，不解析断言内容（CHARTER §4 的诚实 limit，不是本轮可解的）。
3. **页面级 replay 的前置**：`page-replay.mjs` 需要一个已存在的 session 标题；新 case 没有会话时仍需先用 `session.mjs`/页面产生一次轮次。这是证据来源的前置条件，不是漏实现。

## See also

- 入口链：[AGENTS](../../../AGENTS.md)、[00-index](../../../docs/00-index.md)
- 验收面：[evaluation](../../../docs/evaluation.md)、[spec-trace](../../../docs/spec-trace.md)
- 反馈与 trace：[70-feedback-and-traces](../../../docs/design/70-feedback-and-traces.md)
- 探针：[probes](../../../probes/README.md)
