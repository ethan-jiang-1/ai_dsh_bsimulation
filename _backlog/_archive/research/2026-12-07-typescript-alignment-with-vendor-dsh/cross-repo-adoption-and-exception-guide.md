---
topic: 2026-12-07-typescript-alignment-with-vendor-dsh
intent: 横向对照 vendor/dsh 与四个兄弟 DSH 插件仓的语言工程成熟度与实测对齐成本，提供各仓通用的 5 步只读自查审计法、按三类仓库起点给出可直接拿走的对齐清单，以及「非常特别的原因」偏离审查模板与反面否决判例
---

# 跨仓落地对照与「非常特别的原因」例外审查指南

> 适用范围：**跨仓泛化（Portable）**——面向 DSH 多插件仓生态对齐统一规范的实施对照册。
> 通用语言宪法与技术机制契约见 [dsh-plugin-language-and-ts-architecture.md](dsh-plugin-language-and-ts-architecture.md)。

---

## 1. 五仓语言工程横向实证与实测对齐成本（统一以 `vendor/dsh` `dsh-v0.2.2-rc.5` 为基准）

扫描上游 `vendor/dsh` 与工作区全部 4 个实战 DSH 插件仓（排除 `node_modules/`、`runtime/`、`<pack>/lib/`、`_dist/`），并使用 `vendor/dsh` 内真实安装的 `oxlint`（含 `oxlint-tsgolint` `typeAware: true` + `eslint-plugin-sonarjs` + `@stylistic/eslint-plugin`）与 `jscpd`（`60 tokens / 6 lines / mild`）做全量只读干跑，得到下表实测账单：

| 仓库 | 产品包源码分布（含 `src/`·包内脚本/模板） | `tests/` 测试分布 | 仓内脚本（`checks/`·`tools/`·`probes/`） | 根 `devDeps` 缺口 & `oxlint` 完整版实测干跑（产品包） | 程序/结构门禁实测存量（`as unknown` / `jscpd` / 覆盖率口径） |
|---|---|---|---|---|---|
| **`vendor/dsh`**（**基准真源**） | `packages/`：`5,060 .ts` + `868 .tsx` + `6 .mts`（仅 `29 .mjs` + `11 .js`）<br>`apps/`：`758 .ts` + `40 .mts` + `3 .tsx` | **100% Vitest 4**（`.ts`/`.tsx`，含 `vendor/dsh/scripts/*.spec.ts`）<br>仅 `.github/` 无依赖策略用 `node:test` | `scripts/`：**`385 .ts` + `2 .mts`**（vs `13 .mjs` + `6 .sh` + `2 .cjs`） | `oxlint 1.81.0` + `oxlint-tsgolint`（~8s 全量）+ `sonarjs` + `@stylistic` + `.oxlintrc.staged.json` | 棘轮冻结 `495` 文件 / `1,261` 处 `as unknown`；六项程序/结构门禁全齐；Tier B 逐文件 100% 覆盖 |
| **`ai_dsh_company`** | `157 .ts + 42 .tsx + 1 .js + 1 .mjs`（`52,722L`）；`tsc -b` + `tsdown` | `347 .ts`（Vitest，含单 React alias）+ `22 .mjs`（`86,100L`） | `249 .mjs + 2 .js`（`46,303L`） | 缺 4 项（`tsgolint`/`sonarjs`/`@stylistic`/`lefthook`）；实测 **`4.51s`** / `200` 文件 / `2,730` 条（`1,925` 自动 `--fix`、`89` `max-len`、`3` `sonarjs`、`706` 类型感知，含 **`9` 处真 `no-floating-promises`** + `148` `no-unsafe-*` 等 `182` 高危） | `as unknown` `325` 处（棘轮冻结）；`jscpd` 产品包 `11` 克隆（`108L, 0.37%`, `47ms`）、脚本 `30` 克隆（`296L, 0.65%`）；已接 Vitest 覆盖率门槛 |
| **`ai_dsh_deep_research`** | `138 .ts + 50 .tsx + 8 .mjs`（`38,796L` + `21 .css` `lightningcss`） | **`354 .mjs` + `6 .ts`**（`70,261L`，`node --import tsx/esm --test` + CSS hook） | `245 .mjs + 4 .cjs + 1 .ts + 1 .js`（`46,586L`） | 缺 8 项（`vitest`/`coverage-v8`/`lightningcss`/`tsgolint`/`sonarjs`/`@stylistic`/`jscpd`/`lefthook`）；实测 **`1.88s`** / `188` 文件 / `1,235` 条（`748` 自动 `--fix`、`103` `max-len`、`2` `sonarjs`、`379` 类型感知，含 `74` `no-unsafe-*` + `15` `unbound-method` 等 `112` 高危） | `as unknown` `77` 处；`jscpd` 产品包 `12` 克隆（`94L, 0.29%`, `55ms`）、脚本 `50` 克隆（`566L, 1.04%`）；大头是 354 份旧测试迁 Vitest |
| **`ai_dsh_assitant`** | `103 .ts`（`33,312L`，双包 `cabinet-core` + 适配包） | `57 .ts`（Vitest）+ `17 .mjs`（`34,289L`） | `80 .mjs + 2 .js + 2 .mts`（`24,724L`，含 `tsconfig.scripts.strict.json`） | 缺 9 项（根缺 `tsdown`、`coverage-v8`/`lightningcss`/`oxlint` 全家桶/`jscpd`/`lefthook`）；实测 **`1.29s`** / `103` 文件 / `1,749` 条（`789` 自动 `--fix`、`253` `max-len`、`7` `sonarjs`、`700` 类型感知，含 **`31` `no-deprecated`** + `30` `no-unsafe-*` 等 `76` 高危） | `as unknown` `114` 处；`jscpd` 产品包 `25` 克隆（`254L, 0.77%`, `55ms`）、脚本 `18` 克隆（`199L, 0.74%`）；双包已有较好 Vitest 与严格脚本子集 |
| **`ai_dsh_bsimulation`**（本仓整改前基线） | **`140 .mjs + 1 .js`**（`34,040L` + `45.2 KiB` CSS-in-JS） | **`279 .mjs` + `2 .ts`**（`79,142L + 4,804L`） | `109 .mjs + 3 .ts + 5 .sh`（`27,818L`） | 缺 9 项；`static-shapes.mjs` 绕开 `tsconfig` 跑假严格 `--noImplicitAny false`（待产品包分 Phase 迁 TS 后逐批激活 `oxlint`） | `as unknown` `25` 处（全在测试）；`jscpd` 产品包 `10` 克隆（`118L, 0.64%`, `63ms`）、脚本 `43` 克隆（`379L, 1.16%`）；137 文件含 `933` 行未覆盖预算 |

### 实测成本规律与兄弟仓可直接拿走的增量清单

从四仓真实干跑得出一条非常反直觉但决定工程节奏的事实：**跑工具链和给已 TS 化的产品包补齐 `oxlint` 全家桶一点都不贵，真正昂贵且必须靠“停血线 + 分批收口”控住的，只有存量 `node:test` 测试树与 683 份存量 `.mjs` 脚本**：

- **运行耗时几乎为零成本**：完整版 `oxlint`（Go 类型感知 + `sonarjs` + `@stylistic`）在三仓产品包全量耗时仅 **`1.29–4.51` 秒**，`jscpd` 仅 **`47–63` 毫秒**。
- **已 TS 仓补齐 Tier A 产品面（~1.5–2 人日/仓）**：大约 70% 的 `@stylistic` 告警可一条 `oxlint --fix` 自动修复（建议单落一条 `style:` 提交并加入 `.git-blame-ignore-revs` 保护 git blame）；人工真正需要逐条拆雷的只是 `100–200` 条高危类型感知告警（如 `company` 抓出的 **9 处真 `no-floating-promises`**、`deep_research` 的 **`15` 处 `unbound-method`**、`assitant` 的 **`31` 处 `no-deprecated`**）和 11–25 处克隆，以及补齐 `verify-client-domain-graph` 与 `verify-no-unknown-casts` 棘轮（冻结既有 `as unknown`，零一次性改写税）。
- **真正的大头成本（需立停血线，切忌全员停产硬翻）**：跨四仓共有 `672` 份 `node:test` `.mjs` 测试与 `683` 份 `.mjs` 维护脚本；应立即锁定「**新文件 0 `.mjs`**」，再按“核心门禁/高频热点先行、稳态旧脚本/旧测试触达即迁”的节奏在 Phase 4 清零。

按仓别可直接拿走的清单：
1. **`ai_dsh_company`（约 1.5–2 人日补齐产品/测试面）**：接入 `oxlint-tsgolint`（`typeAware: true`）+ `@stylistic` + `sonarjs` + `.oxlintrc.staged.json`；清理 9 处 `no-floating-promises` 与 11 处克隆；落地 `verify-no-unknown-casts`（冻结 325 处存量）、`verify-node-next-types`、`verify-client-domain-graph`；将剩余 `22` 份 `.mjs` 测试迁回 Vitest 并对 `249` 份脚本立「零新增 `.mjs`」。
2. **`ai_dsh_deep_research`（产品面 ~1.5 人日 + 测试迁 Vitest 单列专项）**：已在 `tsdown` + `lightningcss` CSS Modules 走在前面，可立即补齐 `oxlint` 全家桶（清 112 高危 + 12 克隆）与 `verify-no-unknown-casts`（冻结 77 处）；再用 `vitest` 接管 `354` 份 `.mjs` 测试以彻底消除 `tsx` 跑 `.tsx` 的人工 CSS hook 与 LCOV 合成函数污染，同时将自研 `client-file-size` / `script-file-size` 演进向 `verify-client-domain-graph`。
3. **`ai_dsh_assitant`（约 1.5–2 人日补齐产品/脚本收口）**：纯核与双包架构已对齐，`tsconfig.scripts.strict.json` 可直接向全仓传播；下一步补齐 `oxlint` 全家桶（清 31 处 `no-deprecated` 与 25 克隆）、接入 `tsc -b` 发射 `lib/types/` 与 `verify-node-next-types`/`verify-plugin-entry-exports`、将 Client 迁入 `lightningcss` 并收尾最后 `17` 份 `.mjs` 测试与 `80` 份脚本。

---

## 2. 按目标仓起点分流：三类 DSH 仓的直接拿走清单

### 起点 A — 新建绿地 DSH 插件仓（Day 0 一步到位对齐 `vendor/dsh`）

新建仓库**严禁先写几份 `.mjs` 凑合**，第一天直接落齐以下 8 件套（对照宪法 R1–R8）：

1. 根 `package.json` 设 `"type": "module"`、`engines.node >= 24.9.0`；`typescript ^6.0.3`、`tsdown ^0.22.2`、`tsx ^4`、`vitest ^4.1.11`、`@vitest/coverage-v8`、`lightningcss`、`oxlint`、`oxlint-tsgolint`、`eslint-plugin-sonarjs`、`@stylistic/eslint-plugin`、`jscpd` 全部进根 `devDependencies`（包体保持零三方 runtime `dependencies` 负担）。
2. `<pack>/` 建齐 `tsconfig.json`（Solution Root）+ `tsconfig.host.json`（`paths: {}`）+ `tsconfig.client.json`（`paths: {}` + `jsx: "react-jsx"` + `css-modules.d.ts`），`<repo>/` 配齐 `tsconfig.scripts.json`（同等 `strict`）。
3. `<pack>/tsdown.config.ts` 按先 `tsc -b` 再 `tsdown` 落两段构建，产 `<pack>/lib/{index,client}.js` 与 `lib/types/`，整棵 `packages/*/lib/` 进 `.gitignore` 并用 isolates 烟测验构建产物安装。
4. Host 入口只导出命名 `{ name, inject?, Config, apply }`，Client 用 TSX + `*.module.css` + `data-plugin` HMR 自动回收。
5. `<repo>/vitest.config.ts` 锁定 `pool: 'forks'`、`--no-webstorage`、`standardDecoratorPlugin()`、`vite-tsconfig-paths`、以及单实例 React `resolve.alias`。
6. `<repo>/.oxlintrc.json`（`typeAware: true` + `sonarjs` + `@stylistic`，精确排除 `<pack>/lib/**`）与 `.oxlintrc.staged.json`（`typeAware: false`），通过 `tsx` 包装接入 `pre-commit`；`pre-push` 接 `typecheck`。
7. 仓内 `checks/`、`tools/`、`probes/` 全部以 `.ts` 起步，经 `tsx` 运行，对齐 [`vendor/dsh/scripts/run-gates.ts`](../../../../vendor/dsh/scripts/run-gates.ts)。
8. 直接挂入六项 TS 程序/结构门禁（`verify-plugin-entry-exports`、`verify-no-unknown-casts`、`verify-node-next-types`、`verify-export-jsdoc`、`jscpd`、`verify-client-domain-graph`）。

### 起点 B — 产品包已 TS，但门禁/测试/脚本还停在“半对齐”的仓（如当前 `company` / `deep_research` / `assistant`）

按 4 步补齐后半段，**无需推翻现有 `packages/*` 代码**：

1. **先补 `oxlint` 全家桶与 `pre-commit` 分级**：用 [`vendor/dsh/.oxlintrc.json`](../../../../vendor/dsh/.oxlintrc.json) + [`.oxlintrc.staged.json`](../../../../vendor/dsh/.oxlintrc.staged.json) 替换仅开 correctness 的配置；对旧夹具先按精确路径排除并在新代码强制零 `any`、零 floating-promise、完整 `@stylistic`/`sonarjs`。
2. **补上 AST 级语义棘轮**：落地 [`verify-no-unknown-casts.ts`](../../../../vendor/dsh/scripts/verify-no-unknown-casts.ts) 冻结现有 `as unknown` 基线（只删不加），同步加上 `verify-plugin-entry-exports` 与 `verify-node-next-types`。
3. **测试与脚本立「停血线 + 逐步迁移」**：任何新增测试一律 Vitest `.ts`/`.tsx`、新增脚本一律 `.ts` 走 `tsx`；存量 `.mjs` 测试与脚本按高频改动区分批改写为 `.ts` 纳入 `tsconfig` 与 `oxlint` 射程。
4. **收口 Client UI 遗产**：仍有手写 `createElement` 或字符串 CSS 的文件拆成 `.tsx` + `.module.css`，连入 `lightningcss` 的 `data-plugin` 卸载机制。

### 起点 C — 存量纯 `.mjs` 插件仓（零回退垂直切片五期路线）

面对全仓数十上百个 `.mjs`、且已有覆盖率/变异/复杂度基线门禁的仓库（如 BizSim 现态），**禁止全局一次性改后缀**（违反增量审查边界且极易引爆假阳性），固定走通用 **5 阶段模板**：

- **Phase 0（底座 + 门禁解耦 + 停血线）**：搭齐双面 `tsconfig`（兼容存量 `allowJs: true` 与新文件严控）、`tsdown`、`vitest`、`oxlint` 全家桶、后缀改名基线映射，以及「新开 `.mjs`/`.js` 阻断门禁」。
- **Phase 1（Client UI 最重灾区首发）**：迁移 `src/client/` 为 `.tsx` + `*.module.css`，切入 `PLATFORM_MODULES` 原生 `react/jsx-runtime`，Client 测试与变异全部收归 Vitest。
- **Phase 2（Host 入口 + DSH 耦合面 + 共享 DTO）**：建立零 `node:*` 共享纯核 `<pack>/src/shared/`，Host 入口/Adapter/Route 全迁 `.ts` 并直连 `@deepseek-ai/*` 真类型。
- **Phase 3（领域纯核 + 包内 CLI）**：按依赖底层→上层或“改到即迁”逐步将核心逻辑与 CLI 内部迁至 `.ts`，并开 `verify-node-next-types`。
- **Phase 4（测试与仓内脚本全面对齐 `vendor/dsh`）**：分域将存量 `.mjs` 测试迁回 Vitest `.ts`，将 `checks/`/`tools/`/`probes/` 分批迁为 `.ts`（`tsx` 运行），清理全部临时过渡例外。

### 2.5 各兄弟仓自查对齐成本的 5 步标准只读审计法（Self-Audit Recipe）

每个兄弟仓在动手立项前，都可零修改、5 分钟内按以下 5 步算出本仓真实的 Tier A 与 Tier B 成本账单：

1. **三层体量盘点**：分别统计 `<pack>/src/` + `<pack>/scripts/`、`<repo>/tests/`、以及维护脚本目录（`checks/`/`tools/`/`probes/`）的文件数、行数与扩展名分布——注意**只排除 `<pack>/lib/**`、`node_modules/`、`vendor/`、`runtime/`，严禁写 `**/lib/**`**（避免误删 `<pack>/src/lib/` 与 `<repo>/tools/lib/`）。
2. **只读干跑 `vendor/dsh` 完整版 `oxlint`**：临时拼一份指向 `vendor/dsh/node_modules/{eslint-plugin-sonarjs,@stylistic/eslint-plugin}` 与 [`vendor/dsh/.oxlintrc.json`](../../../../vendor/dsh/.oxlintrc.json) 相同规则集合的配置，在只读模式（`--format json`）跑完产品包与测试，把诊断拆成 4 个桶：可 `--fix` 自动修的 `@stylistic`、需人工折行的 `@stylistic/max-len`、`sonarjs` 重复/死分支、以及高危类型感知缺陷（`no-floating-promises`、`no-unsafe-*`、`unbound-method`、`no-deprecated` 等）。
3. **只读干跑 `vendor/dsh` 标准 `jscpd`**：以 `--min-tokens 60 --min-lines 6 --mode mild` 分开扫描「产品包（排除测试与 `<pack>/lib/**`）」与「仓内脚本目录」，区分产品债与一次性探针债。
4. **其余 4 项结构/语义门禁盘点**：统计待冻结的 `as unknown` / `<unknown>` 基线条数；核对插件根入口是否多导出除 `name`/`inject`/`Config`/`apply`/Service/Error 之外的值；扫描 `<pack>/src/client/` 的跨子域互相导入条数与反向导入；按 `restrictedPackages` 口径（`package.json#exports` 无 `./src/*` 时只看公开导出）盘点公开 JSDoc 缺口。
5. **独立评估 Tier B 覆盖率与测试迁移复杂度**：单独统计当前覆盖率门槛与 `vendor/dsh` 逐文件 `100%` 门槛的未覆盖行差距；并扫描存量 `node:test` 文件中 `t.test`/`t.mock`/`mock.method` 与 `child_process` 的使用比例（若绝大多数只用 `node:test` + `node:assert/strict`，迁 Vitest 无需重写断言）。

---

## 3. 「非常特别的原因」偏离审查表与反面否决判例

### 3.1 仓库级例外登记表模板（任何仓若偏离 `vendor/dsh`，必须逐条填实此表）

在目标仓填入 **Slot 4** 时，每条偏离必须包含全部 6 列；**缺少退场条件的过渡项，或不属于 Class A/B/C 的永久项，一律不准通过审查**：

| 偏离项 | 涉及精确路径或范围 | 例外类别 | 为何不能直接用 `vendor/dsh` 做法（硬约束证明） | 过渡/隔离期替代护栏 | 退回 `vendor/dsh` 标准的触发条件 |
|---|---|---|---|---|---|
| 示例 1（永久 Class A） | `<repo>/scripts/postinstall.mjs` | 永久 · Class A | 执行时机早于完整依赖与 `tsx` 就位 | 保持 <30 行无三方依赖 | 除非 Node/pnpm 原生免编译运行完整 TS |
| 示例 2（永久 Class C） | `<pack>/scaffold/.../entry.mjs` | 永久 · Class C | 会被复制到用户独立目录，无仓库构建链与 `node_modules` | `checkJs` + 单测双跑验证 | 除非用户目录自带构建链 |
| 示例 3（临时过渡） | 存量维护脚本 `.mjs` 集 | 临时 · 存量搬迁 | 存量脚本体量大，需分批迁入 `tsx` 以避免一次性 `pre-commit` 与基线抖动 | 禁止新增 `.mjs`；存量过严格 `checkJs` + 静态门禁 | Phase 4 对应领域重构时逐批迁 `.ts` 并从白名单删除 |

### 3.2 四类常见伪借口（明确判为「不构成非常特别的原因」）

1. **伪借口 1：“脚本写 `.mjs` 启动快，`tsx` 会拖慢开发和钩子。”**
   - **驳回理由**：[`vendor/dsh/scripts/`](../../../../vendor/dsh/scripts/run-gates.ts) 跑着 385 个 `.ts` 脚本，CLI 与 hook 通过 ESM-only `tsx/esm` 与无项目 `.oxlintrc.staged.json` 保持秒级响应。把“启动慢”当借口，真实后果是让 100+ 门禁和运维脚本长期裸奔在无完整 TS 类型保护的状态下。若存量很大，只准登记为**带退出条件的 Phase 4 过渡项**，**绝不准作为新开 `.mjs` 脚本的永久理由**。
2. **伪借口 2：“`oxlint-tsgolint` / `sonarjs` / `@stylistic` 规则太多太严，我们只开基础 `oxlint` 几条。”**
   - **驳回理由**：`oxlint` Go 类型分析在 `vendor/dsh` 数千文件仓上全量仅约 8 秒；`typescript/no-floating-promises`、`no-misused-promises`、`switch-exhaustiveness-check` 和 `sonarjs` 重复分支检查正是 AI 协同编码最高频的防呆防线。正确解法是**全开规则 + 对历史遗留文件设精确到指纹/路径的收敛基线**，绝不能整组阉割规则。
3. **伪借口 3：“现有代码加点 JSDoc + `checkJs` 也能查，不必动文件后缀改成 `.ts`。”**
   - **驳回理由**：`checkJs` 下任意未标函数参数/返回自动退化为隐式 `any`，不支持 `.tsx` 对 DSH 组件 props 校验，也无法做 Cordis `Context` 声明合并与 `oxlint-tsgolint` 精确语义分析——JSDoc 复杂度越高，AI 越容易写错或偷懒省略。
4. **伪借口 4：“手写 `React.createElement` + 字符串 CSS 比配 `tsx` 和 `lightningcss` 简单。”**
   - **驳回理由**：DSH `PLATFORM_MODULES` 已经原生内置 `react/jsx-runtime`，TSX 零胶水直连；`lightningcss` 同时解决 CSS 作用域隔离、编译期模块类型提示以及 HMR `removeOwnedStyles(id)` 自动清样式，手工拼接 CSS 字符串只会把 400 行逻辑文件撑成数万字节的不可读巨石。
5. **伪借口 5：“用单文件 400 行死红线来防止文件膨胀，比 `vendor/dsh` 的域分层门禁更简单直接。”**
   - **驳回理由**：`vendor/dsh` 源码中位数仅 98 行且**全仓零 `max-lines` 限制**。死卡单文件行数只会把组件逼成 399 行贴线压行、把字典硬劈两半，却拦不住跨模块循环依赖（例如某仓客户端曾同时出现 19 个贴线压行文件与 16 条跨子域互相引用）。正确做法是直接照抄 [`verify-client-domain-graph.ts`](../../../../vendor/dsh/scripts/verify-client-domain-graph.ts) + [`verify-plugin-entry-exports.ts`](../../../../vendor/dsh/scripts/verify-plugin-entry-exports.ts) + `@stylistic/max-len: 140` + `*.module.css` + `jscpd`。
