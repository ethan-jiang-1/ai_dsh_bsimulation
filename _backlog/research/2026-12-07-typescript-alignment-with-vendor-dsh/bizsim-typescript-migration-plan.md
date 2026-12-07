---
topic: 2026-12-07-typescript-alignment-with-vendor-dsh
intent: 将跨仓语言宪法的 5 个本地适配槽位填入 BizSim 本仓，确立 100% 对齐 vendor/dsh 纪律与规范（含脚本治理、无死板 max-lines 的结构防线与 Tier A/Tier B 分层成本评估），锁定 3 项永久例外与 2 项带退场条件的过渡例外，给出 Phase 0–4 增量落地路线图与 Owner 拍板推荐
---

# BizSim 语言对齐与增量落地计划：填入本地槽位、锁定唯一例外表

> 适用范围：**BizSim 本仓落地方案（基线 `bd8c2d7c`）**。
> 通用语言宪法与规则见 [dsh-plugin-language-and-ts-architecture.md](dsh-plugin-language-and-ts-architecture.md)；五仓对照与例外审查准绳见 [cross-repo-adoption-and-exception-guide.md](cross-repo-adoption-and-exception-guide.md)；现状诊断与爆炸半径见 [2026-12-07-bizsim-language-audit.md](2026-12-07-bizsim-language-audit.md)。

---

## 1. 路线定调：三方案对比（不再折中，直接完全对齐 `vendor/dsh`）

| 维度 | 方案 A：维持 `.mjs`，仅补 `checkJs` / JSDoc | 方案 B：半对齐折中（仅迁产品包，脚本永留 `.mjs`、省去 `tsgolint` / `sonarjs` / `@stylistic`、长期双测试跑器） | **方案 C：完全对齐 `vendor/dsh` + 登记唯一闭集例外分阶段清零（推荐采用）** |
|---|---|---|---|
| **目标终局** | 保留 `checkJs --noImplicitAny false` 与 45 KiB CSS-in-JS | 只切了一半：产品包 TS，109 份维护脚本与 279 份旧测试永远双轨 | **产品包 + 测试 + 仓内脚本全线 TS/TSX + `lightningcss` + Vitest 4 + `oxlint`（含 `tsgolint` / `sonarjs` / `@stylistic`）+ 六项程序/结构门禁（Tier A），后续按需对齐 Tier B 100% 覆盖率** |
| **与 `vendor/dsh` 偏差** | 全面脱节 | 在脚本、类型感知 Lint、重复/风格护栏、测试统一性上持续留欠账 | **零架构偏差**：除受物理/外部路径锁定的少数已登记例外外，与 `vendor/dsh` 100% 同构 |
| **落地风险与增量节奏** | 风险假低，运行时继续漏 `BUG-554/556/631` 类缺陷 | 短痛少但留下永久“双标准”与半吊子技术债 | **Phase 0 先立「新文件零 `.mjs` + `staged` 秒级钩子」止血，Phase 1–4 垂直切片渐进清零**，严格遵守 [`R-030`](../../../openspec/rejected/repo.md#r-030) 反大爆炸原则 |
| **结论** | **否决** | **否决**（无端保留折中债） | **唯一采用** |

---

## 2. 填入跨仓宪法的 BizSim 5 个本地适配槽位（Local Adaptation Slots）

| 本地槽位 | BizSim 本仓现状与硬约束填值 | 改造动作（不碰 `vendor/dsh`，守住 `openspec/rejected/` 红线） |
|---|---|---|
| **Slot 1 — 包拓扑与外部入口契约** | 单分发包 `packages/bizsim-pack/`（零三方 runtime `dependencies`，守 [`R-003`](../../../openspec/rejected/platform.md#r-003)）；[packages/bizsim-pack/src/index.js](../../../packages/bizsim-pack/src/index.js) 守 [`R-008`](../../../openspec/rejected/platform.md#r-008)（无 `export default`）；外部合同硬锁定 [packages/bizsim-pack/scripts/bsim/cli.mjs](../../../packages/bizsim-pack/scripts/bsim/cli.mjs) 与随案件拷贝走的 [packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs](../../../packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs) | 新增共享纯核 `<pack>/src/shared/`（严禁导入 `node:*`）；Host/Lib/Shared/CLI 内部全部迁 `.ts` 并由 `<pack>/tsdown.config.ts` 编译出 `<pack>/lib/index.js`、`<pack>/lib/client.js`、`<pack>/lib/bsim-cli.js` 与 `lib/types/`；`cli.mjs` 退化为 2 行转发薄壳 |
| **Slot 2 — 构建产物与发包验包口径** | 现状 [packages/bizsim-pack/client/client.js](../../../packages/bizsim-pack/client/client.js)（10,187L）直接入库；[checks/release/artifact.mjs](../../../checks/release/artifact.mjs) 强卡“tarball 非 npm 默认文件必须全在 `git ls-files`”；[checks/gates/hygiene.mjs](../../../checks/gates/hygiene.mjs) 已忽略 `packages/*/lib/` | 对齐 `vendor/dsh`：**撤出生成物入库**（`packages/*/lib/` 进 `.gitignore`），演进 `checks/release/artifact.mjs`、`checks/gates/pack.mjs` 与 `pack-id.mjs` 为“**干净构建 + 产物清单白名单 + 隔离 `dsh plugin add` 安装烟测**”，并接入 `verify-node-next-types` |
| **Slot 3 — 测试、覆盖率与变异基线迁移槽** | 存量 `tests/` 含 `279 .mjs`（`74,338L`；`node:test`，其中 `258/279` 仅用纯 `node:assert/strict`、`0` 用 `mock.*`）+ `2 .ts`（Vitest `4,804L`）；[checks/quality/baseline-guard.mjs](../../../checks/quality/baseline-guard.mjs) 锁死 `coverage-baseline.json`（101 host + 39 client，含 `NEW_FILE_MAX_UNCOVERED`）、`complexity-budget.json`、`suite-census.json` 与 61 个变异体（含 10 个 Client 变异体），守 [`R-052`](../../../openspec/rejected/repo.md#r-052) / [`R-053`](../../../openspec/rejected/repo.md#r-053) | 在 `baseline-guard.mjs` 加入**后缀改名等价追踪**（`.mjs → .ts/.tsx` 延续同一基线键，防新文件门槛误杀）；建立根目录对齐 [`vendor/dsh/vitest.config.ts`](../../../vendor/dsh/vitest.config.ts) 的 Vitest 4 底座（`pool: 'forks'`、`--no-webstorage`、`standardDecoratorPlugin()`、单实例 React `resolve.alias`）；10 个 Client 变异体切 Vitest；存量 `node:test` 保留 `node:assert/strict` 分阶段收敛到 Vitest（Tier B 100% 覆盖单独排期） |
| **Slot 4 — 存量脚本与例外登记台账** | `checks/` 57 `.mjs` + `tools/` 24 `.mjs` + 5 `.sh` + 2 无后缀 hook + `probes/` 28 `.mjs`（合计 `109 .mjs + 3 .ts`，`27,818L`） | 按下节 §3 锁定全仓闭集例外表：**仅 3 类永久物理/合同约束 + 2 类带退场条件的过渡批**；自 Phase 0 起**任何新增产品代码、测试、门禁、工具或探针禁止开 `.mjs`** |
| **Slot 5 — 仓级治理流程与热点协同** | 本仓改动经 `_backlog/issues/` → `pnpm openspec:new` → 变更单归档流转；当前分支 [tests/contracts/client-modules.spec.mjs](../../../tests/contracts/client-modules.spec.mjs) 400 行红线把 19 个 Client 文件逼成 352–399L 贴线压行且已有 3 份触红，同时 `src/client/` 存在 16 条跨 `surfaces` 引用 + 4 条反向引用，[tests/contracts/dsh-whole-client.vitest.ts](../../../tests/contracts/dsh-whole-client.vitest.ts)（4,491L）正在模块化调研 P0 清单中 | 将 Phase 0 与 Phase 1 拆为独立可验证垂直切片，`Phase 1` 直接与 [bizsim-remediation-plan.md](../2026-12-07-agent-progressive-disclosure-and-modularity/bizsim-remediation-plan.md) 的 P0 Client 项合并，用 `vendor/dsh` 的 `verify-client-domain-graph` + `@stylistic/max-len: 140` + `*.module.css` 取代 400 行死红线（`probes/e2e/dom-replay.mjs` 独立开卡以守 `R-049`） |

---

## 3. BizSim「非常特别的原因」例外登记表（全仓唯一闭集）

除下表明确列出的项目外，**BizSim 全仓所有源码、测试与仓内脚本均强制对齐 `vendor/dsh` 标准（`.ts` / `.tsx` + `.module.css` + Vitest 4 + `oxlint` 全家桶）**。静态白名单只允许覆盖下表条目：

| 偏离项 | 涉及精确路径或范围 | 例外类别 | 为何不能直接用 `vendor/dsh` 做法（硬约束证明） | 过渡/隔离期替代护栏 | 退回 `vendor/dsh` 标准的触发条件 |
|---|---|---|---|---|---|
| **1. CLI 历史相对路径入口壳** | [packages/bizsim-pack/scripts/bsim/cli.mjs](../../../packages/bizsim-pack/scripts/bsim/cli.mjs) | **永久 · 外部路径契约** | 被历史 case `./bin/bsim`、Lead 技能、文档与发布烟测硬寻址为相对路径 `.mjs` | 缩成 2 行薄转发壳（仅 `export` 与转发到构建后 `<pack>/lib/bsim-cli.js`），内部 24 模块全迁 `.ts` | **不可退役**（除非未来发大版本打破全部已有案件路径契约） |
| **2. 案件目录独立零构建运行器** | [packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs](../../../packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs) | **永久 · Class C（零构建拷贝模板）** | 被直接复制到用户案件运行目录中执行，脱离本仓 `node_modules` 与 `tsx` 环境，仅依赖原生 `node` | 独立窄测试双跑验证（直接 node 运行 + `checkJs` 约束），体量冻结在 ~130 行 | **不可退役**（除非用户目录改要求预装 CLI 运行时） |
| **3. 开发者 Shell 环境注入脚本** | [tools/dev/env.sh](../../../tools/dev/env.sh) 及既有 `.sh` | **永久 · Class B（POSIX `source`）** | 必须被人类或脚本在当前 shell 中 `source` 以注入环境变量（`DSH_HOME`）和命令拦截，JS/TS 子进程无法改父 shell 环境 | 只保留真正必须改变当前 shell 上下文的 `.sh`，其余打包/安装/构建逻辑全用 `.ts` | 无（仅限无法在子进程完成的操作） |
| **4. 存量 279 份 `node:test` 测试** | 存量 `tests/**/*.mjs`（`74,338L`，含 257 套正式用例与 22 份辅助模块） | **临时 · 存量分期迁出** | 体量大且绑定 [checks/mutants/run.mjs](../../../checks/mutants/run.mjs) 51 个服务端变异体（好在 258/279 仅用纯 `node:assert/strict`），遵循 [`R-030`](../../../openspec/rejected/repo.md#r-030) 不做大爆炸强迁 | **Phase 0 硬锁：禁止任何新增 `.mjs` 测试**；新测试全走 Vitest `.ts`/`.tsx`；保留 `node:assert/strict` 减少搬迁摩擦 | **Phase 4 分 4A/4B 清零**（高频契约/Host 测试先迁，稳态旧域触达即迁并清零） |
| **5. 存量 109 份维护脚本** | 存量 `checks/`（57）· `tools/`（24）· `probes/`（28）`.mjs` | **临时 · 存量分期迁出** | 109 份脚本挂在钩子、发布检查与 `runGate` 契约上，须先搭齐 `.oxlintrc.staged.json` 与 `tsx` 调度再分 4A/4B 切 `.ts` | **Phase 0 硬锁：禁止任何新增 `.mjs` 脚本**（新脚本一律 `.ts` 走 `tsx`）；存量 `.mjs` 先纳入严格 `<repo>/tsconfig.scripts.json` 校验 | **Phase 4 分 4A/4B 清零**（核心 `checks/` 先转，低频 `tools/`/`probes/` 随改迁清） |

---

## 4. Phase 0–4 垂直切片落地路线图

### Phase 0：完全对齐 `vendor/dsh` 全套工程基座 + 止血立规（0 业务行为变更）
- **配置与构建底座**：
  - 建立 `<repo>/packages/bizsim-pack/tsconfig.json`（Solution Root）+ `tsconfig.host.json`（初期 `allowJs: true` 隔离老文件，`paths: {}`）+ `tsconfig.client.json`（继承 [`vendor/dsh/tsconfig.base.client.json`](../../../vendor/dsh/tsconfig.base.client.json)，覆盖 `types` 并清理 `paths: {}`）+ `<repo>/tsconfig.scripts.json`。
  - 建立 `<pack>/tsdown.config.ts`（复刻 [`vendor/dsh/packages/client/tsdown.client.ts`](../../../vendor/dsh/packages/client/tsdown.client.ts) + `lightningcss` CSS Modules + `window.__ModuleLoader__.load` 包装）。
  - 根 [vitest.config.ts](../../../checks/test/whole-client.vitest.config.ts) 升级/统一为对齐 [`vendor/dsh/vitest.config.ts`](../../../vendor/dsh/vitest.config.ts) 的全仓 `vitest.config.ts`（`pool: 'forks'`、`vitestExecArgv` `--no-webstorage`、`standardDecoratorPlugin()`、`vite-tsconfig-paths`、单 React `resolve.alias`）。
- **Oxlint 全家桶 + 六项语义/结构门禁上线**：
  - 按 [`vendor/dsh/.oxlintrc.json`](../../../vendor/dsh/.oxlintrc.json) 与 [`.oxlintrc.staged.json`](../../../vendor/dsh/.oxlintrc.staged.json) 在本仓建齐完整配置（`categories.correctness: "off"`，显式开启 `oxlint-tsgolint` `typeAware: true`、`eslint-plugin-sonarjs`、`@stylistic/eslint-plugin` + 测试五条放宽 + `react-hooks` 补强；`ignorePatterns` 写精确 `<pack>/lib/**` 绝不写 `**/lib/**`）；`pre-commit` 通过 `tsx` 跑 staged 2-pass lint。
  - 引入对齐 `vendor/dsh` 的 `verify-plugin-entry-exports`、`verify-no-unknown-casts`（按现存 25 处测试基线建只删不加指纹账本）、`verify-client-domain-graph`、`.jscpd.json`（`60tok/6L`）与新文件后缀守卫（**即刻禁开任何 `.mjs` 新文件**）。
- **改造既有 9 处绑定 `.mjs` 的门禁与脚本**：
  - 解耦 [checks/gates/product-files.mjs](../../../checks/gates/product-files.mjs)、[checks/gates/complexity.mjs](../../../checks/gates/complexity.mjs)（升级 AST 解析兼容 `.ts`/`.tsx`，保留函数圈复杂度棘轮作本地增强）、[checks/gates/document-only.mjs](../../../checks/gates/document-only.mjs)、[checks/gates/static-shapes.mjs](../../../checks/gates/static-shapes.mjs)（删去重复跑两遍 `tsc` 的冗余）、[checks/gates/pack.mjs](../../../checks/gates/pack.mjs)、[checks/release/artifact.mjs](../../../checks/release/artifact.mjs)（改验干净构建产物清单）、[packages/bizsim-pack/src/lib/pack-id.mjs](../../../packages/bizsim-pack/src/lib/pack-id.mjs)、[tools/build/client.mjs](../../../tools/build/client.mjs)、[tests/contracts/client-modules.spec.mjs](../../../tests/contracts/client-modules.spec.mjs)；
  - 在 [checks/quality/baseline-guard.mjs](../../../checks/quality/baseline-guard.mjs) 实现 `.mjs → .ts/.tsx` 后缀迁移等价追踪。

### Phase 1（与模块化调研 Client P0 合流）：`src/client/` 39 文件全面迁 `.tsx` / `.ts` + `*.module.css` + 域分层
- **直接收益**：一次性消灭 `BUG-554` / `BUG-556` / `BUG-625` 所属无类型重灾区（1,609 处 `var`、731 处 `createElement`、45.2 KiB CSS-in-JS），顺手解决 19 个贴线压行文件、`dsh-whole-client.vitest.ts`（4,491L）热点，以及 16 条跨 `surfaces` 互相引用。
- **核心动作**：
  - 先抽出零 Node 依赖共享纯核 `<pack>/src/shared/`（承载 Projection DTO、状态枚举与领域模型），并在 `src/client/` 建立 `contract/` ← `<domain>/` ← `apply.ts` 三层，按 [`vendor/dsh` `Migrations preserve behavior`](../../../vendor/dsh/docs/defensive-patterns/general.md#migrations-preserve-behavior) 解耦 `brief.mjs` <-> `decision-studio.mjs` 环与 4 条顶层反向引用；
  - 废除 [tests/contracts/client-modules.spec.mjs](../../../tests/contracts/client-modules.spec.mjs) 的 400 行硬红线，改由 **`verify-client-domain-graph` + `@stylistic/max-len: 140` + `*.module.css` + `.jscpd.json`** 照抄 `vendor/dsh` 结构防线（不另造 500–550 行新上限）；
  - 将 [packages/bizsim-pack/src/client/shell.mjs](../../../packages/bizsim-pack/src/client/shell.mjs) 与 [studio-styles.mjs](../../../packages/bizsim-pack/src/client/studio-styles.mjs) 全部拆入 `*.module.css`（经 `lightningcss` 输出 `data-plugin` 样式注入并对接 DSH HMR `removeOwnedStyles`）；
  - 删除 [packages/bizsim-pack/src/client/react.mjs](../../../packages/bizsim-pack/src/client/react.mjs) 全局 `setReact` hack，组件迁 `<pack>/src/client/**/*.tsx` 直用 `PLATFORM_MODULES` 内置 `react/jsx-runtime`；
  - 拆分并发改写 [tests/contracts/dsh-whole-client.vitest.ts](../../../tests/contracts/dsh-whole-client.vitest.ts) 为多份 `.vitest.ts`/`.spec.tsx`，将 10 个 Client 变异体切至 Vitest，退役 [checks/types/dsh-client-bridge.d.ts](../../../checks/types/dsh-client-bridge.d.ts)（`probes/e2e/dom-replay.mjs` 独立开卡以守 `R-049`）。

### Phase 2：Host 入口 + DSH 耦合层 16 文件迁 `.ts`（打通两端共享 DTO）
- **范围**：[packages/bizsim-pack/src/index.js](../../../packages/bizsim-pack/src/index.js) + `src/host/`（6 文件）+ `src/hitl/`（2 文件）+ `src/cockpit/`（7 文件）= 4,869L 迁入 `<pack>/src/{index,host,hitl,cockpit}/**/*.ts`（遵守可擦除语法与 `R-008` 零 `export default`）。
- **核心动作**：
  - 将 `src/index.js` 中多导出的 `sessionDirectoryOf(ctx, agent)` 下沉至内部模块，实现 **`verify-plugin-entry-exports` 零历史债务白名单一次通过**；
  - 直连 `@deepseek-ai/cordis`、`@deepseek-ai/dsh-session-query`、`@deepseek-ai/dsh-host-webserver` 真实 `.d.ts`，彻底封死 `BUG-503`/`BUG-575`/`BUG-631` 类接口漂移与分类法误比；
  - `tsdown` 同时输出 `<pack>/lib/index.js` + `lib/client.js`，退役 [checks/types/dsh-host-bridge.d.ts](../../../checks/types/dsh-host-bridge.d.ts)，`pnpm verify` 中的隔离包安装烟测全程全绿。

### Phase 3：领域纯核（60 文件）+ `bsim` CLI 内部（24 模块）迁 `.ts` + 上线发布类型校验
- **3A 核心优先**：`state`、`document`、`paths`、`write`、`pack-id`、`session-log`、`compat` 与 `scripts/bsim/` 内部 24 模块先迁 `.ts`；CLI 打包至 `<pack>/lib/bsim-cli.js`，保持 `packages/bizsim-pack/scripts/bsim/cli.mjs` 为 2 行转发壳。
- **3B 剩余 `src/lib/`（53 文件）**：按模块依赖由底层向上分批迁 `.ts` 并清零产品包 `10` 处 `.jscpd.json` 克隆；全量产品包启用 `verify-node-next-types` 与 `verify-export-jsdoc`（按 `vendor/dsh` 真实 `restrictedPackages` 语义：未暴露 `./src/*` 时只验公开导出契约，无需为内部模块硬补 JSDoc）。

### Phase 4：仓内维护脚本与测试分两档收敛对齐 `vendor/dsh`（核销全部临时例外）
- **4A 主动专场（核心控制面先行）**：先迁 `checks/`（`57 .mjs`）与高频测试域（`tests/contracts/`、`tests/host/`），并清理 `checks/`/`tools/`/`probes/` 中的 `43` 处 `.jscpd.json` 克隆与 `@stylistic` 样式债务；
- **4B 分批清零 + 触达即迁（稳态老资产收口）**：利用 `258/279` 份纯 `node:assert/strict` 测试无需重写断言的红利，按域将剩余 `node:test`（`tests/lib/`、`tests/cli/`、`tests/checks/`）与 `tools/`（24 `.mjs`）、`probes/`（28 `.mjs`）分批迁至 Vitest 4 + `tsx`（联动 [checks/mutants/run.mjs](../../../checks/mutants/run.mjs) 51 个服务端变异体）；凡修改超过 20 行或修该域缺陷时强制同卡迁完，最终核销 §3 两项临时过渡例外。

---

## 5. BizSim 完全采用 `vendor/dsh` 全部纪律与规范的量化成本评估

按照通用宪法 §4.6 的两层口径，本仓完整采纳 `vendor/dsh` 纪律的成本可精确拆成 **Tier A（必落语言/工程/结构宪法）** 与 **Tier B（逐文件 100% 覆盖率门槛）** 两张账单：

### 5.1 Tier A（全套语言、脚本、Lint、测试与六项结构门禁，保留本仓覆盖率棘轮）

| 阶段 | 涉及体量与改动面 | 核心工作与隐藏摩擦点 | 预计人日 |
|---|---|---|---|
| **Phase 0**（工程基座 + 9 处门禁解耦 + 停血线） | ~`15` 份根配置与门禁脚本 | 建双编译面 `tsconfig`、`tsdown`、Vitest 4、`oxlint` 全家桶、六项结构门禁与停血线；解耦 `artifact.mjs` / `pack-id.mjs` / `baseline-guard.mjs` 后缀等价追踪 | **1.5–2 天** |
| **Phase 1**（Client 39 文件迁 TSX + CSS Modules + 域分层） | `39` 产品文件（`10,188L`）+ Client 测试（含 `4,491L` 巨石拆分） | 解开 `brief <-> decision-studio` 循环依赖与 16 条跨 `surfaces` 引用；抽 `45.2 KiB` CSS-in-JS 到 `*.module.css`；`10` 个 Client 变异体切 Vitest（注：`dom-replay.mjs` 独立另立卡） | **4–6 天** |
| **Phase 2**（Host 入口 + DSH 耦合面 + 共享 DTO） | `16` 产品文件（`4,869L`）+ 新建 `<pack>/src/shared/` | 把 `sessionDirectoryOf` 移出 `src/index.js`；清理真类型暴露出的潜伏跨端假定；打通 `tsdown` 双产物 + 隔离 `dsh plugin add` 烟测，退役两份桥接 `.d.ts` | **2–3 天** |
| **Phase 3**（领域纯核 + `bsim` CLI 内部） | `84` 产品文件（`src/lib` `60` + `scripts/bsim` `24`，共 `18,723L`） | 自底向上迁 `.ts`；消除 `10` 处产品克隆；启用 `verify-node-next-types` 与 `verify-export-jsdoc`；守 `R-030` 外部输入运行时校验与 51 变异体可擦除兼容 | **4–6 天** |
| **Phase 4**（`109` 维护脚本 + `279` 测试两档收口） | `109` 脚本（`27,651L`）+ `279` 测试（`74,338L`） | **4A**（`checks/` 57 脚本 + 高频 `contracts/host` 测试）+ **4B**（其余稳定测试保留 `node:assert/strict` 迁 Vitest，`47` 份子进程用例保端口/目录隔离，`43` 处脚本克隆收口） | **5–8 天** |
| **Tier A 合计** | **全仓 `529` 份源码/测试/脚本彻底同构 `vendor/dsh`** | **Phase 0–2 仅 ~`7.5–11` 天即可拦死 ~80% 线上 P1 缺陷类；全量增量推进不阻塞业务** | **~16.5–25 人日（3–5 周）** |

### 5.2 Tier B（若在 Tier A 之上再叠加 `vendor/dsh` 逐文件 100% 覆盖率门槛）

| 评估维度 | 本仓现状与真实缺口 | 增量工作与成本 | 建议节奏 |
|---|---|---|---|
| **逐文件 100% 覆盖率** | [checks/quality/coverage-baseline.json](../../../checks/quality/coverage-baseline.json) 现为 `branchFloor: 85.5`、`clientBranchFloor: 66`；共有 **`137` 个文件（`100` Host + `37` Client）合计 `933` 行容许未覆盖预算** | 补写约 137 个文件的分支与异常单测 + 借严格 TS 删去多余防呆死分支 + 为真实不可达路径标注带原因的 `/* v8 ignore -- <reason> */`：**额外 `+15–20` 人日（+3–4 周）** | **延后至 Tier A Phase 1–3 完成后再启动**：先靠严格 TS 删光 JS 时代遗留的防御性死分支，可减少约 30%–40% 无效单测 |

### 5.3 必须锁死的 4 条降本止损控制
1. **样式 `--fix` 与功能修改严格拆提交**：迁移期的 `;`/缩进/引号批量自动格式化单独落 `style:` 提交，并记入 `.git-blame-ignore-revs`，避免淹没真实行为审查与 `git blame`。
2. **禁止在 `.oxlintrc.json` / `.jscpd.json` 中写 `**/lib/**`**：必须精确写 `<pack>/lib/**`（防止重演兄弟仓漏掉 `src/lib/` 与 `tools/lib/` 的假绿事故）。
3. **保留本仓既有特色正资产**：[checks/gates/complexity.mjs](../../../checks/gates/complexity.mjs)（函数圈复杂度棘轮）与 [checks/mutants/run.mjs](../../../checks/mutants/run.mjs)（61 变异体）继续作为本仓增强资产随代码同步升级到 TS/TSX，不因照抄 `vendor/dsh` 而自废现有防线。
4. **全程守住 `openspec/rejected/` 红线**：`R-003`（零三方 runtime 依赖）、`R-008`（零 default 导出）、`R-030`（禁止一次性大爆炸全局改严、静态 TS 不替代运行时校验）、`R-043`、`R-049`、`R-051`、`R-052`、`R-053`。

---

## 6. 与并行「渐进披露与模块化治理」调研的协同排期

- 在 Phase 1 启动 Client TSX 改造前，同步消费 [bizsim-remediation-plan.md](../2026-12-07-agent-progressive-disclosure-and-modularity/bizsim-remediation-plan.md) 的 P0 Client 清单（`helpers.mjs`、`store.mjs`、`doc-actions.mjs`、`shell.mjs` 与 `dsh-whole-client.vitest.ts`），把“减行数/抽 CSS/解环”与“改 TSX + 强类型 Props + `verify-client-domain-graph`”在**同一次改动树内一次做完**；
- 模块化调研中另一个 P0 热点 `probes/e2e/dom-replay.mjs`（1,947L）保留独立开卡拆分并在 Phase 4（或触达即迁时）一并转 `.ts`，避免撑破 Phase 1 的 `R-049` 变更信封。

---

## 7. Owner 拍板推荐与最终确认点（Q1–Q4）

1. **Q1（跨仓语言宪法：完全照抄 `vendor/dsh`，写入 3 项源码校准、不设人工 `max-lines`）**：
   - **Owner 推荐**：正式采纳 [dsh-plugin-language-and-ts-architecture.md](dsh-plugin-language-and-ts-architecture.md) §2–§4 为多仓统一语言宪法（Tier A 全仓必落，Tier B 100% 覆盖率分仓按 Phase 后期排期）；同步写入 3 项源码级校准（`verify-export-jsdoc` 严格遵循 `restrictedPackages` 仅检公开导出；`oxlint` 采用上游 `tests/**` 五条放宽 + 棘轮基线并保留 `react-hooks`；`jscpd` 聚焦产品包与共享库并避开 `**/lib/**` 误排），**不设死板 `max-lines` 上限**，全盘照抄 `vendor/dsh` 的域分层与结构门禁。
2. **Q2（构建产物是否按 `vendor/dsh` 口径撤出 Git，`checks/release/artifact.mjs` 改验干净构建清单？）**：
   - **Owner 推荐（YES）**：将 [packages/bizsim-pack/client/client.js](../../../packages/bizsim-pack/client/client.js) 及未来 `<pack>/lib/**` 移出 Git 跟踪，同步升级 `checks/release/artifact.mjs`、`checks/gates/pack.mjs` 与 `pack-id.mjs` 验干净构建产物和隔离安装烟测。
3. **Q3（Phase 1 是否与模块化调研 P0 合并成同一张首发改造卡？）**：
   - **Owner 推荐（合并 Client 项，剥离 `dom-replay.mjs`）**：把 39 个客户端文件、16 条跨 `surfaces` 引用、`shell.mjs` CSS-in-JS 抽离与 `dsh-whole-client.vitest.ts` 拆分合入同一期垂直切片一次完成，`probes/e2e/dom-replay.mjs` 单立一卡以守 `R-049`。
4. **Q4（Phase 4 存量 109 份 `.mjs` 脚本与 279 份 `node:test` 测试的收敛节奏）**：
   - **Owner 推荐（Tier A 分 4A/4B 收口 + Tier B 延后）**：锁定“**Phase 0 起零新增 `.mjs`**”，Phase 1–3 先用 ~`11.5–17` 人日打穿整个产品包 `packages/bizsim-pack/`，随后开 Phase 4（4A 核心门禁/高频测试专场 + 4B 稳态旧域触达即迁分批清零），全部产品 TS 落地后再单独评估启动 Tier B。
