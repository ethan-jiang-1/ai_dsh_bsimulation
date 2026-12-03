---
status: 已结
opened: 2026-12-03
type: Task
review: agent
reviewed: 2026-12-03
reviewer: subagent:27eff27d-4fe8-4dd2-ac42-05f2231dae11
review_note: AC1: pnpm verify --strict-warnings PASS (23 gates, 0 warnings); AC2: pnpm test:coverage + pnpm posttest:coverage PASS (host 96, client 31); AC3: pnpm export-dist + pnpm test:mutants --record-baseline PASS (54/54 killed); AC4: pnpm test:client:whole, pnpm test:page, pnpm probe:eval -- --self-check, pnpm handoff --json PASS; AC5: verify --strict-warnings, pre-push test:coverage parity, archive-change structureFn & settlementNotice, AGENTS/dev-loop landed
---

# Issue: 全绿基线回归与防绿转黄/红工程劳动纪律

## 问题与期望结果

只读 12 维接手体检暴露出一个反复出现的工程现象：**仓库原本曾通过全量基线检查，但在后续多轮功能与缺陷迭代中，逐渐从全绿退化为多处黄灯与红灯**（初评 27/36、开发就绪 B、发布就绪有缺口）。

本 issue 同时承担两件事：
1. **显性化本次全绿修复台账**：把诊断暴露的所有缺口、工作区已调内容、仍待补齐内容、以及人工门禁边界（`T-023` L4 人工走查、`T-024` npm 发布、`T-027` 实机模型重录）全部显性入账，不再无单直调；
2. **沉淀“防绿转黄/红”的工程劳动纪律与自动化护栏**：剖析为何本地 `pre-commit` / `pre-push` 看似全绿却仍把红黄债带进后续提交，并设计低摩擦、不可绕过的防漂移机制。

期望结果：
- 仓库静态门禁、全量测试 + 覆盖率底线、变异基线、分发制品清单、全端/DOM 冒烟回到 **0 error / 0 warning 全绿**；
- 同步落下一套可持续的工程劳动纪律（本地钩子与 CI 对齐 + 警告可见度/收口门禁 + 变更前立卡约束），阻止后续开发“写着写着又变黄变红”。

## 当前情况

### A. 诊断发现的既有缺口（基线状态）

1. **分发清单严重滞后（红）**：`checks/release/artifact-manifest.json` 停留在 `da6c411e`，相对当前 HEAD 滞后 77 个 `packages/bizsim-pack/` 源文件变更；`pnpm verify` 的 `release` 门禁报 2 errors。
2. **宿主测试覆盖率 12 个文件突破基线上限（红）**：`checks/quality/coverage-baseline.json` 停留在 `1eb3be34`（11-29），之后代码新增的错误分支/防御分支未补单测，导致 `node checks/verify/coverage.mjs` 失败（涉及 `src/index.js`、`src/lib/{calc,paths,write,state,session-log,trace}.mjs`、`src/cockpit/cases.mjs`、`src/host/{workspace,session-link}.mjs`、`scripts/bsim/commands/{doctor,start}.mjs`；client 端 31 个文件已通过）。
3. **变异基线滞后（红）**：`tests/checks/quality/mutants.test.mjs` 与打包摘要不同步，需全绿后执行 `pnpm test:mutants --record-baseline`。
4. **并发测试在并行高负载下存在时间片抖动（红/黄）**：`tests/cli/concurrency.e2e.mjs` 单跑 13/13 通过，但在 `pnpm test:coverage` 并行负载下 `hold(runDir, 1000)` / `hold(runDir, 800)` 先超时。
5. **非阻塞黄灯长期累积（黄）**：
   - `docs/reference/decisions.md` 达 `15,867 B`（超出 `15,360 B` 软目标，产生 `ledger-routing` warning）；
   - `tests/checks/eval/eval-self-check.test.mjs` 含字面量测试会话 ID 触发 `hygiene` warning；
   - `runtime/` 遗留 8 个未登记孤儿目录/脚本；
   - 文档漂移：`AGENTS.md` / `docs/engineering/dev-environment.md` / `tools/dev/README.md` 仍写已过时的 Web 构建阻断与旧安装参数；`docs/distribution/pack-conformance.md` 对 `src/index.js` 的 `Config` schema 描述过时；`docs/engineering/dev-loop.md` 的 push 阶段漏列 `pnpm export-dist` 与 `pnpm test:client:whole`。

### B. 为什么每次都会“从绿写着写着变黄/红”？（从本仓历史实证看机制）

对照真实提交时间线（`coverage-baseline.json` 停在 `1eb3be34` 11-29 → `artifact-manifest.json` 停在 `da6c411e` 12-01 → `mutants/baseline.json` 停在 `6445eaf9` 12-02 → 当前 `221ba18c` 12-03，本地 `feat/profile-default-workspace-config` 已领先远端 187 commits）：

1. **核心机制——账期错位（每次提交/归档都显示绿，债务全拖到“很少跑的 push/CI”）**：
   - `pre-commit` 只跑 `verify:fast`（快、高频）；
   - `openspec:archive` 是本仓真正的“功能/修 bug 收口边界”，但它只跑 `openspec` 和 `doc-maps`，**既不核对 `coverage`，也不检查改包后的 `export-dist` / `mutants/baseline`**；
   - `pre-push` 本应兜底，但高频本地迭代时 187 个提交才会推一次，且 `pre-push` 里跑的是 `pnpm test` 而非 `pnpm test:coverage`，导致本地即使 push 也**完全漏检覆盖率基线**（只有 CI 跑 `test:coverage` 会红）。
   - 与前序 `_backlog/_archive/research/2026-12-02-prevention-odds/prevention-odds.md` 的互补关系：`prevention-odds` 解决的是“既有测试绿着但漏掉同类业务缺陷（F1–F6）”，本卡解决的是“**仓库明明已有能抓红黄的门禁（coverage/manifest/mutants/warnings），却没有在开发者的真实收口边界触发**”。
2. **工具“clean tree 悖论”诱发拖延**：`export-dist` 与 `test:mutants --record-baseline` 都要求工作树干净，开发者写完改包代码后无法当场一步刷新 manifest 和变异基线，必须分多次拆提交，自然就“先攒着”，最后累计 77 个文件滞后。
3. **防御性 `catch` / 卫语句逐个吃掉基线余量**：12 个超标文件几乎都是后续加的 `try/catch` / EACCES / ELOOP 防御分支或未清死代码（如 `src/cockpit/cases.mjs` 的 `emptyCase`），每次只多 2~6 行未覆盖，当时不运行 `coverage` 就看不见，几周后集体踩线。
4. **Yellow（`warning`）绿字静默放行**：[checks/verify/verify.mjs](../../checks/verify/verify.mjs) 遇到 `!` warning 依然输出 `PASS` 且总览行不报 warning 数（如 `decisions.md` 超 15,360B、`hygiene` 警告），黄灯无感累积，文档也随之跟代码脱节。
5. **并发测试贴边阈值 & 流程直接动手**：`concurrency.e2e.mjs` 800ms/1000ms 窗单跑过、高压并发必抖；本次诊断后未先立 issue 卡就直接调整部分文件，也缺乏机制沉淀。

### C. 工作区当前已调项（未提交，待本卡统筹验收）

已调整的文件（13 个已改文件 + runtime 清理）：
- 文档校准（5）：`AGENTS.md`、`docs/engineering/dev-environment.md`、`tools/dev/README.md`、`docs/distribution/pack-conformance.md`、`docs/engineering/dev-loop.md`
- 警告清零（2）：`docs/reference/decisions.md`（从 15,867B 压回 <= 15,360B，`ledger-routing` 警告已清零）、`tests/checks/eval/eval-self-check.test.mjs`（拆分测试字面量消除 `hygiene` 警告）
- 稳定性与前 5 个覆盖率文件补测（6）：`tests/cli/concurrency.e2e.mjs`、`tests/lib/method/calc.spec.mjs`、`tests/lib/host/host-apply.spec.mjs`、`tests/lib/host/host-workspace.spec.mjs`、`tests/lib/host/host-session-link.spec.mjs`、`tests/lib/run/paths.spec.mjs`（注：以上 `.spec.mjs` 新增用例尚待同步 `pnpm test:census`）
- 本地运行区清理：`pnpm runtime:clean -- --orphans --apply` 清理 8 个未登记孤儿目录/脚本（4.51 MB），保留被归档卡引用的目录及活跃 Chrome。

### D. 仍待完成项（目标全绿剩余工作）

1. 补齐剩余覆盖率缺口：`src/lib/state.mjs`、`src/lib/session-log.mjs`、`src/lib/trace.mjs`、`scripts/bsim/commands/{doctor,start}.mjs` 的缺口单测，以及 `src/cockpit/cases.mjs` 死代码清理/覆盖（`emptyCase` + `briefMetaOf`）。
2. 执行 `pnpm test:census` 同步套件计数，跑通 `pnpm test:coverage && pnpm posttest:coverage`（0 失败，且**严禁放宽** `coverage-baseline.json`）。
3. 执行 `pnpm export-dist` 更新 `_dist/安装手册.md` 与 `checks/release/artifact-manifest.json`。
4. 按防漂移定案落地“劳动纪律/护栏”改动（见 `## 方案与取舍`）。
5. 干净提交后执行 `pnpm test:mutants --record-baseline`、`pnpm verify`（0 error / 0 warning）、`pnpm test:client:whole`、`pnpm test:page`、`pnpm probe:eval -- --self-check` 与 `pnpm handoff --json`。

## 未决问题

1. **`pre-push` 是否直接切为 `pnpm test:coverage`**：若切换，每次 push 本地自动跑单测 + `posttest:coverage`（host+client 双底线），从源头消灭“推前绿、CI 红”；代价是每次 push 比纯 `pnpm test` 多约数十秒（`verify` + `coverage` + `mutants` 仍可在分钟级内完成）。
2. **`verify` 对 warning 的处理策略（防黄灯累积）**：
   - 方案 1：汇总行显式告警 `verify: PASS (..., N warnings)` + 在 `release` 门禁之外新增/启用 `STRICT_WARNINGS=1` 选项供 `pre-push` / CI 使用（对非 `skipPack` 警告设 0 容忍或明确豁免白名单）；
   - 方案 2：仅在 `verify` 汇总行醒目输出 warning 计数与摘要，不把软阈值变为硬失败，靠周期审计清零。
3. **`packages/bizsim-pack` 改动后的 `export-dist` 防遗忘节奏**：每次小改动重打 `.tgz` 太重，是否在 `openspec:archive` 前置检查或 `pre-push` 中严格依赖 `pnpm verify` 拦住未重打的 `artifact-manifest.json`（已在 `pre-push` 存在，需确保 `artifact-manifest` 在最后一次打包文件提交后立刻跟上，或在文档/checklist 明确“改 pack → 最后一个 commit 前跑 `export-dist`”）？
4. **OpenSpec 归属**：若只动文档/测试/hooks/工具脚本，走 `skip_specs: true` 的 1 个 Change；若同时清理 `src/cockpit/cases.mjs` 中的死代码 `emptyCase`，涉及打包源文件，按 `openspec/AGENTS.md` 需带 `--conforms-to`（附现有/新增回归证据）。

## 下一步

1. 与用户对齐 `## 方案与取舍` 中的**防漂移护栏档位**（尤其是 `pre-push` 跑 `test:coverage`、warning 可见性/strict 策略、以及 `cases.mjs` 处理方式）；
2. 补齐 `## Change map` 并将本卡从 `推敲中` 推进到 `待落地`，执行 `pnpm openspec:new` 建立正式变更包；
3. 按变更任务单完成剩余单测补齐、护栏落地、`test:census`、`test:coverage`、`export-dist`、`test:mutants --record-baseline` 与全门禁复跑；
4. 用 `pnpm openspec:archive ... --close` 同步归档本卡与 OpenSpec 变更。

## 方案与取舍

围绕“既把当前树修回全绿，又让后续迭代不再写着写着变黄/红”，提出两层配合方案（推荐组合见下）：

### 1. 本次全绿基线收口（一次性偿还当前技术债）
- 文档与实际工具链/契约对齐（已改 5 份，不放宽任何约束）；
- 测试补齐而不是放宽 `coverage-baseline.json`（受 `baseline-guard` 约束本就禁止退让）；
- 并发锁测试在高压并行下改用充裕 hold/wait 窗口，消除定时偶发失败；
- 统一运行 `export-dist` 与 `--record-baseline` 对齐当前 HEAD 制品与变异摘要。

### 2. 一步一步落地防“绿→黄/红”工程劳动纪律（分三步渐进，不堵死日常迭代）

原则：**不让 `pre-commit` 变慢**（日常草稿 commit 继续秒级过 `verify:fast`），而是把检查锚定到真正的“债务产生点 / 收口点 / 推送点”，按三步稳步升级：

| 阶段 | 防线 | 解决哪类漂移 | 具体做法 | 成本与防误伤边界 |
|---|---|---|---|---|
| **第一步：让黄红立即可见、本地=CI** | ① `verify` 显式汇报 warning 数 + `--strict-warnings` 开关；② `pre-push` 从 `test` 升级为 `test:coverage` | 黄灯静默累积；本地推绿但 CI 覆盖率红 | 修改 [checks/verify/verify.mjs](../../checks/verify/verify.mjs)（`PASS (23 gates, N warnings)`）与 [tools/dev/hooks/pre-push](../../tools/dev/hooks/pre-push)（改为 `pnpm test:coverage`，自动触发 `posttest:coverage`） | 日常 `commit` 零增加耗时；`push` 只比纯 `test` 多收集一次 `lcov`，直接和 CI 同口径 |
| **第二步：守住真正的收口边界（`openspec:archive`）** | 把“改包未对齐基线”从 187 commits 后拉回到每个 change 归档时拦截 | 本地连续提交不 push 时，覆盖率/打包清单/变异摘要默默腐烂 | 在 `openspec:archive`（或 `Delivery Record` 核对）与 `dev-loop.md` 收口节奏中：只要影响面含 `packages/bizsim-pack/**`，收口前必须跑过 `export-dist` + 相关覆盖率核对 + `test:mutants`，并以“先提交业务改动 → `export-dist` + `--record-baseline` → 提交基线”固化两步收口 | 只在每个 change 结束归档时触发，不影响过程中高频小提交，彻底破解 clean-tree 拖延悖论 |
| **第三步：增量编码铁律与黄灯清零棘轮** | ① `catch`/防御分支同步单测律；② 周期清零与文档口径同审 | 新加 `catch` 偷吃 `maxUncovered`；文档声明滞后于工具修好 | 在 `AGENTS.md` / `dev-loop.md` 固化：**新增 `try/catch` 或删旧分支时，必须补一条对应错误路径测试或删干净死代码**；对已归零的 warning（`decisions.md` 软上限、`hygiene`、`runtime` 孤儿），在 CI/`pre-push` 对非 `--skip-pack` 的 warning 启用 `--strict-warnings` | 写代码当下顺手补 5 行单测，远比事后一次补 12 个文件便宜得多 |

## 验收标准

- `AC1`（门禁零红零黄）：`pnpm verify` 全部门禁 `PASS`，且 `errors = 0`、`warnings = 0`。
- `AC2`（全量测试与覆盖率不降）：`pnpm test:coverage` 与 `pnpm posttest:coverage`（host 96 项 + client 31 项）全绿，`checks/quality/coverage-baseline.json` 无任何放宽。
- `AC3`（分发制品与变异基线同步）：`checks/release/artifact-manifest.json`、`_dist/安装手册.md` 与 `checks/mutants/baseline.json` 指向当前树且 `pnpm test:mutants` 全部击杀。
- `AC4`（端到端与评估面）：`pnpm test:client:whole`、`pnpm test:page`、`pnpm probe:eval -- --self-check`、`pnpm handoff --json` 全通过，`runtime:status` 无新增未登记孤儿。
- `AC5`（防漂移护栏落地）：确定的劳动纪律/钩子/门禁防线已写入仓库脚本与工程规范，并有对应门禁或测试验证；人工触发项（`T-023`/`T-024`/`T-027`）明确标注边界不越界冒充。

## Change map
- change_count: 1
- changes: `green-baseline-and-anti-drift`
- why_this_many: one coherent baseline recovery + anti-drift safeguard change (tooling/hooks/docs/tests + dead-code removal in cases.mjs conforming to cockpit/projection)
- not_split_because: baseline fixes and preventive guards share one verification closeout and delivery record
- landing_order: 1/1 (`green-baseline-and-anti-drift`)

## 落地关联

- change: `green-baseline-and-anti-drift` (archived 2026-12-03)
