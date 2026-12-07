---
topic: 2026-12-07-typescript-alignment-with-vendor-dsh
intent: 基于基线 bd8c2d7c 量化盘点 BizSim 全仓语言分布、假严格 checkJs 盲区、6 例由宽松 JS 引发的真实 P1 缺陷尸检，以及本仓独有的 5 大迁移约束与门禁爆炸半径
---

# BizSim 语言现状审计：宽松 JS 的质量账单与迁移爆炸半径（2026-12-07）

> 适用范围：**BizSim 本仓实证快照（基线 commit `bd8c2d7c`）**。跨仓语言宪法见 [dsh-plugin-language-and-ts-architecture.md](dsh-plugin-language-and-ts-architecture.md)；五仓横向对照与例外审查模板见 [cross-repo-adoption-and-exception-guide.md](cross-repo-adoption-and-exception-guide.md)。

---

## 1. 全仓与产品包语言覆盖量化快照

排除 `node_modules/`、`runtime/`、`vendor/`、`_dist/`、`openspec/`、`_backlog/` 后，本仓当前源码几乎完全停留在纯 `.mjs`/`.js` 形态：

| 仓库区域 | `.mjs` | `.js` | `.ts` | `.sh` | 说明 |
|---|---|---|---|---|---|
| `packages/bizsim-pack/src` | 114 (30,423L) | 1 (265L) | 0 | 0 | 仅 `src/index.js` 为 `.js`，其余全 `.mjs` |
| `packages/bizsim-pack/scripts` | 25 (3,222L) | 0 | 0 | 0 | `bsim` CLI 入口与 20+ 命令模块 |
| `packages/bizsim-pack/client` | 0 | 1 (10,187L) | 0 | 0 | `client/client.js` 为 `rolldown` 构建产物（当前入库） |
| `packages/bizsim-pack/scaffold` | 1 (130L) | 0 | 0 | 0 | `scaffold/templates/run/bin/bsim.mjs`（随案件复制的独立解析器） |
| `checks/` | 57 (11,323L) | 0 | 3 (167L) | 0 | 3 份 `.ts`/`.d.ts` 仅用于 Vitest 配置与外置类型桥 |
| `tools/` · `probes/` · `snapshots/` · `biz_examples/` | 53 (16,458L) | 0 | 0 | 6 (1,246L) | `tools/ 24`、`probes/ 28`、`snapshots/ 1` 全为 `.mjs`（另 `tools/dev/hooks/` 含 2 个无后缀 Bash hook） |
| `tests/` | 279 (74,338L) | 0 | 2 (4,804L) | 0 | `257` 套正式用例（`2,733` 个测试：`spec 124/1,450`、`e2e 59/592`、`checks 73/690`、`entry 1/1`）+ `22` 份辅助模块走 `node:test`；仅 `2` 份 `whole-client` / `slot-runtime` 走 Vitest TS |

深入拆解待治核心 `packages/bizsim-pack` 的 7 个源码子目录，**无类型债务高度集中**（尤其是 `src/client/`）：

| 子目录 | 文件数 | 行数 | 体积 | JSDoc 标注数 (`@param`/`@returns`/`@type`/`@typedef`/`@template`) | 含 `any` 的 `@type` | `var` 出现次数 | `createElement` / `h()` 调用 | 主要风格/债务特征 |
|---|---|---|---|---:|---:|---:|---:|---|
| `src/index.js` | 1 | 265L | 11.0 KiB | 5 | 0 | 0 | 0 | Cordis Host 入口 + 手写 `Config['~standard']` |
| `src/host/` | 6 | 1,913L | 79.2 KiB | 48 | 1 | 0 | 0 | 直接耦合 `vendor/dsh` 服务（`@param {any} ctx`） |
| `src/hitl/` | 2 | 332L | 15.0 KiB | 0 | 0 | 0 | 0 | 无 JSDoc，依赖 `pre-execute` / `user-questions` 结构 |
| `src/cockpit/` | 7 | 2,359L | 90.1 KiB | 42 | 1 | 0 | 0 | HTTP 投影与路由，向 Client 输出未类型化 JSON DTO |
| `src/lib/` | 60 | 15,631L | 605.5 KiB | 150 | 5 | 0 | 0 | 领域核与文法解析（部分有 JSDoc，未建统一类型模型） |
| **`src/client/`** | **39** | **10,188L** | **504.7 KiB** | **12** | **7** | **1,609** | **731** | **重灾区**：>99% 函数无类型、`/** @type {any} */`、45.2 KiB CSS-in-JS（`shell.mjs` 309L / 34.3 KiB + `studio-styles.mjs` 88L / 10.9 KiB） |
| `scripts/bsim/` | 25 | 3,222L | 127.1 KiB | 8 | 1 | 0 | 0 | CLI 入口 + 命令编排，几乎无参数/结果类型约束 |

---

## 2. 当前 `pnpm typecheck` 的四大「假严格」盲区

[package.json](../../../package.json) 早已安装 `typescript ^6.0.3`、`tsdown ^0.22.2`、`tsx ^4` 与全部 `@deepseek-ai/dsh-*` `workspace:*` 包，且根 [tsconfig.json](../../../tsconfig.json) 已继承 [vendor/dsh/tsconfig.base.json](../../../vendor/dsh/tsconfig.base.json)；但 [checks/verify/typecheck.mjs](../../../checks/verify/typecheck.mjs) 实际调度的 [checks/gates/static-shapes.mjs](../../../checks/gates/static-shapes.mjs) 存在四个结构性盲区：

1. **`--ignoreConfig` 切断了与 `vendor/dsh` 真实类型的连线**：`static-shapes.mjs` 硬编码 `--ignoreConfig` 绕开根 `tsconfig.json`，仅带 `--types node` 扫描产品 `.mjs`/`.js`——产品源码里调用 `ctx`、`MarkdownText`、`ToolResultNode`、`SessionObservation` 时对宿主真类型**完全盲视**。
2. **`--noImplicitAny false` 让“未标类型即 `any`”合法化**：虽然打开了 `--strictNullChecks`，但未写 JSDoc 的参数/返回值/组件 props 全部静默退化为 `any`；`src/client/` 全树 39 文件仅 12 条 JSDoc 标签（其中 7 条还是 `@type {any}`，包括 `src/client/react.mjs` 与 `src/client/dsh-primitives.mjs`），实效接近零类型检查。
3. **同一文件列表连续跑两遍 `tsc` 的冗余开销**：`STRICT_FILES = checkedFiles(repoRoot())` 与 `strictTargets = checked` 完全重合，导致每次 `pnpm typecheck` / `pnpm verify` 先用 `strictNullChecks: false` 跑一遍全量 140 个文件，紧接着再用 `strictNullChecks: true` 原地再跑一遍。
4. **外置类型桥只能保虚拟探针，管不到产品源码每一行**：为了弥补 `checkJs` 盲区，仓库在 [checks/types/dsh-client-bridge.d.ts](../../../checks/types/dsh-client-bridge.d.ts)、[checks/types/dsh-host-bridge.d.ts](../../../checks/types/dsh-host-bridge.d.ts) 与 [tests/contracts/dsh-client-contracts.spec.mjs](../../../tests/contracts/dsh-client-contracts.spec.mjs)（529L）/[dsh-host-contracts.spec.mjs](../../../tests/contracts/dsh-host-contracts.spec.mjs)（164L）里维护了虚拟编译探针与 AST 导出匹配。它们能拦截“桥声明本身和 `vendor/dsh` 不兼容”，却**管不住产品源码写错字段名或漏传 prop**。

### 2.5 对照 `vendor/dsh` 全套工程基线的工具链与脚本缺口

除了产品包未转 TS 外，本仓相对 [`vendor/dsh`](../../../vendor/dsh/AGENTS.md) 全量实践还存在四项系统性缺口：

1. **零 Oxlint 全家桶与 `pre-commit` 分级 Lint**：本仓既未引入 `oxlint`，更缺少 [`vendor/dsh/.oxlintrc.json`](../../../vendor/dsh/.oxlintrc.json) 的 `oxlint-tsgolint`（`typeAware: true`、`no-floating-promises` / `no-misused-promises` / `switch-exhaustiveness-check`）、`eslint-plugin-sonarjs`、`@stylistic/eslint-plugin` 与 [`vendor/dsh/.oxlintrc.staged.json`](../../../vendor/dsh/.oxlintrc.staged.json)。
2. **109 份维护脚本游离在 TS 与 Oxlint 射程之外**：`checks/`（57 `.mjs`）、`tools/`（24 `.mjs` + 5 `.sh` + 2 无后缀 hook）、`probes/`（28 `.mjs`）合计 `109 .mjs + 3 .ts`（`27,818L`），与 `vendor/dsh/scripts/` 的 94.8% TS 化差距明显。
3. **测试双跑器割裂（279 份 `.mjs` vs 2 份 Vitest `.ts`）及迁移可行性实测**：Client/whole-client 在 [checks/test/whole-client.vitest.config.ts](../../../checks/test/whole-client.vitest.config.ts) 跑 Vitest，其余 `279` 份（`74,338L`）在 `node:test` 跑 `.mjs`。实测扫描该 `279` 份测试发现：**`258` 份仅用最基础的 `node:test` + `node:assert/strict`，仅 `9` 份使用了 `t.test`/`t.after`/`t.mock`，`0` 份使用 `node:test` 的 `mock.method`/`mock.fn`，另有 `47` 份通过 `child_process` 拉起子进程**——这意味着迁入 Vitest 时可直接保留 `node:assert/strict` 断言，无需重写 `2,733` 条断言。
4. **缺少 `vendor/dsh` 六项程序/结构门禁**：尚未引入 `verify-plugin-entry-exports`、`verify-no-unknown-casts`（只减不增 AST 棘轮）、`verify-node-next-types`（`.d.ts` `NodeNext` 消费实测）、`verify-export-jsdoc`、`.jscpd.json` 与 `verify-client-domain-graph`。

### 2.6 对照 `vendor/dsh` 六项程序/结构门禁与覆盖率标准的本仓实测缺口

直接用 [`vendor/dsh`](../../../vendor/dsh/AGENTS.md) 同款规则与工具在当前基线干跑测绘，本仓每项待对齐缺口均已精确定量：

1. **插件入口导出门禁（`verify-plugin-entry-exports`）**：[packages/bizsim-pack/src/index.js](../../../packages/bizsim-pack/src/index.js) 除了 `name`、`Config`、`apply` 外，还多导出了一个辅助函数 `sessionDirectoryOf(ctx, agent)`——迁 TS 时须将其下沉进内部模块（避免再留存量豁免项）。
2. **Client 域单向分层门禁（`verify-client-domain-graph`）与旧 400L 压行后遗症**：扫描 `packages/bizsim-pack/src/client/`（39 文件）实测存在 **16 条跨 `surfaces/` 子域互调**（包括直接循环依赖 `brief.mjs` <-> `decision-studio.mjs`）以及 **4 条顶层非装配文件反向引用 `surfaces/`**（`helpers.mjs` 调 `intake-actions.mjs` 与 `viewer-lock.mjs`；`enhancements.mjs` 调 `intake-actions.mjs` 与 `quickstart.mjs`）。同时，[tests/contracts/client-modules.spec.mjs](../../../tests/contracts/client-modules.spec.mjs) 的 400 行死红线把 **19 个 Client 文件硬逼在 352–399 行贴线压行**（`registration.mjs` 399L、`helpers.mjs` 398L、`cases.mjs` 398L、`brief.mjs` 397L、`quickstart.mjs` 396L）。
3. **禁止新增 `unknown` 断言（`verify-no-unknown-casts`）**：全仓当前仅 `tests/` 的 `.ts` 文件中有 **25 处** `as unknown`（产品包与脚本为 **0 处**），可零摩擦冻结起步。
4. **重复代码（`.jscpd.json` `60 tokens / 6 lines / mild`）**：用 `vendor/dsh` 原版配置干跑，产品包（`packages/bizsim-pack/src` + `packages/bizsim-pack/scripts`）仅 **`10` 处精确克隆（`118L, 0.64%`，`63ms`）**；维护脚本（`checks/`/`tools/`/`probes/`）存在 **`43` 处精确克隆（`379L, 1.16%`）**。
5. **公开 API JSDoc（`verify-export-jsdoc`）**：按 `vendor/dsh` 真实 `restrictedPackages` 语义（本包 `package.json#exports` 未暴露 `./src/*`），只需覆盖公开导出入口（`sessionDirectoryOf` 内移后待补项近乎归零；无需给 628 个内部导出全部补写 `@param/@returns`）。
6. **风格自动修复基线（`oxlint` `@stylistic`）**：全仓当前存量分号行分别为产品包 `13,606L`、测试 `41,582L`、脚本 `11,399L`，超 `140` 字符长行分别为 `190` / `465` / `123` 行——分批迁 `.ts` 时通过 `--fix` 一次自动收口。
7. **Tier B 覆盖率门槛差距（对照 `vendor/dsh` 逐文件 100%）**：[checks/quality/coverage-baseline.json](../../../checks/quality/coverage-baseline.json) 当前锁定 `branchFloor: 85.5`、`clientBranchFloor: 66`，其中 **`100/101` 个 Host 文件（`maxUncovered` 合计 `563` 行）+ `37/39` 个 Client 文件（合计 `370` 行）= `137` 文件共 `933` 行容许未覆盖预算**——因此必须将“语言/门禁对齐（Tier A）”与“逐文件 100% 覆盖率（Tier B）”分开定价。

---

## 3. 6 例本仓真实 P1 缺陷尸检：宽松 JS 放过了什么

直接从 `_backlog/_archive/bugs/` 抽取 6 例近期已修 P1 缺陷，均在“有 `checkJs` + 桥接单测”的前提下依然打穿线上运行态：

| 缺陷卡 | 出错点与运行时症状 | 为什么当前 `checkJs` 放过了它 | 对齐 DSH TS 后如何当场拦死 |
|---|---|---|---|
| [BUG-554](../../_archive/bugs/BUG-554-expert-card-elapsed-reads-wrong-field-never-renders.md) | `packages/bizsim-pack/src/client/surfaces/tool-views.mjs` 读取不存在的 `block.call.time`，专家卡片耗时永远不显示 | `block` 为隐式 `any`；DSH 真实 `ToolResultNode` 把耗时起点放在顶层 `block.callTime` | 直连 `@deepseek-ai/dsh-client-ui-conversation` 后 **`TS2339`**（`time` does not exist on `{ name, argsRaw }`） |
| [BUG-556](../../_archive/bugs/BUG-556-dsh-markdown-wrong-labels-shape-and-dropped-classname.md) | `packages/bizsim-pack/src/client/dsh-primitives.mjs` 给 `MarkdownText` 传错 `labels.code = ''`（且漏 `footnotes`）并误传 `className` | `HostMd` 为隐式 `any`、`React.createElement` 无 props 校验 | TSX + 直连 `@deepseek-ai/dsh-client-ui-primitives` 的 `MarkdownLabels` 后 **`TS2322`** 编译期秒杀 |
| [BUG-631](../../_archive/bugs/BUG-631-dormant-session-observation-wrong-projection-field.md) | DSH `0.2.2` 将 `SessionObservation` 从 `projectionValues` 迁至 `projections.values`；`packages/bizsim-pack/src/host/workspace.mjs` 读取旧字段静默失效 | `findPersistedBinding` 形参 `observed` 无类型、`ctx: any` | 直连 `@deepseek-ai/dsh-session-query` 类型后，DSH 升版首跑 `typecheck` 即红 |
| [BUG-503](../../_archive/bugs/BUG-503-host-config-default-workspace-env-typed-string-instead-of-object.md) | `packages/bizsim-pack/src/index.js` 将 `defaultWorkspace.env` 校验成 `'string'`，消费侧 `default-workspace.mjs` 当字典对象读取 | 校验定义与消费侧无共享 `HostConfig` 契约 | 共享配置接口绑定 `checkLeaf` 与消费者后，字段类型漂移直接红灯 |
| [BUG-575](../../_archive/bugs/BUG-575-recorded-decision-badge-taxonomy-mismatch.md) | `src/cockpit/projection.mjs` 输出 `CandidateDisposition`（`'adopt'`），`src/client/helpers.mjs` 拿它和 `RecommendationOption`（`'proceed_capped'` 等）做 `===` 比较永远为 `false` | 两个枚举均是无类型裸 `string` | 共享 DTO 用独立字面量联合类型后，跨分类法 `===` 比较触发 **`TS2367`**（无交集） |
| [BUG-625](../../_archive/bugs/BUG-625-process-and-studio-hooks-frozen-on-live-updates-and-null-crash.md) | `packages/bizsim-pack/src/client/surfaces/process.mjs` 对部分快照中缺失的 `d.checks.total` 与 `d.pev.findings.total` 直接解引用抛 `TypeError` | 客户端视图参数 `d` 为隐式 `any`，`strictNullChecks` 根本碰不到 `any` 属性 | 共享 `ProcessProjection` 标注可选字段 + 真 `strict` 下 **`TS18048`/`TS2532`** 直接拦截 |

---

## 4. BizSim 独有 5 大迁移约束与门禁爆炸半径

1. **`packages/bizsim-pack/scripts/bsim/cli.mjs` 与 `packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs` 的双 CLI 契约不能破**
   - [packages/bizsim-pack/scripts/bsim/cli.mjs](../../../packages/bizsim-pack/scripts/bsim/cli.mjs) 被 [packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs](../../../packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs)、[src/lib/init.mjs](../../../packages/bizsim-pack/src/lib/init.mjs)、[src/hitl/egress.mjs](../../../packages/bizsim-pack/src/hitl/egress.mjs)、[presets/lead/skills/start/SKILL.md](../../../packages/bizsim-pack/presets/lead/skills/start/SKILL.md)、`checks/release/*` 以及历史 case 内的 `./bin/bsim` 固定寻址。
   - **约束**：内部命令树可全面迁 `.ts` 并打包至 `<pack>/lib/bsim-cli.js`，但 `packages/bizsim-pack/scripts/bsim/cli.mjs` 必须永久保留为薄转发 `.mjs` 壳（`export { COMMANDS, main }` + CLI 自执行转发）；随 case 模板拷走的 `scaffold/templates/run/bin/bsim.mjs` 必须永远保持零构建纯 `.mjs`。
2. **`checks/mutants/run.mjs` 的 61 个变异体直改源码跑 `node --test`**
   - [checks/mutants/run.mjs](../../../checks/mutants/run.mjs) 共定义 **61 个**规范变异体（51 个 Host/Lib/CLI/Gate + **10 个 Client 变异体**：`M20`、`M35`、`M43`、`M44`、`M45`、`M56`、`M57`、`M58`、`M60`、`M61`），通过直接改写目标源码后跑 `node --test <suite>` 杀变。
   - **约束**：Host/Lib/CLI 只要遵守 **Node 24 可擦除 `.ts` 语法**，变异Runner无需编译即可继续秒杀；但当 `src/client/` 迁往 `.tsx` + `.module.css` 时，这 10 个 Client 变异体（以及 `M44` 对应的 `studio-styles.mjs` 样式变异）必须切换为调用 Vitest 跑器。
3. **`baseline-guard.mjs` 4 张反松弛基线账本的后缀改名冲击**
   - [checks/quality/baseline-guard.mjs](../../../checks/quality/baseline-guard.mjs) 锁死了四份文件：[checks/quality/coverage-baseline.json](../../../checks/quality/coverage-baseline.json)（101 host + 39 client）、[checks/quality/complexity-budget.json](../../../checks/quality/complexity-budget.json)（2 条 allow key）、[checks/test/suite-census.json](../../../checks/test/suite-census.json) 与 [checks/mutants/baseline.json](../../../checks/mutants/baseline.json)。
   - **约束**：若文件从 `.mjs` 改为 `.ts`/`.tsx` 而 `baseline-guard.mjs` 不认识“后缀改名等价”，新增 `.ts`/`.tsx` 会被按 `NEW_FILE_MAX_UNCOVERED`（host `8` / client `12`）强卡，复杂函数 allow key 也会失配；迁移前必须给基线守卫补后缀迁移映射或记录净覆盖不降的显式基线同步。
4. **需要同步演进的门禁清单 vs 已兼容的现成底座**
   - **必须联动改的门禁与脚本（9 处）**：
     - [checks/gates/product-files.mjs](../../../checks/gates/product-files.mjs)（当前只收 `/\.(mjs|js)$/` 与 `.mjs`）
     - [checks/gates/complexity.mjs](../../../checks/gates/complexity.mjs)（当前用 `ts.ScriptKind.JS` 解析）
     - [checks/gates/document-only.mjs](../../../checks/gates/document-only.mjs)（`CHANNEL_FILES` / `CASE_IO_KERNEL_FILES` / `DSH_HOME_DEPLOY_FILES` / `PACK_META_FILES` 硬编码 `.mjs` 集合，且用 `ts.ScriptKind.JS` 解析）
     - [checks/gates/static-shapes.mjs](../../../checks/gates/static-shapes.mjs)
     - [checks/gates/pack.mjs](../../../checks/gates/pack.mjs)（当前硬编码检查 `src/client/index.mjs` 与 `client/client.js`）
     - [checks/release/artifact.mjs](../../../checks/release/artifact.mjs)（**高影响**：当前强制 tarball 里所有非 npm 默认文件都必须在 `git ls-files` 已跟踪集合中！如果构建产物 `lib/` 按规范进 `.gitignore`，必须修改此门禁改为校验“干净构建产物清单”）
     - [packages/bizsim-pack/src/lib/pack-id.mjs](../../../packages/bizsim-pack/src/lib/pack-id.mjs)（`behaviorDigest` 读取 `package.json#files` 算字节摘要）
     - [tools/build/client.mjs](../../../tools/build/client.mjs)（由手写 `rolldown` 包装向 `tsdown` 演进）
     - [tests/contracts/client-modules.spec.mjs](../../../tests/contracts/client-modules.spec.mjs)（当前只扫 `.mjs` 且锁死 400 行红线，已有 3 文件在 HEAD 爆表）
   - **已天然兼容的底座（无需推翻）**：
     - [checks/gates/hygiene.mjs](../../../checks/gates/hygiene.mjs) 已把 `packages/*/lib/` 和 `*.tsbuildinfo` 列为构建产物，且禁止直接入库；
     - [checks/gates/host-boundary.mjs](../../../checks/gates/host-boundary.mjs) 已同时扫描 `.mjs|.js|.ts|.tsx`；
     - [checks/test/whole-client.vitest.config.ts](../../../checks/test/whole-client.vitest.config.ts) 已跑通 `standardDecoratorPlugin` + `jsdom` + Vitest；
     - [package.json](../../../package.json) 已锁定 `typescript ^6.0.3`、`tsdown ^0.22.2`、`tsx ^4` 与全部 DSH `workspace:*`。
5. **与 `openspec/rejected/` 既有宪章红线完全自洽**
   - `R-003`（[openspec/rejected/platform.md](../../../openspec/rejected/platform.md#r-003)）：编译/打包/lint 工具全部仅放根 `devDependencies`（或仅构建期使用），保持 `packages/bizsim-pack` 零第三方 runtime `dependencies`。
   - `R-008`（[openspec/rejected/platform.md](../../../openspec/rejected/platform.md#r-008)）：Host 入口严格导出命名 `{ name, Config, apply }`，零 `export default`。
   - `R-030`（[openspec/rejected/repo.md](../../../openspec/rejected/repo.md#r-030)）：明确反对一次性大爆炸全局改严，且静态 TS 不替代运行时校验器——**分 Phase 垂直切片迁 TS 完全遵循此禁区精神**。
   - `R-043`（[openspec/rejected/cockpit.md](../../../openspec/rejected/cockpit.md#r-043)）：`tsdown` 底层仍是 `rolldown` 完整作用域提升打包器，完全满足单 bundle 要求。
   - `R-052` / `R-053`（[openspec/rejected/repo.md](../../../openspec/rejected/repo.md#r-052)）：保持测试车道不重叠与基线防松弛诚实。
