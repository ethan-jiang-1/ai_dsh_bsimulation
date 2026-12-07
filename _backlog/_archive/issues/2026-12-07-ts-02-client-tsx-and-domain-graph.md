---
status: 已结
opened: 2026-12-07
type: Task
review: agent
reviewed: 2026-12-08
reviewer: subagent:e4c79914-c1ff-4ff6-b2bb-f576e1a27663
review_note: Independent TS Client Refactor Reviewer (e4c79914) audited full diff; critical unbound openTabFromTarget, shared contracts DTO alignment, doc-structure/surface/docs-links gaps all resolved and verified green. AC1: packages/bizsim-pack/src/client/ + tsconfig.client.json; AC2: tools/build/client.mjs + *.module.css + M45; AC3: checks/quality/client-domain-graph.baseline.json + tests/contracts/client-modules.spec.mjs; AC4: packages/bizsim-pack/src/shared/{contracts,what-if}.ts; AC5: tests/helpers/whole-client-harness.ts + tests/contracts/dsh-whole-client-*.vitest.ts; AC6: checks/mutants/run.mjs + checks/quality/coverage-baseline.json; AC7: pnpm verify --strict-warnings + test:coverage + test:client:whole + test:bilingual + test:page + test:mutants + export-dist clean settlement.
---

# Issue: [2/4 · Phase 1] Web Client 39 文件迁 TSX + CSS Modules、域分层清零（取代 400L 悬崖）与 whole-client 巨石拆分

## 问题与期望结果

### 总图定位与前置依赖（4 卡序列化推进 · 第 2/4 张）

本卡源自已定性调研 [2026-12-07-typescript-alignment-with-vendor-dsh](../../research/2026-12-07-typescript-alignment-with-vendor-dsh/README.md)（[通用语言宪法](../../research/2026-12-07-typescript-alignment-with-vendor-dsh/dsh-plugin-language-and-ts-architecture.md)、[BizSim 现状审计](../../research/2026-12-07-typescript-alignment-with-vendor-dsh/2026-12-07-bizsim-language-audit.md)、[BizSim 迁移方案](../../research/2026-12-07-typescript-alignment-with-vendor-dsh/bizsim-typescript-migration-plan.md)），并与模块化调研 P0 清单（[bizsim-remediation-plan.md](../../research/2026-12-07-agent-progressive-disclosure-and-modularity/bizsim-remediation-plan.md)）的 Client 项合流一次交付：

- **硬前置依赖**：必须等待 **Issue 1（1/4）** [2026-12-07-ts-01-foundation-and-gates](2026-12-07-ts-01-foundation-and-gates.md) 已结归档（根 Vitest 4、单实例 React alias、双编译面 `tsconfig.client.json`、`oxlint` + `react-hooks` + `sonarjs` + `max-len: 140`、`.jscpd.json`、`verify-client-domain-graph` 与 `baseline-guard` 改名追踪均已就位）。
- **下游依赖**：本卡结束后方解锁 **Issue 3（3/4）** [2026-12-07-ts-03-pack-host-lib-and-lib-distribution](../../issues/2026-12-07-ts-03-pack-host-lib-and-lib-distribution.md) 与 **Issue 4（4/4）** [2026-12-07-ts-04-scripts-and-vitest-convergence](../../issues/2026-12-07-ts-04-scripts-and-vitest-convergence.md)。

### 核心问题（语言 + 代码长度与结构膨胀三重缠绕）

1. **Client 语言失守与 P1 重灾区**：`packages/bizsim-pack/src/client/` 全部 39 个文件（`10,188L`）曾长期停留为 `.mjs`，依赖全局 `setReact` hack（原 `react.mjs`）、`731` 处手写 `createElement`/`h()` 与 `1,609` 处 `var`，曾直接造成 `BUG-554`/`BUG-556`/`BUG-625` 等线上缺陷；与 Host 的共享枚举/DTO 仅靠人工同步和原桥接文件 `dsh-client-bridge.d.ts` 维系。
2. **用错「代码长度控制方式」引发结构畸形与盲区**：
   - `tests/contracts/client-modules.spec.mjs` 设立的 400 行硬红线把 `19` 个文件逼到 `352–399L` 贴线压行（如 `registration.mjs` `399L`、`helpers.mjs` `398L`、`cases.mjs` `398L`、`brief.mjs` `397L`、`quickstart.mjs` `396L`）且迫使字典浅拆；
   - 与此同时，`45.2 KiB` 内联 CSS-in-JS 字符串塞在原 `packages/bizsim-pack/src/client/` 的 `shell.mjs`（单行达 `1,160` 字符，绕过 `ignoreStrings: true` 的 `max-len`）与 `studio-styles.mjs`；
   - 模块边界已严重粘连：实测存在 **`16` 条跨 `surfaces` 互相引用**（含 `brief.mjs` 与 `decision-studio.mjs` 直接环依赖）及 **`4` 条顶层反向引用**，这才是堆大文件却治不住的真病根。
3. **测试巨石 hotspots 税高昂**：原单文件 `dsh-whole-client.vitest.ts` 已达 `4,491L`（曾在原 `whole-client.vitest.config.ts` 硬编码单路径），且 `10` 个 Client 变异体仍挂在旧执行器上。

### 期望结果

在**不改变既有驾驶舱 UI/UX 对外行为与发布打包位置**的前提下（打包产物仍暂写往 `packages/bizsim-pack/client/client.js`，把撤出 Git 跟踪的 `protected` 发布切点统一留给 Issue 3）：

1. 抽出零 `node:*` 依赖共享纯核 `<pack>/src/shared/`；
2. 将 `packages/bizsim-pack/src/client/` 39 个模块全量迁入严格 `.tsx`/`.ts`（直连 DSH `PLATFORM_MODULES` 内置 `react/jsx-runtime`，删掉原 `react.mjs`、退役原 `dsh-client-bridge.d.ts`）并将 `45.2 KiB` CSS-in-JS 全部拆入 `*.module.css`（经 `tsdown` + `lightningcss` 输出 `data-plugin` scoped 样式并支持 HMR `removeOwnedStyles`）；
3. 重构目录为严格 `contract/` ← `<domain>/` ← `apply.ts` 三层单向依赖，**清零 `verify-client-domain-graph` 全部 `16+4` 存量跨域/环债务，并在新防线就位后正式废除旧 400L 死红线**，转由 `vendor/dsh` 同构纪律（域分层 0 债务 + `@stylistic/max-len: 140` + `*.module.css` + `.jscpd.json` 0 克隆 + `complexity.mjs` 棘轮）控长防膨胀；
4. 拆分原 `dsh-whole-client.vitest.ts`（`4,491L`）为共享深模块辅助 + 多份正交域 Vitest 套件（`tests/contracts/dsh-whole-client-*.vitest.ts`），并将 `10` 个 Client 变异体迁至 Vitest。
5. *(剪枝声明：模块化 P0 里的 `probes/e2e/dom-replay.mjs`（`1,947L`）属独立浏览器探针，为守住 `R-049` 变更信封不绑入本卡，留由后续独立切片或在 Issue 4 迁 `.ts` 时拆清。)*

## 当前情况

- `packages/bizsim-pack/src/client/`：39 个 `.mjs`（`10,188L`），其中 `45.2 KiB` CSS 写在 JS 模板字符串里；`16` 条跨 `surfaces` 引用 + `4` 条顶层反向引用已由 Issue 1 的 `verify-client-domain-graph` 冻结作存量债；`19` 个文件处于 `352–399L`。
- 测试与基线：原 `dsh-whole-client.vitest.ts` `4,491L`；`tests/contracts/dsh-slot-runtime.vitest.ts` 并列在 Vitest 中；`checks/quality/coverage-baseline.json` 记录 Client `39` 文件、`clientBranchFloor: 66`、`clientUncovBudgetSum: 370`；`checks/mutants/run.mjs` 含 `10` 个 Client 变异体；`probes/e2e/dom-replay.mjs` 已作为真实 DOM 几何探针接入 `pnpm test:page`。
- `tools/build/client.mjs` 当前直接调用 `rolldown` 构建单文件 JS，尚无 `lightningcss` CSS Modules 样式注入管线。

## 未决问题

无；与模块化调研 Client P0 合并落地、`dom-replay.mjs` 剥离另立，以及“先立后废 400L 硬红线（完全照抄 `vendor/dsh` 域分层+行宽+样式分离）”均已在研究阶段定案。样式抽离与 JSX 改写带来的纯格式 diff 应与逻辑重整清晰拆 commit（格式化单独记入 `.git-blame-ignore-revs`）。

## 下一步

1. **建立共享纯核 `<pack>/src/shared/`**：
   - 将前后端共享的 Projection DTO、阶段/状态/决策枚举、错误码常量与纯校验类型沉淀至 `<pack>/src/shared/`，严格禁止导入 `node:*` 或 Host 私有包，确保同时被 `tsconfig.client.json`（无 `@types/node`）与 `tsconfig.host.json` 零报错编译。
2. **升级 `tools/build/client.mjs` 为 `tsdown` + `lightningcss` CSS Modules 管线**：
   - 复刻 `vendor/dsh/packages/client/tsdown.client.ts` 契约：保持 `format: 'cjs'`、`platform: 'browser'`、单文件 `window.__ModuleLoader__.load({ id, factory })` 包装、零顶层 `import`/`export`、仅导出 `{ apply, inject }`；
   - 集成 `lightningcss` 编译 `*.module.css` 并生成 `<style data-plugin="dsh-bizsim-pack" data-plugin-css="...">` 样式注入逻辑，对接 DSH `entry-lifecycle` `removeOwnedStyles(id)` HMR 自动回收；本卡打包目标仍保持 `packages/bizsim-pack/client/client.js`（发包/入库切点统一留给 Issue 3）。
3. **三层拓扑重构 + 39 文件迁 TSX/TS + CSS Modules 抽离**：
   - 建立 `packages/bizsim-pack/src/client/` 的三层目录结构：`contract/`（共享 Props/Slot/Store 类型契约） ← `<domain>/`（各正交 UI 域，严格禁止跨兄弟域 import） ← `apply.ts`（唯一装配点）；
   - 按 `vendor/dsh` `Migrations preserve behavior` 原则解除 `brief` <-> `decision-studio` 循环依赖、全部 `16` 条跨 `surfaces` 引用与 `4` 条顶层反向引用；
   - 把原 `packages/bizsim-pack/src/client/` 中 `shell.mjs` 与 `studio-styles.mjs` 内的全部 `45.2 KiB` CSS 抽为多行格式化的 `*.module.css` / CSS 样式表（保持 `--dsw-*` token 与双语字典 key 零改动）；
   - 删除全局 `setReact` hack（原 `react.mjs`），39 个模块全部改写为严格 `.tsx`/`.ts`（`jsx: "react-jsx"` 直连 `PLATFORM_MODULES` `react/jsx-runtime`，守 `R-041` 不把可选服务塞入顶层 `inject`，守 `R-040` 不用 `createPortal`/`MutationObserver`）；同步更新 `packages/bizsim-pack/src/client/README.md` 模块地图。
4. **先立后废代码长度规则与清理债务清单**：
   - 在 `verify-client-domain-graph` 实测清零全部 `16+4` 存量债务、`oxlint`（含 `typeAware: true` + `react-hooks` + `sonarjs` + `@stylistic/max-len: 140`）全绿、`.jscpd.json` Client 克隆归零且所有 `*.module.css` 落地后，从 `tests/contracts/client-modules.spec.mjs` 与 `packages/bizsim-pack/src/client/README.md` 正式移除旧 400L 死红线，保留模块导出口径、双语字典完整性与 `dispose()` 生命周期契约；
   - 退役原 `dsh-client-bridge.d.ts`（登记于 [surface-redirects](../../../docs/reference/surface-redirects.md)，由真 `packages/bizsim-pack/tsconfig.client.json` 直接对 `node_modules/@deepseek-ai/*` 真实 `.d.ts` 做编译验证），同步更新 `tests/contracts/dsh-client-contracts.spec.mjs`。
5. **拆分原 `dsh-whole-client.vitest.ts`（`4,491L`）并迁移 `10` Client 变异体**：
   - 抽出共享 `TestClient`/`RemoteMock`/内存 `registerCockpitRoutes` 装配深模块至 `tests/helpers/whole-client-harness.ts`（登记进 `tests/helpers/README.md`），将原巨石按正交 UI 契约域拆分为多份 `tests/contracts/dsh-whole-client-*.vitest.ts`；
   - 更新根 `vitest.config.ts`、`tests/contracts/README.md`、`docs/engineering/testing.md`，将 `checks/mutants/run.mjs` 中 `10` 个 Client 变异体切换为执行对应 Vitest 套件（100% 击杀，零逃逸），通过 `@vitest/coverage-v8` 确认 `checks/quality/coverage-baseline.json` 中 39 个 Client 模块随改名追踪全部守住且 `clientBranchFloor` 只升不降。
6. **五重 UI/UX 真实接缝验证与干净两步结算**：
   - 跑通全链：`pnpm build:client && pnpm typecheck && pnpm lint && pnpm dup && pnpm verify --strict-warnings && pnpm test:coverage && pnpm test:client:whole && pnpm test:bilingual && pnpm test:page && pnpm test:mutants`；
   - 按 `docs/engineering/dev-loop.md` 两步干净结算：先提交代码 + `pnpm test:census`（样式批量变更建议单独落 `style:` commit 并记入 `.git-blame-ignore-revs`），再跑 `pnpm export-dist && pnpm test:mutants --record-baseline` 提交刷新后的产物与变异基线。

## 方案与取舍

已核查 `pnpm openspec:rejected` 与 `openspec/triggers.md`：
- **遵守 [`R-001`](../../../openspec/rejected/platform.md#r-001) / [`R-003`](../../../openspec/rejected/platform.md#r-003)**：零改动 `vendor/dsh/`，不向 `packages/bizsim-pack` 增加任何运行时依赖（`lightningcss`/`tsdown`/`react/jsx-runtime` 全由构建期或 `PLATFORM_MODULES` 解决）。
- **遵守 [`R-037`](../../../openspec/rejected/cockpit.md#r-037) / [`R-038`](../../../openspec/rejected/cockpit.md#r-038) / [`R-040`](../../../openspec/rejected/cockpit.md#r-040) / [`R-041`](../../../openspec/rejected/cockpit.md#r-041) / [`R-042`](../../../openspec/rejected/cockpit.md#r-042)**：只读投影契约、不接管原生 composer、禁用 `createPortal`/`MutationObserver`、可选服务用 `ctx.get(...)` 不写顶层 `inject`、全部 CSS tokens 用 `--dsw-*` 且零硬编码英文/中文 UI 字面量。
- **遵守 [`R-043`](../../../openspec/rejected/cockpit.md#r-043)**：用 `tsdown`（底层 `rolldown` 作用域提升）产单 bundle，仅导出 `{ apply, inject }` 且确保 `dispose()` + `removeOwnedStyles` 完整回收。
- **遵守 [`R-046`](../../../openspec/rejected/cockpit.md#r-046) / [`R-049`](../../../openspec/rejected/repo.md#r-049) / [`R-053`](../../../openspec/rejected/repo.md#r-053)**：浏览器全量测试仍留 `probes/e2e/`（`pnpm test:page`）；剥离 `probes/e2e/dom-replay.mjs`（`1,947L`）守住变更信封；严守覆盖率与变异基线只严不松。
- **取舍**：为何把 Client 迁 TSX 与模块化调研 Client P0 合并，却把 `client.js` 撤出 Git 推迟到 Issue 3？因为 Client 39 个文件正卡在 400L 悬崖与 16 条跨域引用上，合在一起一次迁清可避免 39 个文件切两遍；而 `client.js → lib/client.js` 撤出 Git 牵涉 `behaviorDigest` 与 `class: protected` 发布契约，留在 Issue 3 与 `lib/index.js` 一起切只需调整一次发布基线。
- **`openspec/triggers.md` 核查**：`T-029` / `T-031` 均等待上游 `vendor/dsh` 后续发布特性，本卡不触发，无冲突。

## 验收标准

- [x] **AC1（Client 39 文件全迁严格 TSX/TS 与去胶水）**：`packages/bizsim-pack/src/client/` 全部模块迁为 `.tsx`/`.ts` 并在 `packages/bizsim-pack/tsconfig.client.json` 下 0 错通过编译；删除原 `react.mjs`、清除全部 `var` 与手写 `createElement` 胶水；退役原 `dsh-client-bridge.d.ts`（见 `docs/reference/surface-redirects.md`）。
- [x] **AC2（CSS-in-JS 物理分离与 HMR 样式回收）**：`shell.mjs` 与 `studio-styles.mjs` 内 `45.2 KiB` CSS 字符串全部抽入多行格式化 `*.module.css`，经 `tools/build/client.mjs`（`tsdown` + `lightningcss`）编译并带 `<style data-plugin="...">` 注入，在真实 DSH lifecycle `dispose()` 下验证样式自动回收无泄漏。
- [x] **AC3（域分层清零与结构反膨胀替代 400L 红线）**：`verify-client-domain-graph` 清零全部 `16` 条跨 `surfaces` 引用、`brief <-> decision-studio` 环与 `4` 条顶层反向引用，实现 0 债务通行；Client 全量通过 `oxlint`（`typeAware: true` + `react-hooks` + `sonarjs` + `@stylistic/max-len: 140`）与 `.jscpd.json` 0 克隆；在此前提下移除 `tests/contracts/client-modules.spec.mjs` 的 400L 死红线。
- [x] **AC4（零 Node 依赖共享纯核）**：`<pack>/src/shared/` 承载前后端共享 DTO 与状态枚举，无任何 `node:*` 导入，同时通过 `tsconfig.client.json` 与 `tsconfig.host.json` 校验。
- [x] **AC5（原 `dsh-whole-client.vitest.ts` 巨石拆解）**：抽出共享 `TestClient`/`RemoteMock` 深模块到 `tests/helpers/whole-client-harness.ts`，按正交 UI 契约域拆为多份 `tests/contracts/dsh-whole-client-*.vitest.ts` 并同步更新 `vitest.config.ts`、`tests/contracts/README.md` 与 `docs/engineering/testing.md`，全部等价测试在 `pnpm test:client:whole` 全绿。
- [x] **AC6（10 Client 变异体与 `@vitest/coverage-v8` 基线延续）**：`checks/mutants/run.mjs` 中 `10` 个 Client 变异体迁至 Vitest 100% 击杀；`checks/quality/coverage-baseline.json` 39 个 Client 模块通过改名等价追踪且 `clientBranchFloor`（>= 66）与总未覆盖预算只减不增。
- [x] **AC7（全链 UI/UX 五重验证与两步干净结算）**：`pnpm verify --strict-warnings && pnpm test:coverage && pnpm test:client:whole && pnpm test:bilingual && pnpm test:page && pnpm test:mutants` 全绿，完成 `pnpm export-dist && pnpm test:mutants --record-baseline` 干净结算，`vendor/dsh/` 零改动。

## Change map

- change_count: 1
- changes: `ts-02-client-tsx-and-domain-graph`
- carried_by: none
- why_this_many: All Client TSX conversion, CSS Modules extraction, domain-layer cycle removal, `<pack>/src/shared/` introduction, 400L-rule replacement, `dsh-whole-client.vitest.ts` decomposition, and 10 Client mutant re-wiring share one cohesive UI/tooling slice (`x-conforms-to: cockpit/ui` + `cockpit/projection`) without modifying the external tarball distribution surface.
- not_split_because: Removing the 400L cliff requires `verify-client-domain-graph` debt clearance and CSS Modules extraction to land together ("build the new guard before retiring the old cliff"), and splitting TSX migration from whole-client suite decomposition would force reviewing and settling coverage/mutant baselines twice on the same 39 files.
- landing_order: `ts-02-client-tsx-and-domain-graph` (1/1)

## 落地关联

- change: `ts-02-client-tsx-and-domain-graph` (archived 2026-12-08)
- AC1: `packages/bizsim-pack/src/client/` + `packages/bizsim-pack/tsconfig.client.json` + `pnpm typecheck`
- AC2: `tools/build/client.mjs` + `packages/bizsim-pack/src/client/decision/decision-studio.module.css` + `tests/contracts/dsh-plugin-lifecycle.spec.mjs`
- AC3: `checks/quality/client-domain-graph.baseline.json` + `tests/contracts/client-modules.spec.mjs` + `pnpm lint && pnpm dup`
- AC4: `packages/bizsim-pack/src/shared/contracts.ts` + `packages/bizsim-pack/src/shared/what-if.ts` + `pnpm typecheck`
- AC5: `tests/helpers/whole-client-harness.ts` + `tests/contracts/dsh-whole-client-*.vitest.ts` + `pnpm test:client:whole`
- AC6: `checks/mutants/run.mjs` + `checks/quality/coverage-baseline.json` + `pnpm test:coverage:client && pnpm test:mutants`
- AC7: `pnpm verify --strict-warnings && pnpm test:coverage && pnpm test:bilingual && pnpm test:page && pnpm export-dist`
