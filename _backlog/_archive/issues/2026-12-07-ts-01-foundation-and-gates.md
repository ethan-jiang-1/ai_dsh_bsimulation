---
status: 已结
opened: 2026-12-07
type: Task
review: agent
reviewed: 2026-12-07
reviewer: subagent:d58750b5-80f3-4ad9-b381-797af4d62c28
review_note: AC1: package.json + packages/bizsim-pack/tsconfig.json + tsconfig.scripts.json + pnpm typecheck PASS; AC2: vitest.config.ts + checks/test/run-whole-client.mjs + pnpm test:client:whole 41/41 PASS; AC3: .oxlintrc.json + .oxlintrc.staged.json + .jscpd.json + tests/checks/gates/lint-and-dup.test.ts + pnpm lint/dup PASS; AC4: checks/gates/{product-files,complexity,document-only,hygiene,static-shapes}.mjs + checks/quality/baseline-guard.mjs + checks/test/lanes.mjs + tests/checks/gates/ts-structural-guards.test.ts PASS; AC5: checks/gates/index.mjs + checks/gates/{language-discipline,verify-no-unknown-casts,verify-plugin-entry-exports,verify-client-domain-graph}.mjs + tests/checks/gates/language-discipline.test.ts + tests/checks/gates/ts-structural-guards.test.ts PASS; AC6: docs/engineering/code-discipline.md + AGENTS.md + CHARTER.md + tests/contracts/doc-contract.spec.mjs PASS; AC7: pnpm verify --strict-warnings + pnpm test (260/2497) + pnpm test:mutants (61/61) + pnpm lint + pnpm dup + pnpm typecheck + git -C vendor/dsh status clean.
---

# Issue: [1/4 · Phase 0] 搭建对齐 vendor/dsh 的 TS/Vitest/Oxlint 工程基座、语言与代码反膨胀纪律及门禁解耦

## 问题与期望结果

### 总图定位与前置依赖（4 卡序列化推进 · 第 1/4 张）

本卡源自已定性调研 [2026-12-07-typescript-alignment-with-vendor-dsh](../../research/2026-12-07-typescript-alignment-with-vendor-dsh/README.md)（[通用语言宪法](../../research/2026-12-07-typescript-alignment-with-vendor-dsh/dsh-plugin-language-and-ts-architecture.md)、[跨仓对接与例外指南](../../research/2026-12-07-typescript-alignment-with-vendor-dsh/cross-repo-adoption-and-exception-guide.md)、[BizSim 现状审计](../../research/2026-12-07-typescript-alignment-with-vendor-dsh/2026-12-07-bizsim-language-audit.md)、[BizSim 迁移方案](../../research/2026-12-07-typescript-alignment-with-vendor-dsh/bizsim-typescript-migration-plan.md)），是 Tier A 全仓对齐 `vendor/dsh` 工程纪律的**第 1 张首发地基卡**，前置阻塞下游 3 张按序落地的卡：

1. **本卡（1/4 · Phase 0，预计 1.5–2 人日）**：[2026-12-07-ts-01-foundation-and-gates](2026-12-07-ts-01-foundation-and-gates.md) —— 工程基座 + 语言/代码反膨胀纪律建制 + 7 处门禁兼容 + 4 项停血守卫（零产品运行时改动）。
2. **下游第 2 张（2/4 · Phase 1，预计 4–6 人日）**：[2026-12-07-ts-02-client-tsx-and-domain-graph](2026-12-07-ts-02-client-tsx-and-domain-graph.md) —— Web Client 39 文件迁 TSX + `*.module.css` + 域分层 0 债务 + 废 400L 悬崖 + 拆 `dsh-whole-client.vitest.ts` + 10 Client 变异体切 Vitest。
3. **下游第 3 张（3/4 · Phase 2+3，预计 6–9 人日）**：[2026-12-07-ts-03-pack-host-lib-and-lib-distribution](2026-12-07-ts-03-pack-host-lib-and-lib-distribution.md) —— Host 16 + Lib 60 + CLI 24 文件全迁严格可擦除 `.ts` + 下沉 `sessionDirectoryOf` + 清零产品包克隆 + 一次性完成 `<pack>/lib/**` 与 `client/client.js` 撤出 Git 的 `class: protected` 发布切点。
4. **下游第 4 张（4/4 · Phase 4，预计 5–8 人日）**：[2026-12-07-ts-04-scripts-and-vitest-convergence](2026-12-07-ts-04-scripts-and-vitest-convergence.md) —— `checks/`/`tools/`/`probes/` 与 279 份 `node:test` 收敛到 `tsx` + Vitest 4，核销临时例外并闭环 Tier A 纪律。

### 核心问题（4 类实盘工程缺口）

当前仓库停留在“宽松 `checkJs --noImplicitAny false` + 手写 `node:test` `.mjs` + Client 400L 死红线”，直接造成四类持续失血：

1. **缺全仓常驻「语言控制」与「代码长度/防膨胀」纪律及机械停血线**：
   - **语言失控**：仓库没有任何常驻权威规则规定“什么层必须用什么语言”，也没有门禁阻止新需求继续开 `.mjs` 产品文件、`.mjs` 维护脚本、`.mjs` 测试或新 `as unknown` 逃逸；仅靠 `tsc --checkJs`（允许隐式 `any`）漏掉了 `BUG-503`/`BUG-554`/`BUG-556`/`BUG-575`/`BUG-625`/`BUG-631` 等整类缺陷。
   - **代码长度与膨胀控制失衡**：对照 [`vendor/dsh`](../../vendor/dsh/AGENTS.md)，上游**不设死板单文件 `max-lines` 上限**，而是靠 4 道结构防线治本（域分层单向依赖 `verify-client-domain-graph` + 极简入口 `verify-plugin-entry-exports` + 单行行宽 `@stylistic/max-len: 140` 与 CSS Modules 物理分离 + `.jscpd.json` `60tok/6L` 克隆阻断 + 按“纠缠状态机”拆模块）。本仓目前反其道而行之：缺少上游 4 道结构防线，却在 `tests/contracts/client-modules.spec.mjs` 写死 400 行硬红线，把 `packages/bizsim-pack/src/client/` 逼出 `19` 个 `352–399L` 贴线压行文件和字典浅拆，且完全挡不住 `shell.mjs` 单行 `1,160` 字符 CSS-in-JS 与 `16` 条跨 `surfaces` 相互引用。
2. **根 `package.json` 缺失 `14` 个必需 `devDependencies`**：目前根上连 `react`、`react-dom`、`@types/react`、`@types/react-dom`、`jsdom`、`vite-tsconfig-paths`、`vitest` 均未安装（`checks/test/run-whole-client.mjs` 偷调 `vendor/dsh/node_modules/.bin/vitest`），同时缺 `@vitest/coverage-v8`、`lightningcss`、`oxlint`、`oxlint-tsgolint`、`eslint-plugin-sonarjs`、`@stylistic/eslint-plugin`、`jscpd`。
3. **缺双编译面 `tsconfig`、统一根 `vitest.config.ts` 与 `oxlint`/`jscpd` 配置体系**：尚无 Host/Client 双编译面工程配置与脚本型 `tsconfig.scripts.json`，也未建立 `vendor/dsh` 级别的 `typeAware: true` + `sonarjs` + `@stylistic` + `react-hooks` 静态门禁与 `pre-commit` 秒级 staged lint。
4. **现有 `7` 处核心门禁/护卫硬编码 `.mjs`**：`checks/gates/product-files.mjs`、`checks/gates/complexity.mjs`、`checks/gates/document-only.mjs`、`checks/gates/hygiene.mjs`、`checks/gates/static-shapes.mjs`、`checks/quality/baseline-guard.mjs`、`checks/test/lanes.mjs` 当前无法识别 `.ts`/`.tsx`/`.css`，且 `baseline-guard.mjs` 会在 `.mjs → .ts/.tsx` 改名时将其误判为“低于阈值的新增文件”而误杀。

### 期望结果

在不改动任何已交付产品运行时代码、不修改 `packages/bizsim-pack/package.json` / `packages/bizsim-pack/client/client.js` / `behaviorDigest`、且绝对不触碰 `vendor/dsh/` 的前提下：

1. **把语言控制纪律与代码长度/防膨胀纪律正式固化为常驻规范 + 机械门禁**：
   - **语言控制纪律**：100% 以 `vendor/dsh` 为默认基准确立全仓 `.ts`/`.tsx` + `*.module.css` + Vitest 4 + `tsx` 脚本 + `oxlint` 全家桶规矩；登记全仓唯一闭集例外（3 项永久约束：`packages/bizsim-pack/scripts/bsim/cli.mjs` 薄转发壳、`packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs` 案件独立零构建运行器、`tools/dev/env.sh` 及既有 `.sh`；2 项带退场条件的临时过渡：存量 `.mjs` 测试与存量 `.mjs` 维护脚本），**当天通过门禁锁死全仓零新增 `.mjs`**；
   - **代码长度与防膨胀纪律**：完整复刻 `vendor/dsh` 结构防膨胀组合拳——**不立死板 `max-lines` 硬上限**，以 `@stylistic/max-len: 140`（禁止压行）+ CSS Modules 物理分离（Phase 1 落）+ `verify-client-domain-graph`（禁止跨兄弟域互调）+ `verify-plugin-entry-exports`（极简入口）+ `.jscpd.json`（`60tok/6L` 克隆阻断）+ 保留本仓 `checks/gates/complexity.mjs`（单函数圈复杂度 `<= 40` 只减不增棘轮）+ 常驻文档披露预算（`AGENTS.md <= 100L`、`CHARTER.md <= 135L`）共同控长。
2. 建齐 14 个 `devDependencies`、双编译面 `tsconfig`、统一根 `vitest.config.ts`（含单实例 React `resolve.alias`）、`.oxlintrc.json` / `.oxlintrc.staged.json` / `.jscpd.json` 与 `pre-commit` 钩子。
3. 升级全部 7 处存量门禁兼容 `.ts`/`.tsx`/`.css` 及改名等价追踪，并上线 4 项停血/结构守卫（全部具备先红后绿负例单测），为下游 Issue 2/3/4 扫清所有工程阻塞。

## 当前情况

基于审计基线 `bd8c2d7c` 与研究定性日（2026-12-07）实盘核查数据：

- **产品包**：`packages/bizsim-pack/` 共 `140 .mjs + 1 .js`（`34,040L`），`0` 处 `.ts`/`.tsx`。其中 `packages/bizsim-pack/src/index.js` 除了 `{ name, Config, apply }` 外多导出了 `sessionDirectoryOf(ctx, agent)`；`packages/bizsim-pack/src/client/` 39 文件含 `16` 条跨 `surfaces` 引用（含 `brief <-> decision-studio` 直接环）+ `4` 条顶层反向引用 + `19` 个贴线 `352–399L` 文件；`packages/bizsim-pack/client/client.js`（`10,187L`）当前随 Git 跟踪。
- **测试树**：`tests/` 含 `279 .mjs`（`257` 套 / `2,733` 用例，`74,338L`）+ `2 .ts`（`4,804L`）；全仓 `25` 处存量 `as unknown` 全在测试 `.ts` 内（产品源码 `0` 处）；`checks/test/run-whole-client.mjs` 仍直接拼出 `vendor/dsh/node_modules/.bin/vitest` 路径运行。
- **维护脚本树**：`checks/` `57 .mjs`、`tools/` `24 .mjs + 5 .sh + 2` 无后缀 hook、`probes/` `28 .mjs`、`snapshots/` `1 .mjs`（与 `3 .ts` 脚本合计 `109 .mjs + 3 .ts`，`27,818L`）；`jscpd`（`60tok/6L`）扫描出产品包 `10` 处克隆（`118L, 0.64%`）、脚本层 `43` 处克隆（`379L, 1.16%`）。
- **现有门禁硬编码点**：
  - `checks/gates/product-files.mjs`：只匹配 `.mjs`/`.js`；
  - `checks/gates/complexity.mjs`：仅按 JS 解析；
  - `checks/gates/document-only.mjs`：`CHANNEL_FILES` / `CASE_IO_KERNEL_FILES` / `DSH_HOME_DEPLOY_FILES` / `PACK_META_FILES` 写死 `.mjs`；
  - `checks/gates/hygiene.mjs`：`TEXT` 与 `CODE_FILE` 正则漏 `.tsx` 与 `.css`；
  - `checks/gates/static-shapes.mjs`：对同一批 `checked` 文件连跑两遍 `tsc`（非严格 + `--strictNullChecks`），且未调用 `tsc -b` 或 `tsconfig.scripts.json`；
  - `checks/quality/baseline-guard.mjs`：新增文件触发 `NEW_FILE_MAX_UNCOVERED`，改名 `.mjs → .ts/.tsx` 无等价延续；
  - `checks/test/lanes.mjs`：只识别 `.spec.mjs` / `.e2e.mjs` / `.entry.mjs` / `.test.mjs`；
  - `CHARTER.md` 当前 `133/135` 行，`AGENTS.md` 当前 `54/100` 行。

## 未决问题

无；语言选型、3 条 DSH 源码校准（`verify-export-jsdoc` 严格遵循 `restrictedPackages` 仅验公开导出、`oxlint` 采用上游测试 5 条放宽 + 补强 `react-hooks`、`jscpd` 精准排除 `packages/bizsim-pack/lib/**` 绝不写 `**/lib/**`）、不设死板 `max-lines` 改用结构防膨胀纪律，以及 4 卡边界均已在研究定性阶段拍板。实施时唯一需留意的是：`CHARTER.md` 仅余 2 行预算余量，追加语言与反膨胀不变量指针时须同步精简既有冗句以守住 `tests/contracts/doc-contract.spec.mjs` 的 `135L` 上限和禁止静态数量词规则。

## 下一步

按以下 7 个顺序步骤落地，每步自证通过后推进下一步：

1. **补齐根 `package.json` 14 个 `devDependencies` 与公共命令**：
   - 在根 `package.json` `devDependencies` 补齐对齐 `vendor/dsh/package.json` 兼容版本的 `react`、`react-dom`、`@types/react`、`@types/react-dom`、`jsdom`、`vite-tsconfig-paths`、`vitest`、`@vitest/coverage-v8`、`lightningcss`、`oxlint`、`oxlint-tsgolint`、`eslint-plugin-sonarjs`、`@stylistic/eslint-plugin`、`jscpd`，并增加 `lint` / `lint:staged` / `dup` 脚本；
   - 核验 `packages/bizsim-pack/package.json` 保持零改动（严守 `R-003`）。
2. **搭建双编译面 `tsconfig` 与统一根 `vitest.config.ts`**：
   - 创建 `<pack>/tsconfig.json`（Solution Root：`files: []` + `references: ["./tsconfig.host.json", "./tsconfig.client.json"]`；构建/检查必须走 `tsc -b`，禁用静默空跑的 `tsc -p`）、`<pack>/tsconfig.host.json`（`extends: "../../vendor/dsh/tsconfig.base.json"`，显式 `"paths": {}` 清零、`types: ["node"]`、过渡期 `allowJs: true`）、`<pack>/tsconfig.client.json`（`extends: "../../vendor/dsh/tsconfig.base.client.json"`，显式 `"paths": {}` 清零、按本仓路径覆盖 `typeRoots` / `types` 并引入 `<pack>/src/client/css-modules.d.ts`）、根 `tsconfig.scripts.json`（纳管 `checks/`、`tools/`、`probes/`、`tests/` 与配置文件）；
   - 创建根 `vitest.config.ts`（复刻 `vendor/dsh/vitest.config.ts`：`pool: 'forks'`、`vitestExecArgv` `--no-webstorage`、`standardDecoratorPlugin()`、`vite-tsconfig-paths`，并在 `resolve.alias` 强制将 `react` / `react/jsx-runtime` / `react/jsx-dev-runtime` / `react-dom` 锚定到仓库根 `./node_modules/` 防双 React 实例 Hooks 崩溃）；更新 `checks/test/run-whole-client.mjs` 调用根 Vitest（不再拼 `vendor/dsh/node_modules/.bin/vitest`）。
3. **上线 `oxlint` 全家桶、`.jscpd.json` 与 `pre-commit` 秒级钩子**：
   - 创建 `.oxlintrc.json`（精确镜像 `vendor/dsh/.oxlintrc.json`：`categories.correctness: "off"`，显式 ~65 条 `typescript/*` 含 `typeAware: true` + 8 条 `sonarjs/*` + 10 条 `@stylistic/*` 含 **`max-len: 140`** 禁压行 + 测试 5 条放宽 + 补强 `react-hooks/rules-of-hooks` 与 `react-hooks/exhaustive-deps`；**`ignorePatterns` 必须精确写 `packages/bizsim-pack/lib/**`，严禁写 `**/lib/**`**）、`.oxlintrc.staged.json`（`extends: ["./.oxlintrc.json"]` 且 `typeAware: false`）、`.jscpd.json`（`minTokens: 60, minLines: 6, mode: "mild"`，排除 `**/tests/**`、`tsdown*.config.ts`、`packages/bizsim-pack/lib/**`，以当前存量克隆清单作只减不增基线）；
   - 更新 `tools/dev/hooks/pre-commit`，接入 `.oxlintrc.staged.json` 对暂存 TS/TSX 变更执行秒级 lint 检查。
4. **升级 7 处现有门禁/护卫兼容 `.ts`/`.tsx`/`.css`**：
   - 升级 `checks/gates/product-files.mjs`（兼容 `.mjs`/`.js`/`.ts`/`.tsx`）、`checks/gates/complexity.mjs`（按扩展名选择 `ScriptKind.TS`/`TSX`/`JS` 解析，保留函数圈复杂度 `<= 40` 棘轮）、`checks/gates/document-only.mjs`（4 个关键路径集合兼容同干 `.mjs`/`.ts` 并支持 TS/TSX AST 解析）、`checks/gates/hygiene.mjs`（`TEXT` / `CODE_FILE` 纳入 `.tsx` 与 `.css`）、`checks/gates/static-shapes.mjs`（消除对同批文件的重复双跑，串联 `tsc -b packages/bizsim-pack` 与 `tsc -p tsconfig.scripts.json`）、`checks/quality/baseline-guard.mjs`（实现 `.mjs → .ts/.tsx` 后缀改名等价追踪：旧键消失且同干 `.ts`/`.tsx` 出现时沿用原 `maxUncovered` 上限且只减不增）、`checks/test/lanes.mjs`（在不扰动 `checks/test/suite-census.json` 既有 257 套的前提下支持 `.spec.ts`/`.spec.tsx`/`.e2e.ts`/`.test.ts` 车道发现），并为每处改造补齐单测与负例。
5. **实现并注册 4 项停血与结构防膨胀机械守卫**：
   - 在 `checks/gates/` 实现并注册进 `checks/gates/index.mjs` 与 `checks/README.md`（同步通过 `doc-maps` 与 `surface` 门禁）：
     1) **语言纪律守卫（`<repo>/checks/gates/language-discipline.mjs`）**：冻结全仓存量 `.mjs` 清单 + 3 项永久闭集例外（`packages/bizsim-pack/scripts/bsim/cli.mjs`、`packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs`、`tools/dev/env.sh` 及既有 `.sh`），**任何新增 `.mjs` 产品文件、测试或脚本立即判红**，且当存量 `.mjs` 已迁出却未从基线删除时同样判红（防清单说谎）；
     2) **`<repo>/checks/gates/verify-no-unknown-casts.mjs`**：复刻 `vendor/dsh/scripts/verify-no-unknown-casts.ts` 词法指纹棘轮，冻结当前测试树 `25` 处 `as unknown` 基线，禁止任何新增；
     3) **`<repo>/checks/gates/verify-plugin-entry-exports.mjs`**：复刻 `vendor/dsh/scripts/verify-plugin-entry-exports.ts`，暂将 `packages/bizsim-pack/src/index.js` 的 `sessionDirectoryOf` 记为唯一存量债务（由 Issue 3 清零），严禁新增任何多余导出或 `export default`；
     4) **`<repo>/checks/gates/verify-client-domain-graph.mjs`**：复刻 `vendor/dsh/scripts/verify-client-domain-graph.ts`，冻结 `packages/bizsim-pack/src/client/` 现存 `16` 条跨 `surfaces` 引用 + `4` 条顶层反向引用（由 Issue 2 清零），严禁新增跨兄弟域互调。
6. **沉淀常驻纪律文档并接通仓库入口链**：
   - 新建 `<repo>/docs/engineering/code-discipline.md`（写清：R1–R8 语言规矩、唯一闭集例外登记表、脚本 `tsx` + Vitest 治理、`vendor/dsh` 无 `max-lines` 的五件套反膨胀组合纪律、Tier A vs Tier B 边界；严格遵守 `tests/contracts/doc-contract.spec.mjs` 禁止静态数量词且不引用 `_backlog/`）；
   - 更新 `docs/README.md`、`AGENTS.md`（保 `<= 100` 行）与 `CHARTER.md`（在保持 `<= 135` 行的前提下登记语言与反膨胀不变量及检测器指针）。
7. **先红后绿反证与全链回归验收**：
   - 为 4 项新守卫、`baseline-guard` 改名追踪、`lanes` `.ts`/`.tsx` 识别与 `oxlint` / `jscpd` 跑出完整负例测试（故意放进新 `.mjs`、新 `as unknown`、改名抬高 `maxUncovered`、新增跨 `surfaces` 引用、新增入口导出、超 140 字符单行、6 行复制克隆均必红，清理后必绿）；
   - 全量执行 `pnpm verify --strict-warnings && pnpm test && pnpm test:mutants && pnpm test:client:whole && pnpm lint && pnpm dup && pnpm typecheck`，核验 `git -C vendor/dsh status` 为空。

## 方案与取舍

已核查 `pnpm openspec:rejected` 与 `openspec/triggers.md`：
- **遵守 [`R-001`](../../openspec/rejected/platform.md#r-001)**：`vendor/dsh` 保持绝对只读，仅继承其 `tsconfig.base*.json`、`vitest.shared.ts` 与公开导出，零改动 `vendor/dsh/`。
- **遵守 [`R-003`](../../openspec/rejected/platform.md#r-003)**：全部 14 个新包仅安装到仓库根 `devDependencies`，`packages/bizsim-pack/package.json` 保持零第三方运行时 `dependencies`。
- **遵守 [`R-008`](../../openspec/rejected/platform.md#r-008)**：`verify-plugin-entry-exports` 从机制上封死 `export default` 回归。
- **遵守 [`R-030`](../../openspec/rejected/repo.md#r-030)**：拒绝大爆炸全局切严格，Phase 0 先建基座与停血线，不重写 141 个存量产品文件；同时在 `code-discipline.md` 中明文重申静态 TS 不替代外部输入运行时校验器。
- **遵守 [`R-047`](../../openspec/rejected/repo.md#r-047) / [`R-048`](../../openspec/rejected/repo.md#r-048) / [`R-049`](../../openspec/rejected/repo.md#r-049)**：不建 `notes/` 或第二套决策台账，不把仓级 linter/门禁规则塞入 `openspec/specs/`，用单个 `skip_specs: true` 变更推进。
- **遵守 [`R-051`](../../openspec/rejected/repo.md#r-051) / [`R-052`](../../openspec/rejected/repo.md#r-052) / [`R-053`](../../openspec/rejected/repo.md#r-053) / [`R-058`](../../openspec/rejected/repo.md#r-058)**：所有新门禁仅作 `judge` 驻留 `checks/gates/`，车道后缀互斥、`baseline-guard` 只严不松、`CHARTER.md <= 135` 行。
- **排期边界取舍**：本卡**故意不改** `packages/bizsim-pack/client/client.js`、`checks/release/artifact.mjs`、`checks/gates/pack.mjs` 与 `packages/bizsim-pack/src/lib/pack-id.mjs`（留给 Issue 3 一次性处理 `class: protected` 发布切点），也不在本卡拆废 `tests/contracts/client-modules.spec.mjs` 的 400L 规则（必须等 Issue 2 将 `verify-client-domain-graph` 清零且 `*.module.css` 落地后再先立后废）。
- **`openspec/triggers.md` 核查**：无冲突触发器命中；保持 `T-001..T-033` 现状。

## 验收标准

- [ ] **AC1（依赖与双编译面底座）**：根 `package.json` 补齐 14 个 `devDependencies`，`packages/bizsim-pack/package.json` 保持零改动（`R-003`）；`<pack>/tsconfig.json`、`tsconfig.host.json`（`paths: {}`）、`tsconfig.client.json`（`paths: {}` + `css-modules.d.ts`）与根 `tsconfig.scripts.json` 就位；`pnpm typecheck` 通过双叶 `tsc -b` + `tsconfig.scripts.json` + 存量单遍 `--strictNullChecks` 且移除双跑冗余。
- [ ] **AC2（统一根 Vitest 4 底座）**：根 `vitest.config.ts` 按 `vendor/dsh` 配置 `pool: 'forks'`、`--no-webstorage`、`standardDecoratorPlugin()` 与单实例 React `resolve.alias`，`pnpm test:client:whole` 全绿且不再直调 `vendor/dsh/node_modules/.bin/vitest`。
- [ ] **AC3（Oxlint 全家桶、行宽与克隆防膨胀控制）**：`.oxlintrc.json`（`categories.correctness: "off"` + `typeAware: true` + `sonarjs` + `@stylistic/max-len: 140` + `react-hooks` + 精确 `packages/bizsim-pack/lib/**` 忽略）、`.oxlintrc.staged.json`（接入 `tools/dev/hooks/pre-commit`）与 `.jscpd.json`（`60tok/6L`）上线，`pnpm lint` 与 `pnpm dup` 全绿且有负例单测验证行宽、类型感知违规与重复克隆均可拦红。
- [ ] **AC4（7 处存量门禁 `.ts`/`.tsx`/`.css` 兼容与改名追踪）**：`checks/gates/product-files.mjs`、`complexity.mjs`、`document-only.mjs`、`hygiene.mjs`、`static-shapes.mjs`、`checks/quality/baseline-guard.mjs`、`checks/test/lanes.mjs` 全部兼容 `.ts`/`.tsx`/`.css` 并附带单测与负例；`baseline-guard` 证明 `.mjs → .ts/.tsx` 改名在 `maxUncovered` 不升高时放行、升高时判红。
- [ ] **AC5（4 项语言与结构防膨胀守卫当天止血）**：零新增 `.mjs` 守卫（冻结存量与 3 永久+2 过渡闭集例外且过期条目判红）、`verify-no-unknown-casts`（冻结 25 处基线）、`verify-plugin-entry-exports`（冻结 1 处 `sessionDirectoryOf` 债务）、`verify-client-domain-graph`（冻结 16+4 跨域引用）全部注册进 `checks/gates/index.mjs`、`pnpm verify` 与 `checks/README.md`，且各自具备先红后绿负例单测。
- [ ] **AC6（常驻纪律文档与入口披露预算守恒）**：`<repo>/docs/engineering/code-discipline.md` 完整写入语言控制纪律、唯一闭集例外表、脚本治理与无 `max-lines` 的 `vendor/dsh` 反膨胀组合纪律并接入 `docs/README.md`、`AGENTS.md`（`<= 100L`）与 `CHARTER.md`（`<= 135L`），`tests/contracts/doc-contract.spec.mjs` 及 `docs-links`/`doc-maps`/`surface` 全绿。
- [ ] **AC7（全链洁净回归与 `vendor/dsh` 零改动）**：`pnpm verify --strict-warnings && pnpm test && pnpm test:mutants && pnpm test:client:whole && pnpm lint && pnpm dup && pnpm typecheck` 全绿，`git -C vendor/dsh status` 为空，零产品运行时文件被改动。

## Change map

- change_count: 1
- changes: `ts-01-foundation-and-gates`
- carried_by: none
- why_this_many: All Phase 0 deliverables are repo-side tooling, compiler/linter configs, standing discipline docs, and non-breaking gate readiness (`skip_specs: true`, zero shipped `packages/bizsim-pack/**` runtime edits); landing them as one cohesive change establishes the toolchain, zero-new-`.mjs` freeze, and anti-bloat detectors atomically before Issue 2/3/4 begin product and script migrations.
- not_split_because: Compiler configs (`tsconfig*`/`vitest.config.ts`/`.oxlintrc*`/`.jscpd.json`), the 7 `.ts`/`.tsx`-ready gate upgrades, the 4 bleeding-stop guards, and the standing `code-discipline.md` / `CHARTER.md` / `AGENTS.md` entries cross-reference each other and must pass `pnpm verify --strict-warnings` and `doc-contract.spec.mjs` together.
- landing_order: `ts-01-foundation-and-gates` (1/1; guarded seam — touches `CHARTER.md` and `checks/gates/`, requires `review: user` or independent `reviewer: subagent:<id>`)

## 落地关联

- change: `ts-01-foundation-and-gates` (archived 2026-12-07)
