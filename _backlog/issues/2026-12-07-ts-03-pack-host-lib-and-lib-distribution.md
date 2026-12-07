---
status: 待落地
opened: 2026-12-07
type: Task
---

# Issue: [3/4 · Phase 2+3] 产品包 Host/Lib/CLI 全迁 TS、入口与克隆清零及 lib 产物撤出 Git 发布切点收口

## 问题与期望结果

### 总图定位与前置依赖（4 卡序列化推进 · 第 3/4 张）

本卡源自已定性调研 [2026-12-07-typescript-alignment-with-vendor-dsh](../research/2026-12-07-typescript-alignment-with-vendor-dsh/README.md)（[通用语言宪法](../research/2026-12-07-typescript-alignment-with-vendor-dsh/dsh-plugin-language-and-ts-architecture.md)、[BizSim 现状审计](../research/2026-12-07-typescript-alignment-with-vendor-dsh/2026-12-07-bizsim-language-audit.md)、[BizSim 迁移方案](../research/2026-12-07-typescript-alignment-with-vendor-dsh/bizsim-typescript-migration-plan.md)），负责打穿整个产品包 `packages/bizsim-pack/` 并一次性完成发布面与 `lib/` 产物切点：

- **硬前置依赖**：必须等待 **Issue 1（1/4）** [2026-12-07-ts-01-foundation-and-gates](../_archive/issues/2026-12-07-ts-01-foundation-and-gates.md) 与 **Issue 2（2/4）** [2026-12-07-ts-02-client-tsx-and-domain-graph](../_archive/issues/2026-12-07-ts-02-client-tsx-and-domain-graph.md)（`<pack>/src/shared/` 与 Client TSX 均已归档）之后启动。
- **下游解锁**：本卡收口后，产品包 100% 完成对齐 `vendor/dsh`；仅剩仓内脚本与旧测试在 **Issue 4（4/4）** [2026-12-07-ts-04-scripts-and-vitest-convergence](2026-12-07-ts-04-scripts-and-vitest-convergence.md) 收尾。

### 核心问题（Host/Lib/CLI 语言与发布切点四大缺口）

1. **Host/Lib/CLI 仍停留在宽松 `.mjs`/`.js` 与类型漂移风险中**：产品包剩余 `100` 个核心文件（Host 入口 + `src/host/` + `src/hitl/` + `src/cockpit/` 共 `16` 文件 `4,869L`；领域纯核 `src/lib/` `60` 文件；CLI `scripts/bsim/` `24` 模块，合计 `23,592L`）仍跑在 `checkJs --noImplicitAny false` 下；`BUG-503`、`BUG-575`、`BUG-631` 均暴露出真实宿主 `.d.ts` 与跨端 DTO 漂移盲区。
2. **入口导出膨胀与产品包代码克隆未清零**：
   - `packages/bizsim-pack/src/index.js` 除 `{ name, Config, apply }` 外额外导出了 `sessionDirectoryOf(ctx, agent)`（违反 `vendor/dsh` 入口极简化纪律 `verify-plugin-entry-exports`）；
   - 产品包内仍存 `10` 处 `.jscpd.json` 精确克隆（`118L, 0.64%`），需在迁 `.ts` 时顺手消冗收口，继续遵守 `oxlint`（`typeAware: true` + `sonarjs` + `@stylistic/max-len: 140`）与 `checks/gates/complexity.mjs` 圈复杂度棘轮。
3. **Node 24 运行时硬边界与“打包生成物入库”倒挂**：
   - Node 24 对 `node_modules/**/*.ts` 实行硬件拦截（`ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING`），通过 `dsh plugin add` 装入运行态的插件必须交付编译后的 `<pack>/lib/*.js`；
   - 本仓当前因 `checks/release/artifact.mjs` 写死“非 npm 默认 tarball 文件必须全在 `git ls-files`”，才被迫把 `10,187L` 的 `packages/bizsim-pack/client/client.js` 塞进 Git。一旦 Host/Lib/CLI 编译产出 `<pack>/lib/**`，生成物绝不能入库，必须一次性改造 `checks/release/artifact.mjs`、`checks/gates/pack.mjs`、`packages/bizsim-pack/src/lib/pack-id.mjs`、`packages/bizsim-pack/package.json` 及受控契约 `openspec/specs/platform/distribution/spec.md`、`openspec/specs/platform/host-boundary/spec.md`。
4. **缺消费端声明与公开导出纪律门禁**：尚未对产品包启用 `vendor/dsh` 的 `verify-node-next-types` 与 `verify-export-jsdoc`（严格按上游 `restrictedPackages` 语义：未暴露 `./src/*` 时只验 `manifest.exports` 公开导出并豁免协议槽）。

### 期望结果

分两个边界清晰的 OpenSpec 变更（先源码全量 TS + 内部收口，再一次性切发布面）彻底完结产品包迁移：

1. **Change 1（`ts-03a-pack-host-lib-and-cli-core`）**：Host 16 + Lib 60 + CLI 24 共 `100` 个核心文件全部迁入严格**可擦除（erasable）`.ts`**，退役 `checks/types/dsh-host-bridge.d.ts`；下沉 `sessionDirectoryOf` 让 `verify-plugin-entry-exports` 归零债务；消零产品包全部 `10` 处 `.jscpd.json` 克隆；打通 `<pack>/src/shared/` 前后端同源 DTO；保持 `packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs`（永久例外 #2：案件独立零构建运行器，体量冻结 ~130L）在独立 `node` 下运行，同时守住 `51` 个服务端变异体与 `101` Host 文件覆盖率棘轮。
2. **Change 2（`ts-03b-pack-lib-distribution-cutover`，`class: protected`）**：建成 `<pack>/tsdown.config.ts` 两段式构建（`tsc -b` 产 `<pack>/lib/types/` → `tsdown` 产 `<pack>/lib/index.js`、`lib/client.js`、`lib/bsim-cli.js`）；将 `packages/bizsim-pack/scripts/bsim/cli.mjs` 缩为 2 行薄转发壳（永久例外 #1）；将 `packages/bizsim-pack/client/client.js` 与 `<pack>/lib/**` 彻底撤出 Git，重塑 `artifact.mjs` / `pack.mjs` / `pack-id` / `export-dist` 与受控 Spec；上线 `verify-node-next-types` 与 `verify-export-jsdoc`；以裸 `node`（禁用 `tsx`）通过隔离 `dsh plugin add` 安装烟测与发布验包全绿。

## 当前情况

- Host 与耦合层 `16` 文件（`packages/bizsim-pack/src/index.js`、`src/host/` 6、`src/hitl/` 2、`src/cockpit/` 7，共 `4,869L`）与 `src/lib/` `60` 文件 + `scripts/bsim/` `24` 文件（`18,723L`）仍为 `.mjs`/`.js`；
- `packages/bizsim-pack/src/index.js` 当前导出 `{ sessionDirectoryOf, name, Config, apply }`，其中 `sessionDirectoryOf` 已在 Issue 1 记为 1 条待清入口债务；
- `checks/quality/coverage-baseline.json` 锁死 `hostFiles: 101`、`branchFloor: 85.5`、`hostUncovBudgetSum: 563`；`checks/mutants/run.mjs` 的 `51` 个服务端变异体直接运行在 Node 24 下（要求产品核心 `.ts` 保持可擦除语法以便过渡期 `node:test` 直接导入执行，无需每次变异重编译）；
- `packages/bizsim-pack/client/client.js`（`10,187L`）仍在 Git 跟踪中，`checks/release/artifact.mjs` 仍强校验 tarball ⊆ `git ls-files`，`packages/bizsim-pack/src/lib/pack-id.mjs` 的 `SURFACE` 与 `BEHAVIOR_SURFACE` 仍绑定 `client/client.js` 与源码 `.mjs` 列表；`openspec/specs/platform/distribution/spec.md` 第 50–58 行明确受控为 `class: protected`。

## 未决问题

无；`packages/bizsim-pack/client/client.js` 与 `<pack>/lib/**` 撤出 Git 并一次性升级 `artifact.mjs` / `pack-id` 已由用户拍板，且 Change 2 涉及 `platform/distribution` 与 `platform/host-boundary` 受控契约（`behaviorDigest` 指纹面切换），按 `openspec/AGENTS.md` 必须为 `class: protected` 并走 `review: user` 人工确认。

## 下一步

### 第一阶段 · Change 1：`ts-03a-pack-host-lib-and-cli-core`（源码迁 TS 与结构清债）

1. **迁移 Host 与 DSH 耦合层 `16` 文件至严格可擦除 `.ts`**：
   - 将 `packages/bizsim-pack/src/index.js`、`src/host/`、`src/hitl/`、`src/cockpit/` 全量迁为 `<pack>/src/{index,host,hitl,cockpit}/**/*.ts`（`tsconfig.host.json` 关闭 `allowJs` 或对迁移目录强制严格检查，遵守可擦除语法以便过渡期 `node:test` 直接执行）；
   - 将 `sessionDirectoryOf(ctx, agent)` 下沉至内部 Host 模块，令 `verify-plugin-entry-exports` 在零历史债务下直接通过，并严守 `R-008` 零 `export default`；
   - 直连 `@deepseek-ai/cordis`、`@deepseek-ai/dsh-session-query`、`@deepseek-ai/dsh-host-webserver` 真实 `.d.ts`，让前后端共享 `<pack>/src/shared/` DTO 与错误码，退役 `checks/types/dsh-host-bridge.d.ts`。
2. **自底向上迁移 `src/lib/` `60` 文件与 `scripts/bsim/` `24` 模块至严格可擦除 `.ts`**：
   - 先迁核心 7 模块（`state`、`document`、`paths`、`write`、`pack-id`、`session-log`、`compat`），再逐层向上迁完剩余 `53` 模块与 `scripts/bsim/` `24` 个内部子模块；
   - 严守 `CHARTER.md` §12 `document-only` 单一写入通道与 `R-030`：所有外部输入（CLI 参数、磁盘 JSON/Markdown、HTTP body）必须先接 `unknown` 并过运行时校验器收窄，绝不删除任何运行时校验或路径隔离守卫；
   - 保持 `packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs`（永久例外 #2，~130L）在脱离 `node_modules`/`tsx` 下零依赖运行且配独立双跑窄测试。
3. **清零产品包代码膨胀与克隆债务 + 守住覆盖率与变异基线**：
   - 消除产品包内全部 `10` 处 `.jscpd.json` 精确克隆，确保整个 `packages/bizsim-pack/src/` 与 `scripts/bsim/` 在 `oxlint`（`typeAware: true` + `sonarjs` + `@stylistic/max-len: 140`）与 `checks/gates/complexity.mjs`（单函数圈复杂度 `<= 40`）下零报错（大范围去分号/格式化单独落 `style:` 提交记入 `.git-blame-ignore-revs`）；
   - 通过 Issue 1 建好的 `baseline-guard.mjs` 后缀改名追踪核验全部 `101` Host 文件与 `51` 服务端变异体 100% 击杀不退化（Change 1 期间 `packages/bizsim-pack/scripts/bsim/cli.mjs` 可暂直接转发至源码态/或保持兼容入口，待 Change 2 统一切换产物面）。

### 第二阶段 · Change 2：`ts-03b-pack-lib-distribution-cutover`（`class: protected`，发布切点一次性收口）

4. **建成完整 `<pack>/tsdown.config.ts` 两段式构建与 CLI 薄壳收口**：
   - 执行 `tsc -b packages/bizsim-pack` 发射 `.d.ts` 至 `<pack>/lib/types/`，再由 `tsdown` 打包出 `<pack>/lib/index.js`（ESM，`platform: 'node'`，`external: [/^@deepseek-ai\//]`，无 `export default`）、`<pack>/lib/client.js`（CJS，`window.__ModuleLoader__.load` + `lightningcss` CSS Modules 注入）、`<pack>/lib/bsim-cli.js`（ESM）；
   - 将 `packages/bizsim-pack/scripts/bsim/cli.mjs` 收敛为 2 行转发薄壳（永久例外 #1），转发至编译后 `<pack>/lib/bsim-cli.js`。
5. **生成物撤出 Git + 重塑发包、验包与 Spec 契约**：
   - 从 Git 移除 `packages/bizsim-pack/client/client.js`，确保 `packages/bizsim-pack/lib/` 在 `.gitignore` 与 `checks/gates/hygiene.mjs` 禁入库；
   - 同步更新 `packages/bizsim-pack/package.json`（`main`/`exports`/`types`/`files`、`R-003` 零三方 runtime 依赖不变）、`checks/gates/pack.mjs`、`checks/release/artifact.mjs`（改为“静态源文件/资产 ⊆ `git ls-files` + `<pack>/lib/**` 严格匹配构建清单 + 打包前干净构建”）、`<pack>/src/lib/pack-id.ts`（`SURFACE` / `BEHAVIOR_SURFACE` 切到 `<pack>/lib/`，统一更新 `behaviorDigest` 与 `checks/release/artifact-manifest.json` 预期）、`tools/release/export-dist.mjs`，以及 `openspec/specs/platform/distribution/spec.md` 与 `openspec/specs/platform/host-boundary/spec.md` 增量。
6. **上线 `verify-node-next-types` 与 `verify-export-jsdoc` + 隔离安装真入口验包**：
   - 在 `checks/gates/` 注册 `verify-node-next-types`（外部 `NodeNext` 项目消费 `<pack>/lib/types/` `.d.ts`）与 `verify-export-jsdoc`（**严格按 `vendor/dsh` `restrictedPackages` 语义：未暴露 `./src/*` 时只验 `manifest.exports` 公开导出并豁免 `name`/`inject`/`Config`/`apply`/`reusable`**），各自配先红后绿负例单测；
   - 用**纯裸 `node`（禁用 `tsx`）**跑通隔离 `dsh plugin add` 烟测（`pack-install` 门禁 + `tests/entry/pack-install.entry.mjs`）、`pnpm verify --strict-warnings`、`pnpm test:coverage`、`pnpm test:mutants`、`pnpm test:client:whole`、`pnpm test:page` 与 `pnpm export-dist`（两步干净结算，`vendor/dsh/` 零改动）。

## 方案与取舍

已核查 `pnpm openspec:rejected` 与 `openspec/triggers.md`：
- **遵守 [`R-001`](../../openspec/rejected/platform.md#r-001) / [`R-002`](../../openspec/rejected/platform.md#r-002) / [`R-003`](../../openspec/rejected/platform.md#r-003)**：零改动 `vendor/dsh/`、保持单一发布包 `packages/bizsim-pack` 且零第三方运行时 `dependencies`。
- **遵守 [`R-006`](../../openspec/rejected/platform.md#r-006) / [`R-007`](../../openspec/rejected/platform.md#r-007) / [`R-008`](../../openspec/rejected/platform.md#r-008) / [`R-059`](../../openspec/rejected/platform.md#r-059)**：日志与 trace 契约不变、禁用 `process.cwd()`、Host 入口零 `export default`、保持隔离 dev home 与 polite-guest 默认配置边界。
- **遵守 [`R-011`](../../openspec/rejected/platform.md#r-011) / [`R-012`](../../openspec/rejected/platform.md#r-012)**：`behaviorDigest` 仍仅覆盖包交付物（`lib/` + `presets/` + `scaffold/`），绝不混入用户 profile；同 tag 不覆写已发布版本产物（按需按流程升级校验）。
- **遵守 [`R-030`](../../openspec/rejected/repo.md#r-030) / [`R-043`](../../openspec/rejected/cockpit.md#r-043) / [`R-049`](../../openspec/rejected/repo.md#r-049) / [`R-053`](../../openspec/rejected/repo.md#r-053)**：静态 TS 不取代磁盘/CLI 运行时校验器；`tsdown`（`rolldown`）单 bundle 输出；2 个独立审批级别变更清晰分工（先源码 TS 再受控发布切点）；所有覆盖率、复杂度与 `61/61` 变异基线只严不松。
- **`openspec/triggers.md` 核查**：`T-020`、`T-030`、`T-032` 分别依赖外部需求或上游宿主升级特性，本卡不扩张范围，保持 `active`。

## 验收标准

- [ ] **AC1（产品包剩余 100 文件全迁严格可擦除 `.ts`）**：Host `16` + `src/lib/` `60` + `scripts/bsim/` `24` 全部迁为严格可擦除 `.ts`，通过 `tsconfig.host.json`（含零隐式 `any`）校验；退役 `checks/types/dsh-host-bridge.d.ts`；产品包除 2 项永久例外外零残留 `.mjs`。
- [ ] **AC2（入口导出清零债务）**：`sessionDirectoryOf` 从包入口下沉，`verify-plugin-entry-exports` 在零历史债务白名单下直接全绿，严格符合 `R-008` 零 `export default`。
- [ ] **AC3（产品包克隆清零与风格/复杂度合标）**：产品包全部 `10` 处 `.jscpd.json` 克隆清零；全包源码 100% 通过 `oxlint`（`typeAware: true` + `sonarjs` + `@stylistic/max-len: 140`）与 `checks/gates/complexity.mjs` 棘轮。
- [ ] **AC4（两项永久例外严格边界化）**：`packages/bizsim-pack/scripts/bsim/cli.mjs` 收敛为 2 行转发壳指向 `<pack>/lib/bsim-cli.js`；`packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs` 在零包内依赖下通过独立 `node` 运行测试，体量冻结不膨胀。
- [ ] **AC5（生成物撤出 Git 与发布切点一次性通过）**：`packages/bizsim-pack/client/client.js` 与 `<pack>/lib/**` 不在 Git 跟踪内且 `hygiene` 禁止入库；`package.json`、`checks/gates/pack.mjs`、`checks/release/artifact.mjs`、`pack-id`、`tools/release/export-dist.mjs` 与 `openspec/specs/platform/distribution/spec.md` / `host-boundary/spec.md` 同步更新并通过隔离 `dsh plugin add` 裸 `node` 烟测（禁用 `tsx`）。
- [ ] **AC6（消费端 `.d.ts` 与公开导出校验上线）**：`verify-node-next-types` 与 `verify-export-jsdoc`（遵循 `vendor/dsh` `restrictedPackages` 语义）注册进 `pnpm verify` 并各自通过先红后绿负例单测。
- [ ] **AC7（全链覆盖率、变异体与两步干净结算）**：`coverage-baseline.json`（`101` Host + `39` Client，`branchFloor >= 85.5`）与 `checks/mutants/run.mjs`（`61/61` 变异击杀）全绿，`pnpm verify --strict-warnings && pnpm test:coverage && pnpm test:mutants && pnpm test:client:whole && pnpm test:page && pnpm export-dist` 全部通过，`vendor/dsh/` 零改动。

## Change map

- change_count: 2
- changes: `ts-03a-pack-host-lib-and-cli-core`, `ts-03b-pack-lib-distribution-cutover`
- carried_by: none
- why_this_many: Change 1 migrates all 100 remaining product modules (`src/index`, `src/host/`, `src/hitl/`, `src/cockpit/`, `src/lib/`, `scripts/bsim/` internal modules) to strict erasable `.ts`, clears entry export and clone debt, and verifies tests/mutants at the source seam; Change 2 executes the `class: protected` distribution cutover (`client/client.js` and `<pack>/lib/**` out of Git, `tsdown` outputs, `artifact.mjs`/`pack.mjs`/`pack-id`/`behaviorDigest`, `platform/distribution` & `platform/host-boundary` specs, `verify-node-next-types`/`verify-export-jsdoc`, and isolated bare-`node` tarball install proof).
- not_split_because: Grouping Change 1 avoids splitting interdependent Host (`index`/`host`/`cockpit`/`hitl`), shared-kernel (`lib/`), and CLI internals across tiny review boundaries; isolating Change 2 keeps the `class: protected` `behaviorDigest` and tarball-surface cutover (`review: user`) single-shot instead of breaking/re-baselining distribution contracts repeatedly.
- landing_order: `ts-03a-pack-host-lib-and-cli-core` (1/2) -> `ts-03b-pack-lib-distribution-cutover` (2/2, `class: protected`, requires `review: user`)
