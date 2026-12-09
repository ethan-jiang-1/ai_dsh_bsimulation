---
topic: 2026-12-07-typescript-alignment-with-vendor-dsh
intent: 零目标仓绑定的 DSH 插件仓语言宪法与 TypeScript 工程标准——以 vendor/dsh 原仓为默认 100% 借鉴基准，明确 8 条全仓语言规矩（含脚本治理、oxlint 精确口径、六项结构/语义门禁与无死板 max-lines 的反膨胀机制）、Tier A/Tier B 对齐分层、仅有的 3 类合法非 TS 例外、TS/JS/MJS 互调与 Node 24–26 运行时硬边界、Cordis/Host/Client/Vitest/Oxlint 全栈咬合契约，以及 5 个本地适配槽位
---

# DSH 插件仓语言宪法与 TypeScript 工程标准（通用基线）

> 适用范围：**跨仓泛化（Portable）**——面向所有基于 `vendor/dsh` 构建的 DSH 插件仓库，**零单仓路径与历史计数绑定**。
> 生态横向对照与三类起点接入指南见 [cross-repo-adoption-and-exception-guide.md](cross-repo-adoption-and-exception-guide.md)。

---

## 1. 总宪法：完全借鉴 `vendor/dsh`，除非有经登记的「非常特别的原因」

DSH 插件仓库选择编程语言与工程工具链时，**不从“写脚本图省事”或“存量习惯”出发重新发明规矩，而应以钉住的上游宿主 [`vendor/dsh`](../../../../vendor/dsh/AGENTS.md)（当前 `dsh-v0.2.2-rc.5`）作为默认 100% 借鉴基准**。

### 1.1 `vendor/dsh` 原仓的真实工程实践（可直接核实的硬事实）

对 `vendor/dsh` 源码做全量盘点（排除 `node_modules/` 与编译产出 `lib/`），它并非“只把核心库写成 TS”，而是把 **TypeScript + Vitest + Oxlint 类型感知检查**贯通到仓库的每一层：

| 仓库区域 | 真实文件构成 | 关键执行与工具链事实 |
|---|---|---|
| `vendor/dsh/packages/` | `5,060 .ts` + `868 .tsx` + `6 .mts`（vs `29 .mjs` + `11 .js`，**99.3% TS/TSX**） | TS `6.0.3` 严格三件套 + `tsc -b` 产 `lib/types/` + `tsdown 0.22.2` 打 `lib/*.js` + `lightningcss` CSS Modules |
| `vendor/dsh/apps/` | `758 .ts` + `40 .mts` + `3 .tsx`（vs `95 .mjs` + `16 .js`） | CLI 源码态走 `node --import tsx/esm`；分发态走编译后 `lib/` |
| `vendor/dsh/scripts/` | `385 .ts` + `2 .mts`（vs `13 .mjs` + `6 .sh` + `2 .cjs`，**94.8% TS**） | 门禁编排（[`run-gates.ts`](../../../../vendor/dsh/scripts/run-gates.ts)）、Oxlint 驱动（[`run-oxlint.ts`](../../../../vendor/dsh/scripts/run-oxlint.ts)）、目录生成器、构建与发布脚本全为 `.ts` |
| `vendor/dsh` 测试树 | 全量 **Vitest 4.1.11**（`*.spec.ts`、`*.spec.tsx`、`*.e2e.ts`、`*.snapshot.ts`，包含 `vendor/dsh/scripts/*.spec.ts`） | `pool: 'forks'` + `--no-webstorage` + `@vitest/coverage-v8` 逐文件覆盖率门槛；**零测试分层用双跑器撕裂 UI 与逻辑** |
| Git Hook 与 Lint | [`vendor/dsh/.oxlintrc.json`](../../../../vendor/dsh/.oxlintrc.json) + [`vendor/dsh/.oxlintrc.staged.json`](../../../../vendor/dsh/.oxlintrc.staged.json) + [`vendor/dsh/lefthook.yml`](../../../../vendor/dsh/lefthook.yml) | 全量 Lint 跑 `oxlint` + `oxlint-tsgolint`（`typeAware: true`）+ `eslint-plugin-sonarjs` + `@stylistic/eslint-plugin`；`pre-commit` 用 staged 档 + `tsx` 秒级放行 |

### 1.2 什么才算「非常特别的原因」：直接看 `vendor/dsh` 自己保留的非 TS 闭集

既然默认 100% 借鉴 `vendor/dsh`，偏离 TS 规范**不能用“主观觉得重”当理由**。核查 `vendor/dsh` 自身残留的全部非 TS 文件，其合法例外严格收敛成**仅此 3 类物理或生态边界约束**：

1. **Class A — 依赖安装前 / 零三方依赖环境自举**：在 `pnpm install` 尚未完成、`tsx` 或工作区包不可用时必须直接运行的脚本，如 [`vendor/dsh/scripts/install-lefthook.mjs`](../../../../vendor/dsh/scripts/install-lefthook.mjs)（`postinstall` 钩子）、[`vendor/dsh/scripts/ci-compatible-toolcache.mjs`](../../../../vendor/dsh/scripts/ci-compatible-toolcache.mjs)、[`vendor/dsh/scripts/python-runtime-deploy.pnpmfile.mjs`](../../../../vendor/dsh/scripts/python-runtime-deploy.pnpmfile.mjs)、[`vendor/dsh/packages/subprocess/subprocess-local/scripts/ensure-spawn-helper.mjs`](../../../../vendor/dsh/packages/subprocess/subprocess-local/scripts/ensure-spawn-helper.mjs)，以及脱离仓库装依赖直接由 CI 跑的 `.github` 策略单测（[`check-approval.test.mjs`](../../../../vendor/dsh/.github/review-ownership/check-approval.test.mjs)、[`policy.test.mjs`](../../../../vendor/dsh/.github/issue-management/policy.test.mjs)）。
2. **Class B — 外部工具/操作系统格式硬锁定**：例如 [`vendor/dsh/scripts/coverage-uncovered-locations.cjs`](../../../../vendor/dsh/scripts/coverage-uncovered-locations.cjs) 因 `istanbul-reports` 底层使用同步 `require()` 加载自定义 reporter 而必须为 `.cjs`；POSIX 环境注入 / Wine 包装脚手架必须为 `.sh`（如 [`vendor/dsh/scripts/check-vendor-manifest.sh`](../../../../vendor/dsh/scripts/check-vendor-manifest.sh)、[`vendor/dsh/scripts/wine-windows-gates.sh`](../../../../vendor/dsh/scripts/wine-windows-gates.sh)）。
3. **Class C — 脱离仓库构建链、拷贝到用户目录的零构建模板与静态夹具**：例如 DSH 官方 `dsh-doc` 技能面向“工作区临时装饰”提供的免构建模板（[`templates/decoration/index.js`](../../../../vendor/dsh/packages/preset/agent-preset/skills/dsh-doc/templates/decoration/index.js) 与 [`client.js`](../../../../vendor/dsh/packages/preset/agent-preset/skills/dsh-doc/templates/decoration/client.js)，详见 [`host-plugin.md`](../../../../vendor/dsh/packages/preset/agent-preset/skills/dsh-doc/references/host-plugin.md) 与 [`ui-plugin.md`](../../../../vendor/dsh/packages/preset/agent-preset/skills/dsh-doc/references/ui-plugin.md)），以及少量模块边界夹具。它服务于“无编译器、无 `tsdown` 的单文件随手挂接”，**不是长期维护型插件包的工程标准**。

> **核心判准**：凡不属于以上 Class A/B/C、且没有在仓库例外台账中写明“受限原因 + 退场触发条件”的 `.mjs`/`.js` 或降级规则，一律视为**不合规偏离**。

---

## 2. DSH 插件仓 8 条语言硬规矩（跨仓宪法表）

| 编号 | 仓库层级 | 强制默认规矩（对齐 `vendor/dsh`） | 唯一允许偏离的门槛 | 对应的静态与工程门禁 |
|---|---|---|---|---|
| **R1** | **Host / 共享纯核 / CLI 内部源码**（`<pack>/src/{index,host,shared,...}/`、`<pack>/scripts/`） | **100% `.ts`**；编译器继承 [`vendor/dsh/tsconfig.base.json`](../../../../vendor/dsh/tsconfig.base.json)（开启 `strict` + `noUncheckedIndexedAccess` + `exactOptionalPropertyTypes` + `noImplicitOverride` + `noFallthroughCasesInSwitch` + `noUnusedLocals` + `noUnusedParameters`）；构建产物 `<pack>/lib/*.js` 与 `<pack>/lib/types/` **只进打包与忽略清单，不入 Git** | 仅允许 2–5 行旧路径转发入口壳或 Class C 拷贝给用户的独立零构建脚手架（须进 Slot 4 台账） | 双编译面 `tsc -b` + 产物入库阻断 + [`verify-plugin-entry-exports.ts`](../../../../vendor/dsh/scripts/verify-plugin-entry-exports.ts) |
| **R2** | **Web Client UI 与样式**（`<pack>/src/client/`） | **100% `.tsx` / `.ts` + `*.module.css`**；`jsx: "react-jsx"` 直连 DSH `PLATFORM_MODULES` 内置 `react/jsx-runtime`；样式经 `lightningcss` 编译成带 `style[data-plugin]` 属性的 scoped injector；**严禁**手写 `React.createElement` / `h()`、全局 `setReact` 代理与大段 CSS-in-JS 字符串；内部按 `contract/` ← `<domain>/` ← `apply.ts` 三层组织 | 无长期例外；存量只能分 Phase 清零 | Client 编译叶 `tsconfig.client.json` + [`verify-client-domain-graph.ts`](../../../../vendor/dsh/scripts/verify-client-domain-graph.ts) + `oxlint` `react-hooks` + 禁调用 `crypto.randomUUID` + 包内产物纯度校验 |
| **R3** | **测试全车道** | **统一 Vitest 4**（`*.spec.ts`、`*.spec.tsx`、`*.e2e.ts`、`*.snapshot.ts`），对齐 [`vendor/dsh/vitest.config.ts`](../../../../vendor/dsh/vitest.config.ts) 与 [`vendor/dsh/vitest.shared.ts`](../../../../vendor/dsh/vitest.shared.ts)；React UI 与 TSX 测试强制使用 `@vitest/coverage-v8`；遵循 [`vendor/dsh/docs/testing.md`](../../../../vendor/dsh/docs/testing.md) 层级与不变量（是否再叠加 `100%` 逐文件覆盖率按 §4.6 Tier B 独立定价） | 仅 Class A 无依赖自举单测可保留 `node:test`；存量 `.mjs` 测试须立退场期限并禁新开 | 测试车道互斥门禁 + 覆盖率基线防松弛（支持后缀改名等价追踪） |
| **R4** | **仓内门禁、构建、工具与探针脚本** | **全量对齐 `vendor/dsh/scripts/`（`385 .ts + 2 .mts`，94.8% TS）**：以 `tsx <repo>/scripts/<name>.ts` 或 `node --import tsx/esm` 执行；纳入 `tsconfig.host.json`（或严格 `<repo>/tsconfig.scripts.json`）、`.oxlintrc.json`（`typeAware: true` + `sonarjs` + `@stylistic`）、`.jscpd.json` 与 `verify-no-unknown-casts`；配套 `<repo>/scripts/*.spec.ts` 跑在 Vitest 4；由 [`run-gates.ts`](../../../../vendor/dsh/scripts/run-gates.ts) + [`parallelism.ts`](../../../../vendor/dsh/scripts/parallelism.ts) 调度并发上限，并接入 [`lefthook.yml`](../../../../vendor/dsh/lefthook.yml)（`pre-commit` staged lint + `pre-push` `typecheck`）；**禁借 `.mjs` 逃避检查** | 仅 Class A/B 永久例外（`postinstall`、`*.sh`、`istanbul-reports` CJS reporter）或有明确退场条件与高严格 `tsconfig` 兜底的存量过渡批 | 脚本 `tsc --noEmit` + `oxlint` 全覆盖 + `jscpd` + 扩展名白名单校验 |
| **R5** | **静态检查与代码风格铁三角** | 精确镜像 [`vendor/dsh/.oxlintrc.json`](../../../../vendor/dsh/.oxlintrc.json)：设 `categories.correctness: "off"`，显式开启 ~65 条 `typescript/*`（`oxlint-tsgolint` **`typeAware: true`**）+ 8 条 `eslint-plugin-sonarjs` + 10 条 `@stylistic/eslint-plugin` + nursery `typescript/no-unnecessary-condition`；测试文件（`<repo>/tests/**/*.{ts,tsx}`、`<repo>/scripts/**/*.spec.{ts,tsx}`）按上游放宽 5 条规则（`no-non-null-assertion`、`no-unnecessary-condition`、`only-throw-error`、`require-await`、`restrict-template-expressions`），并忽略 JS/MJS/config；`pre-commit` 用无项目 [`vendor/dsh/.oxlintrc.staged.json`](../../../../vendor/dsh/.oxlintrc.staged.json) 跑 2-pass `--fix` 保秒级放行。<br>**两条插件仓必守补丁**：① `ignorePatterns` 必须写精确 `<pack>/lib/**`（**严禁写 `**/lib/**`**，否则会静默跳过 `<pack>/src/lib/` 与 `<repo>/tools/lib/`）；② `vendor/dsh/.oxlintrc.json` 未配 `react-hooks`，React UI 插件仓可额外保留 `react-hooks/rules-of-hooks` + `exhaustive-deps` | 只允许通过 `.oxlintrc` 对已登记存量夹具做路径级精准豁免，**禁关全局规则组** | `pre-commit` staged lint + 全量/CI type-aware `lint` |
| **R6** | **程序级与结构语义门禁六件套** | 严格按 `vendor/dsh` 真实源码口径落地六项守卫：<br>① [`verify-plugin-entry-exports.ts`](../../../../vendor/dsh/scripts/verify-plugin-entry-exports.ts)（函数插件入口只许导出 `name`/`inject`/`Config`/`apply`/Service/Error，禁 `export default`；存量债按 [`plugin-entry-existing-exports.ts`](../../../../vendor/dsh/scripts/plugin-entry-existing-exports.ts) 只减不加冻结）；<br>② [`verify-no-unknown-casts.ts`](../../../../vendor/dsh/scripts/verify-no-unknown-casts.ts)（AST 词法指纹棘轮，**禁新增 `as unknown`/`<unknown>`**，仅 `--prune` 只减不增；`vendor/dsh` 自身在 [`no-unknown-casts.baseline.json`](../../../../vendor/dsh/scripts/no-unknown-casts.baseline.json) 冻结 495 文件 / 1,261 处存量）；<br>③ [`verify-node-next-types.ts`](../../../../vendor/dsh/scripts/verify-node-next-types.ts)（为声明 `types` / `exports.*.types` 的包验证 `.d.ts` 相对扩展名与 `NodeNext` 临时消费编译）；<br>④ [`verify-export-jsdoc.ts`](../../../../vendor/dsh/scripts/verify-export-jsdoc.ts)（**精确对齐 `restrictedPackages` 语义**：只扫 `.ts` 不扫 `.tsx`/脚本/测试；当包**未暴露 `./src/*`** 时仅查 `manifest.exports` 对外可达导出并豁免协议槽，**不得**错用为逼每个内部模块写 JSDoc）；<br>⑤ [`vendor/dsh/.jscpd.json`](../../../../vendor/dsh/.jscpd.json)（`minTokens: 60, minLines: 6, mode: "mild"`，扫包源码与脚本，排除 `**/tests/**`、`tsdown*.config.ts` 与 `<pack>/lib/**`）；<br>⑥ [`verify-client-domain-graph.ts`](../../../../vendor/dsh/scripts/verify-client-domain-graph.ts)（Client 域三层单向依赖门禁：`contract/` ← `<domain>/` 零跨兄弟域互调 ← `apply.ts` / `index.ts`）；<br>跨包静态规则优先用 `ts.Program` + `TypeChecker` 替代手写正则 | 存量 `as unknown` 与旧入口导出仅允许进**精确指纹/符号基线（只删不加）**，不得按文件总数豁免 | 对应六项 CLI 门禁与 CI 阻断 |
| **R7** | **类型边界与运行时校验分工** | 沿用 [`vendor/dsh/AGENTS.md`](../../../../vendor/dsh/AGENTS.md)：**进程内已类型化接口信任 TS**，不写冗余 `typeof`/`Array.isArray` 防呆分支污染覆盖率；**外部不可信入口（CLI、文件、HTTP/RPC、插件 `Config['~standard']`、模型 JSON）一律接为 `unknown` 再过运行时校验器收窄**；关键领域 ID 用 Branded Type，闭合联合末尾用 `assertNever` | 不可用静态 TS 替代运行时边界校验（`R-030` 等安全边界同样适用） | `oxlint` `typescript/switch-exhaustiveness-check` + 边界校验器单测 |
| **R8** | **Source Plane 与 Artifact Plane 严格隔离** | 开发期 Vitest / 源码检查通过 `tsconfig` 路径映射读取同一份 `<pack>/src/*.ts` 权威单实例；生产运行、`dsh plugin add`、`node_modules` 安装、发布烟测与性能基准只用构建后 `<pack>/lib/*.js`（且基准/已构建入口用裸 `node` 跑，不用 `tsx`） | 无例外——混用 `src/` 与陈旧 `lib/` 会直接造成符号/Context 双实例故障 | `verify-node-next-types` + 隔离安装烟测 |

---

## 3. TS 与 JS / MJS / CJS 互调矩阵及 Node 24–26 运行时硬边界

### 3.1 `vendor/dsh` 为什么放弃 Node 原生转译、确立 `tsx/esm` + 编译产物的双模边界？

核对 [`2026-07-29-dsh-source-launch-tsx-esm.md`](../../../../vendor/dsh/.agents/notes/implemented/architecture/2026-07-29-dsh-source-launch-tsx-esm.md)（取代 [`2026-07-28-dsh-native-typescript-source-launch.md`](../../../../vendor/dsh/.agents/notes/archived/architecture/2026-07-28-dsh-native-typescript-source-launch.md)）与 [`2026-10-15-node-24-runtime-floor.md`](../../../../vendor/dsh/.agents/notes/implemented/process/2026-10-15-node-24-runtime-floor.md)：

1. Node 26 已彻底移除 `--experimental-transform-types`，仅保留仅做类型擦除的 strip 模式；而 Cordis 生态基础库（构造器参数属性 `constructor(private ctx: Context)`、装饰器、`namespace` 等）无法被 strip 模式直接运行。
2. 原生 Node 也不读取 `tsconfig.json` 的 `paths` workspace 映射。因此 `vendor/dsh` 在 [`vendor/dsh/docs/testing.md`](../../../../vendor/dsh/docs/testing.md) 明确了全仓统一运行向量：
   - **源码态 CLI / workspace 开发入口**：统一用 `node --import tsx/esm`（仅挂 ESM 钩子，实测 TUI 冷启 ~0.7s，快于全量 `--import tsx` 的 ~1.1s）；
   - **已安装插件 / 发布二进制 / 性能基准 / Profile 产物烟测**：**一律用纯 `node` 跑编译产物 `<pack>/lib/*.js`**，禁止在构建烟测中用 `--import tsx` 掩盖模块解析或路径缺失；
   - **无 Cordis / 无 JSX 的纯协议或 OS 测试夹具**：遵守可擦除（erasable）语法时，可直接用原生 Node 24+ 运行。

### 3.2 Node `v24.23.0` 实测 4 条运行时铁证

在当前 Node 24 环境下做隔离目录实测，以下 4 条结论是跨仓不可绕过的物理边界：

1. **原生 `node` 只支持可擦除语法（`process.features.typescript === 'strip'`）**：`node foo.ts` 与 `node --test --experimental-test-coverage --test-reporter=lcov foo.test.ts` 可零构建运行并生成 1:1 映射原始 `.ts` 行号的精确 LCOV；但一旦出现 `enum`、有值 `namespace`、构造函数参数属性或漏写 `import type` 的类型导入，立即失败。
2. **`node_modules/*.ts` 被 Node 24 硬件拦截**：在 `node_modules/` 树内加载任何 `.ts`，Node 24 直接抛出 **`ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING`**。因此，任何通过 `dsh plugin add` 装入 `$DSH_HOME/profiles/<p>/node_modules/<pack>/` 的插件（Host 入口、Client bundle、包内 CLI 实现）**必须发布编译后的 `<pack>/lib/*.js`**。
3. **原生 `node` 拒识 `.tsx` 与 CSS Modules**：直接 `node foo.tsx` 立即抛出 **`ERR_UNKNOWN_FILE_EXTENSION`**；不理解 `tsconfig.json` `paths` 与 `.module.css`。
4. **`tsx/esm` + `node --test --experimental-test-coverage` 污染 JSX LCOV**：实测用 `node --import tsx/esm --test --experimental-test-coverage` 跑 `.tsx` 时，V8 对 esbuild 转译代码向 LCOV 注入 `__name`、`__export`、`__copyProps`、`__toCommonJS` 等合成函数条目（`FN:undefined,__name`）。因此 **`.tsx` 组件覆盖率必须走 Vitest `@vitest/coverage-v8`**。

### 3.3 六向模块互调与导入写法矩阵

| 调用方向 | 导入写法与构建要求 | 必须守住的类型 / 运行时护栏 |
|---|---|---|
| **`.ts -> .ts`（包内同面）** | 相对路径**显式写 `.ts`/`.tsx` 扩展名**，纯类型加 `import type` | [`vendor/dsh/tsconfig.base.json`](../../../../vendor/dsh/tsconfig.base.json) 已启用 `allowImportingTsExtensions: true` + `rewriteRelativeImportExtensions: true`；`tsc -b` 产出的 `lib/types/*.{js,d.ts}` 会自动改写为 `.js` 扩展名 |
| **`.ts -> .mjs`（迁移过渡期）** | `.ts` 可导入尚未迁移的 `.mjs` | **严防隐式 `any` 倒灌**：`strict` 下无类型 `.mjs` 会触发 `TS7016`；按依赖图**自底向上**先迁底层被调模块，或给未迁边界配同名 `.d.ts`（迁完即删） |
| **`.mjs -> .ts`（本地脚本调产品核）** | 仓内本地脚本推荐统一用 `.ts` 经 `tsx` 运行；若存量 `.mjs` 调本地 `.ts` | 通过 `tsx` 调度或要求被调 `.ts` 保持可擦除语法；包外或安装态入口只能调编译后的 `<pack>/lib/*.js` |
| **`Client .tsx -> 共享纯核`** | 从包内纯共享层（如 `<pack>/src/shared/`）导入 | 共享纯核**严禁导入 `node:*`、DOM 之外宿主 API 或 Host 专用 DSH 包**，否则 Client 编译叶（无 `@types/node`）直接报 **`TS2591`** |
| **`Host .ts <-> Client .tsx`** | 通过编译后 HTTP/Projection DTO 与 `<pack>/src/shared/` 类型接口对齐，**禁止互相 runtime import** | 前后端共享契约、字面量枚举与动作名同源定义，让 **`TS2339` / `TS2322` / `TS2367`** 在编译期秒杀前后端漂移 |
| **用户 Shell / 外部工具 -> 已安装 CLI** | 入口指向构建后的 `<pack>/lib/<cli>.js`（或受历史路径契约锁死的 2 行 `.mjs` 转发壳） | **禁止**把核心 CLI 逻辑留在未编译 `.ts` 中并指望已安装 `node_modules` 下直接 `import` |

---

## 4. 与 DSH 插件系统（Cordis / Host / Client / Vitest / Oxlint）深度咬合契约

### 4.1 强制「双编译面」拓扑与外部插件仓 4 个 `tsconfig` 暗坑

```text
<pack>/
  tsconfig.json          # Solution Root: { "files": [], "references": ["./tsconfig.host.json", "./tsconfig.client.json"] }
  tsconfig.host.json     # extends vendor/dsh/tsconfig.base.json; types: ["node"]; paths: {}; include: Host + Shared
  tsconfig.client.json   # extends vendor/dsh/tsconfig.base.client.json; paths: {}; types: []; include: Client + Shared + css-modules.d.ts
<repo>/
  tsconfig.scripts.json  # 覆盖仓库根 checks/ tools/ probes/ tests/ 与配置文件（由 tsc --noEmit 检查）
```

对比 [`vendor/dsh/tsconfig.host.json`](../../../../vendor/dsh/tsconfig.host.json)、[`vendor/dsh/tsconfig.client.json`](../../../../vendor/dsh/tsconfig.client.json) 与兄弟仓实证，外部插件仓落地必须避开 **4 个现场暗坑**：

1. **为什么 Host 与 Client 必须拆成两个 Program？**两者都会把同名扩展键（如 `sessions`、`loader`）声明合并进 Cordis `Context`，但 Host 挂载 `SessionStore` 而 Client 挂载 `ISessions`——合并在同一个 `tsconfig` 会立即触发冲突错误。
2. **叶配置必须显式覆盖 `"paths": {}`**：[`vendor/dsh/tsconfig.base.json`](../../../../vendor/dsh/tsconfig.base.json) 把 `@deepseek-ai/*` 映射到 `vendor/dsh/packages/*/src`（仅适合 `vendor/dsh` 内部）。外部插件包若不清零 `paths`，`tsc` 会把整个 DSH 源码拉进插件编译单元并爆出大批内部类型错误；清空 `paths` 后，`tsc` 会正确消费 `node_modules/@deepseek-ai/*/lib/types/*.d.ts`。
3. **Solution Root 只能用 `tsc -b`，不能用 `tsc -p`**：在 `files: []` 的根 `tsconfig.json` 上执行 `tsc -p tsconfig.json` 是**静默 no-op（0 报错、0 产物）**；所有构建与检查必须调用 `tsc -b` 或逐叶显式 `--noEmit -p <leaf>`。
4. **`tsconfig.base.client.json` 的 `typeRoots` / `types` 覆盖**：[`vendor/dsh/tsconfig.base.client.json`](../../../../vendor/dsh/tsconfig.base.client.json) 固定了相对于 `vendor/dsh` 的 `"typeRoots": ["./scripts/types", "./node_modules/@types"]` 与 `"types": ["client-build-environment", "client-assets"]`。外部插件包的 `tsconfig.client.json` 必须按本仓路径重写 `types` / `typeRoots`，并 `include` 本包的 CSS Modules 类型声明（`declare module '*.module.css'`）。

### 4.2 TSC-first 两段式构建（`tsc -b` → `tsdown`）与 Client 浏览器运行契约

核对 [`2026-06-17-ts-build-config.md`](../../../../vendor/dsh/.agents/notes/archived/process/2026-06-17-ts-build-config.md) 与 [`vendor/dsh/packages/client/tsdown.client.ts`](../../../../vendor/dsh/packages/client/tsdown.client.ts)：

1. **为什么坚持 `tsc -b` 先行 + `tsdown` 仅打包 JS？**`tsdown` 底层使用 `oxc` 解析装饰器与模块合并，与 `tsc` 并不完全一致，且捆绑 `.d.ts` 会破坏 Cordis 的相对路径 `declare module` 增强。因此 **`tsc -b` 拥有全权编译与 `.d.ts` 声明发射（`<pack>/lib/types/`），`tsdown` 只读取 `<pack>/lib/types/**/*.js` 完成单文件 JS 打包**。
2. **如何在外部单包复刻 `tsdown.client.ts` 契约？**[`vendor/dsh/packages/client/tsdown.client.ts`](../../../../vendor/dsh/packages/client/tsdown.client.ts) 写死了 `vendor/dsh` 两层目录假设，外部单包需在自己的 `<pack>/tsdown.config.ts` 中精确复制其双半输出格式：
   - **Host / CLI 半**：`format: 'esm'`、`platform: 'node'`、`fixedExtension: false`（配合 `"type": "module"` 输出 `.js`）、`external: [/^@deepseek-ai\//]`；Host 入口严禁出现 `export default`，仅导出命名 `{ name, inject?, Config, apply }`（与 [`verify-plugin-entry-exports.ts`](../../../../vendor/dsh/scripts/verify-plugin-entry-exports.ts) 完全一致）。
   - **Client 半**：`format: 'cjs'`、`platform: 'browser'`，通过注入包装把包变成：
     `window.__ModuleLoader__.load({ id: '<pack-name>', factory: (require) => { var module = { exports: {} }; var exports = module.exports; ... return module.exports; } });`
     同时保证产物无顶层 `import` / `export`（详见 [`vendor/dsh/packages/client/modules/README.md`](../../../../vendor/dsh/packages/client/modules/README.md)）。
3. **浏览器 `PLATFORM_MODULES` 闭集与 TSX 零胶水红利**：
   核对 [`vendor/dsh/packages/client/web/src/platform.ts`](../../../../vendor/dsh/packages/client/web/src/platform.ts)，浏览器宿主模块表原生提供全部 11 项：
   `react`、`react/jsx-runtime`、`react-dom`、`react-dom/client`、`@deepseek-ai/cordis`、`zod`、`@tanstack/react-virtual`、`@deepseek-ai/dsh-client-store`、`@deepseek-ai/dsh-client-ui-slots`、`@deepseek-ai/dsh-client-ui-primitives`、`@deepseek-ai/dsh-client-ui-dockkit`。
   因为 **`react/jsx-runtime` 直接在表内**，Client 写 TSX（`jsx: "react-jsx"`）可直接由 DSH 原生模块表供给 JSX 运行时，无需手写 `React.createElement` 与全局 `setReact` 代理。
   Client `external` 只能包含上表、`dsh.client.inject` 行和 `dsh.client.external` 显式模块；其他共享逻辑/校验辅助（尤其是产品包零三方依赖准则下）直接内联进 `lib/client.js`，所有构建期包（`typescript`、`tsdown`、`lightningcss`）全驻根 `devDependencies`。
4. **CSS Modules + DSH HMR 自动回收**：
   使用 `lightningcss` 将 `*.module.css` 编译为作用域类名对象，并在运行注入 `<style data-plugin="<pack-id>" data-plugin-css="...">`（复刻 [`tsdown.client.ts`](../../../../vendor/dsh/packages/client/tsdown.client.ts) 的 `styleInjectionModule` 逻辑）。DSH 客户端生命周期 [`entry-lifecycle.ts`](../../../../vendor/dsh/packages/client/modules/src/client/entry-lifecycle.ts) 的 `removeOwnedStyles(id)` 会按 `data-plugin` 自动卸载旧样式，天然消灭 HMR 样式泄漏。

### 4.3 Vitest 4 测试底座（完全对齐 `vendor/dsh/vitest.config.ts`）

- **`pool: 'forks'` + `--no-webstorage`**：Node 24 在 worker threads 下运行 CJS 词法解析存在已知跨平台崩溃（`cjs_lexer::Parse`），[`vendor/dsh/vitest.config.ts`](../../../../vendor/dsh/vitest.config.ts) 与 [`vendor/dsh/vitest.shared.ts`](../../../../vendor/dsh/vitest.shared.ts) 强制全量 `pool: 'forks'`，并通过 `vitestExecArgv` 传入 `--no-webstorage` 避免 Node 原生 WebStorage 遮蔽 `jsdom`，同时挂载 `standardDecoratorPlugin()`。
- **外部插件仓必加单实例 React `resolve.alias`**：当仓库保留 `vendor/dsh/node_modules` 时，外部插件 `<repo>/vitest.config.ts` 必须在 `resolve.alias` 中把 `react`、`react/jsx-runtime`、`react/jsx-dev-runtime`、`react-dom`（含 `/client`、`/server`）**锚定到仓库根 `./node_modules/`** 并配 `dedupe`，否则挂载 `vendor/dsh` 组件时会触发双 React 实例 Hooks 崩溃。
- **Source Plane 映射**：通过 `vite-tsconfig-paths` 指向本仓与 [`vendor/dsh/tsconfig.base.json`](../../../../vendor/dsh/tsconfig.base.json) 解析源码面，`resolve.alias` 只负责 React/特殊 stub；需要验证已构建包边界的集成/发布烟测则显式在子进程用裸 `node` 跑 `<pack>/lib/*.js`。

### 4.4 Oxlint 全家桶 + `pre-commit` 双速模型（对齐 `vendor/dsh/.oxlintrc*.json`）

核对 [`2026-07-29-oxlint-linter.md`](../../../../vendor/dsh/.agents/notes/archived/process/2026-07-29-oxlint-linter.md) 与 [`vendor/dsh/.oxlintrc.json`](../../../../vendor/dsh/.oxlintrc.json)：

1. **为什么完整全量规则也能保持高速？**`vendor/dsh` 用 `oxlint` + Go 后端 `oxlint-tsgolint` 取代 ESLint 后，无缓存全仓库类型感知 Lint 从 ~61 秒降到 **~8 秒**；因此**保留类型感知、`sonarjs` 重复逻辑与 `@stylistic` 一致性完全不需要以牺牲规则为代价**。
2. **`pre-commit` 与全量/CI 的双配置文件分层**：
   - **`<repo>/.oxlintrc.json`（全量与 CI 权威）**：设置 `options.typeAware: true`、`reportUnusedDisableDirectives: "warn"`，精确继承 `vendor/dsh/.oxlintrc.json` 的四层规则：
     - **核心类型感知纠错**（高价值缺陷源）：`typescript/no-floating-promises`、`no-misused-promises`、`no-explicit-any`、`no-unsafe-*`、`no-non-null-assertion`、`no-unnecessary-condition`、`switch-exhaustiveness-check`、`use-unknown-in-catch-callback-variable`、`no-deprecated`、`await-thenable`、`only-throw-error`；
     - **安全禁止项**：`no-restricted-properties` 禁直接调浏览器 `crypto.randomUUID`（纯 HTTP 局域网不可用）；
     - **语义防重**：`eslint-plugin-sonarjs`（`no-all-duplicated-branches`、`no-identical-conditions`、`no-duplicated-branches`、`no-duplicate-test-title` 等）；
     - **格式收敛**：`@stylistic/eslint-plugin`（2 空格缩进、无分号、单引号、trailing comma、`max-len: 140` 忽略 URL/字符串/模板字面量）。
   - **`<repo>/.oxlintrc.staged.json`（`pre-commit` 专用快速挡）**：`extends: ["./.oxlintrc.json"]` 且仅改 `"options": { "typeAware": false }`，无需编译前序声明，由类似 [`vendor/dsh/scripts/run-oxlint.ts`](../../../../vendor/dsh/scripts/run-oxlint.ts) 的轻量包装执行 bounded 2-pass `--fix` 并自动回暂存（`stage_fixed: true`）。
   - **分工闭环**：`pre-commit` 秒级跑 `.oxlintrc.staged.json`（与无需构建即可完成的格式/配对检查）；`pre-push` 跑 `typecheck`；全量校验/CI 跑 `typeAware: true` 完整 `lint` + 六项程序/结构门禁 + Vitest 覆盖率。

### 4.5 文件体积、模块拆分与反膨胀机制：完全照抄 `vendor/dsh`，不设死板 `max-lines`

核查 `vendor/dsh` 全仓（`AGENTS.md`、`.oxlintrc.json`、`docs/`、`scripts/`、`.agents/skills/`）实证：**`vendor/dsh` 对代码文件没有单文件最大行数（`max-lines`）限制**。`vendor/dsh` 唯一卡长度预算的是常驻 Markdown 文档（[`verify-doc-budgets.ts`](../../../../vendor/dsh/scripts/verify-doc-budgets.ts)）与代码单行宽度（`@stylistic/max-len: 140`，忽略 URL/字符串/模板字面量）。

实测 `vendor/dsh` 真实代码行数分布（排除 `node_modules/`、`lib/`、`fixtures/`）也印证了这种哲学——75% 模块天然保持精悍，同时允许高内聚算法、生成物、字典与大型测试存在：
- `vendor/dsh` 包源码 `*.ts/*.tsx`（`2,989` 文件）：`p50 = 98L`、`p75 = 211L`、`p90 = 428L`、`p95 = 606L`、`>400L` 占 `11.3%`、`>1000L` 占 `1.7%`（最大值 `10,950L` 为生成目录、`3,608L` `TrajectoryTable.tsx`、`3,472L` `analyzer.ts`、`3,192–3,447L` `locales.ts`）；
- `vendor/dsh/scripts/*.ts`（`205` 个非单测脚本）：`p50 = 135L`、`p90 = 554L`、最长 `1,949L`（`gen-doc-graphs.ts`、`run-gates.ts` `1,763L`）；
- `vendor/dsh` 包单测 `*.ts/*.tsx`（`2,600` 文件）：`p50 = 152L`、`p90 = 657L`、最长 `6,587L`。

`vendor/dsh` 靠 **4 道结构性门禁与设计纪律** 防止代码堆成大泥球（比死砍“N 行上限”更治本，也不会逼出“399 行压行”或“把字典劈两半”的浅拆分）：
1. **域分层单向依赖门禁**：[`verify-client-domain-graph.ts`](../../../../vendor/dsh/scripts/verify-client-domain-graph.ts) 在 `<pack>/src/client/` 内硬卡三层拓扑——`0: contract/`（共享类型/slot） ← `1: <domain>/`（各业务域目录，**严禁跨兄弟域互相 import**） ← `2: apply.ts / index.ts`（唯一装配点）。兄弟域之间不能互相拉工具函数，天然长不出万能大泥球。
2. **入口极简化门禁**：[`verify-plugin-entry-exports.ts`](../../../../vendor/dsh/scripts/verify-plugin-entry-exports.ts) 锁死插件根入口只导出 Loader 四件套，逼着实现下沉到各自模块。
3. **单行宽 + 样式/组件物理分离**：`@stylistic/max-len: 140` + `*.module.css` 抽离，杜绝 CSS-in-JS 与压缩单行塞满几千字符。
4. **重复控制 + 正确拆分判据**：[`vendor/dsh/.jscpd.json`](../../../../vendor/dsh/.jscpd.json)（6 行 / 60 token 克隆阻断）+ [`dsh-find-simplifications`](../../../../vendor/dsh/.agents/skills/dsh-find-simplifications/SKILL.md)；拆分遵循 [`general.md#a-business-capability-owns-itself`](../../../../vendor/dsh/docs/defensive-patterns/general.md#a-business-capability-owns-itself) 与 [`2026-07-27-tui-chat-channel-module-split.md`](../../../../vendor/dsh/.agents/notes/archived/architecture/2026-07-27-tui-chat-channel-module-split.md)——**按“单闭包内纠缠了多少可变状态与竞争子状态机”拆，绝不为了凑行数指标切出泄露内部 getter 的浅模块**。（若某仓已有圈复杂度棘轮，可保留作本地增强；但不应另立 `max-lines` 死红线。）

### 4.6 两层对齐边界：Tier A（全套语言与工程纪律）vs Tier B（上游逐文件 100% 覆盖率门槛）

[`vendor/dsh/docs/testing.md`](../../../../vendor/dsh/docs/testing.md) 的 CI 覆盖率门禁要求包源码**逐文件 100%** 覆盖（辅以 `/* v8 ignore -- <reason> */` 说明真实不可达防御分支）。但对存量插件仓而言，先把代码迁到严格 TS 并删掉 JS 防呆死分支，再提覆盖率，成本远低于在无类型 JS 时代硬刷 100%。因此多仓统一采用**两层定价口径**：
- **Tier A（全仓必落语言宪法）**：R1–R8 全套 TS/TSX、`lightningcss`、Vitest 4、`tsx` 脚本、`oxlint` 全家桶（`typeAware: true` + `sonarjs` + `@stylistic`）+ 六项程序/结构门禁，保留各仓既有的覆盖率防松弛基线；
- **Tier B（可选后期对齐项）**：在产品包迁完 TS 后，评估是否将逐文件覆盖率门槛推向 `vendor/dsh` 的 100% 标准（每仓在审计表里单独列出 Tier B 增量账单，避免混为一谈误判启动成本）。

---

## 5. 跨仓接入的 5 个本地适配槽位（Local Adaptation Slots）

本宪法零单仓硬编码。任何外部 DSH 插件仓在照抄 §1–§4 的同时，只需填好以下 **5 张本地槽位表**即可完整落地：

| 槽位 | 仓库接入前必须填清的本地问题 | 填表输出物（由目标仓自己持有） |
|---|---|---|
| **Slot 1 — 包拓扑与外部入口契约** | 本仓是单包还是纯核 + 适配双包？是否存在历史外部约定路径（如旧 CLI 入口相对路径、复制到用户目录的独立模板）？ | 明确声明 `<pack>/src/` 分包边界、`<pack>/lib/` 产物导出清单，以及任何受外部寻址锁定的极简入口壳 |
| **Slot 2 — 构建产物边界与发包验包口径** | `<pack>/lib/` 按规矩进 `.gitignore` 后，本仓既有的打包/发包门禁或内容摘要算法是否假设“发布物全在 Git 已跟踪文件里”？ | 修改发包门禁为**先干净构建、再验完整构建清单与隔离 `dsh plugin add` 安装态** |
| **Slot 3 — 测试、覆盖率与变异基线迁移槽** | 存量测试是否在 `node:test` 或别的 runner？是否已有文件级覆盖率、复杂度、变异测试基线？如何防止 `.mjs → .ts/.tsx` 改名被当成“删除旧文件 + 低于门槛的新文件”？ | 在基线守卫中加入“后缀改名等价追踪”，规划好 Client 变异体转 Vitest 与全量测试逐阶段收敛 |
| **Slot 4 — 存量脚本与「非常特别的原因」例外登记台账** | `checks/`、`tools/`、`probes/` 存量有多少 `.mjs`/`.sh`？哪些是永久 Class A/B/C 例外，哪些是过渡期暂留 `.mjs` 并何时转 `.ts`？ | 一张闭合的**例外登记表**（写死范围、替代门禁与退场条件），新开任何文件默认零例外 |
| **Slot 5 — 仓级治理流程与垂直切片载体** | 本仓改动用哪种立卡/Spec/审查流程（如 OpenSpec、`notes/`、`_backlog/`、PR 模板）？哪些现存结构巨石拆解与 TS 迁入属于同一批文件？ | 把 Phase 0–N 映射到目标仓的立卡与变更工作流，同批热点文件一次性按新架构重构 |
