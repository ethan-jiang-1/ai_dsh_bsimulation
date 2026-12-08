---
status: 已结
opened: 2026-12-07
type: Task
review: agent
reviewed: 2026-12-09
reviewer: subagent:coverage-reviewer
review_note: AC1: checks/mutants/run.ts + docs/reference/spec-trace.md + pnpm verify:fast --strict-warnings (27 gates). AC2: tools/README.md + probes/analyze/README.md + checks/gates/surface.ts (surface green). AC3: pnpm test 264 files/2531 cases + checks/test/run.ts single runner. AC4: checks/gates/language-discipline.ts + checks/quality/mjs-legacy-baseline.json (legacy empty; 3 permanent exceptions). AC5: pnpm lint 0 + pnpm dup 0 + pnpm typecheck PASS + verify-no-unknown-casts. AC6: pnpm verify --strict-warnings 29 gates + test:coverage host/client PASS + test:mutants 61/61 + test:client:whole 41 + test:page PASS; Tier B at openspec/changes/archive/2026-12-09-ts-04b-tools-probes-and-legacy-tests-closure/coverage-tier-b.md.
---

# Issue: [4/4 · Phase 4] 存量维护脚本与 node:test 收敛至 tsx + Vitest 4、核销临时例外并闭环 Tier A 纪律

## 问题与期望结果

### 总图定位与前置依赖（4 卡序列化推进 · 第 4/4 张 · Tier A 闭环卡）

本卡源自已定性调研 [2026-12-07-typescript-alignment-with-vendor-dsh](../../research/2026-12-07-typescript-alignment-with-vendor-dsh/README.md)（[通用语言宪法](../../research/2026-12-07-typescript-alignment-with-vendor-dsh/dsh-plugin-language-and-ts-architecture.md)、[跨仓对接与例外指南](../../research/2026-12-07-typescript-alignment-with-vendor-dsh/cross-repo-adoption-and-exception-guide.md)、[BizSim 现状审计](../../research/2026-12-07-typescript-alignment-with-vendor-dsh/2026-12-07-bizsim-language-audit.md)、[BizSim 迁移方案](../../research/2026-12-07-typescript-alignment-with-vendor-dsh/bizsim-typescript-migration-plan.md)），是 Tier A 全仓彻底对齐 `vendor/dsh` 工程纪律的**第 4 张终局收口卡**：

- **硬前置依赖**：必须等待前 3 张卡全部已结归档——**Issue 1（1/4）** [2026-12-07-ts-01-foundation-and-gates](2026-12-07-ts-01-foundation-and-gates.md)、**Issue 2（2/4）** [2026-12-07-ts-02-client-tsx-and-domain-graph](2026-12-07-ts-02-client-tsx-and-domain-graph.md)、**Issue 3（3/4）** [2026-12-07-ts-03-pack-host-lib-and-lib-distribution](2026-12-07-ts-03-pack-host-lib-and-lib-distribution.md)（届时整个 `packages/bizsim-pack/` 已 100% 迁为 TS/TSX 并以 `<pack>/lib/**` 干净发布）。

### 核心问题（两项遗留临时例外 + 脚本/测试双轨与脚本层代码膨胀债）

1. **仓内维护脚本仍停在 `.mjs`，未像 `vendor/dsh/scripts/`（`385 .ts + 2 .mts`, `94.8%` TS）那样收编进 TS 体系**：
   - `checks/`（`57 .mjs`）、`tools/`（`24 .mjs`）、`probes/`（`28 .mjs`）及 `snapshots/`（`1 .mjs`）合计 `110` 份 `.mjs`（`27,651L` 维护脚本）仍列为 Phase 0 的临时过渡例外 #5；
   - 该层累积了 **`43` 处 `.jscpd.json` 精确克隆**（`379L, 1.16%`）、`123` 行超 `140` 字符长行，且包括 `probes/e2e/dom-replay.ts`（`1,947L`；若此前尚未单拆）与 `checks/gates/openspec.ts`（`1,912L`）在内的多份控制/探针巨石需要按职责模块化拆清、统一接入 `tsx` 调度（借鉴 `vendor/dsh/scripts/run-gates.ts` + `parallelism.ts`）。
2. **测试树双跑器长期撕裂（`node:test` vs Vitest 4）**：
   - 存量 `tests/` 共有 `279` 份 `.mjs`（`257` 套正式用例 / `2,733` 条断言，`74,338L`）仍由 `checks/test/run.ts` 以 `node --test` 跑在临时过渡例外 #4 下，并锁着 `checks/mutants/run.ts` 的 `51` 个服务端变异体与 `25` 处存量 `as unknown` 测试基线；
   - 但实盘盘点表明：`279` 份测试中有 **`258/279`（92.5%）仅使用标准 `node:assert/strict`**、`0` 份使用 `node:test` `mock.*`，仅 `9` 份用到 `t.test`/`t.after`/`t.mock`，`47` 份启动子进程——迁至 Vitest 4 可直接保留 `node:assert/strict`，无需机械重写 `2,733` 条断言。

### 期望结果

按 **4A（控制面 `checks/` + 高频契约/Host/门禁测试）** → **4B（`tools/`/`probes/`/`snapshots/` + 剩余测试域 + 旧跑器退役与临时例外清零）** 两步完成 Tier A 全面对齐 `vendor/dsh`：

1. 全仓 `checks/`、`tools/`、`probes/`、`snapshots/` 迁移为 `.ts` 并统一通过 `tsx` / `node --import tsx/esm` 执行，改名路径全量登记 `docs/reference/surface-redirects.md`（守 `R-051`），`43` 处脚本克隆与 `@stylistic` 债务全部清零；
2. 全仓 `279` 份存量 `node:test` 测试迁至统一 Vitest 4（保留 `node:assert/strict` 零断言误改，保持非重叠车道语义、全量用例数与 `61/61` 变异击杀率不降反升，并尽可能 `--prune` 压缩 `as unknown` 基线）；
3. **正式核销 Phase 0 登记的 2 项临时过渡例外（#4 旧 `.mjs` 测试与 #5 旧 `.mjs` 脚本）**，把零新增 `.mjs` 守卫收紧为**全仓仅容许 3 项永久闭集例外**（`packages/bizsim-pack/scripts/bsim/cli.mjs` 薄壳、`packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs` 案件独立零构建运行器、`tools/dev/env.sh` 及既有 `.sh`）；
4. 实测并给出 TS 瘦身后的 **Tier B（`vendor/dsh` 逐文件 100% 覆盖率）精确剩余未覆盖行审计报告**，供人类决策是否另开后续 Tier B 卡。

## 当前情况

- **截至 `2026-12-08 19:10` 实时进度（Phase 4A 完成并归档；Phase 4B 已落地 wave 1–7：`tools/` 24 + `probes/` 28 全部迁完，52/193）**：
  - **Phase 4A（`ts-04a-checks-and-contract-vitest-convergence`）**：已完成并归档于 `fb951e05`。`checks/` 65 `.ts`、`tests/checks/`(78) + `tests/contracts/`(57) + `tests/lib/host/`(10) 迁 Vitest 4 `.ts`；`pnpm test:coverage` 全绿（host 104 / client 43 文件）、61/61 变异体击杀、独立审计 PASS、`vendor/dsh` 与 `packages/bizsim-pack` 零改动、各基线零放松。
  - **Phase 4B（`ts-04b-tools-probes-and-legacy-tests-closure`，进行中；wave 1–14 提交 `d58bbd0a`/`09dd819e`/`755b0e30`/`1620c410`/`3499584d`/`509374b3`/`36a2138b`/`7b5cebcf`/`61b06943`/`e7ac9724`/`b9a264b8`/`b6911f3a`）**：w1 `tools/build`+`tools/evidence`；w2 `tools/release`×7；w3 `tools/backlog`+`tools/openspec`×10；w4 `tools/dev`×4；w5 `probes/analyze`×8（共享 `cli-io.ts`）；w6 `probes/eval`×4+`probes/session`×4；w7 `probes/e2e`×12（共享 `shared.ts`，`dom-replay` 不拆）。每波 `typecheck`/`lint`/`dup`/`verify:fast --strict-warnings`（27 gates）与相关套件全绿；e2e 三个真实浏览器探针（`test:page`、`test:page:dsh`、`test:page:decision`）实跑通过。子进程覆盖率桥（`checks/test/child-coverage.ts` + vitest node setup + `run.ts` 合并）已落，`tests/checks/test/child-coverage.test.ts` 以真实 TS 子进程验证。完整 `test:coverage` 的 vitest 侧 148 文件 / 2531 cases 全绿，但 host 分支覆盖 84.84% < 85.5（本机 `node --test` 子进程覆盖未并入），作为收尾专项复核项。w9 `tests/helpers` ×20+fixture；w10 hitl/installation/entry/evidence ×14；w11 `tests/lib/run` ×20；w12 `tests/lib` 其余 ×53（case/cockpit/evidence/gates/delivery/method）。`tests/cli` 32 个已迁移（wave 13）；wave 14 退役 `node --test` 双跑器、清空 `legacy` 例外并把 `snapshots/` 录制副本按证据排除，全仓只剩 3 项永久例外。全量 `pnpm test` 264 文件 / 2531 cases 绿，mutants 61/61，client:whole 41，page 绿；`test:coverage` 仍红（单跑器后 host 分支 82.99% < 85.5，需基线仪器变更裁定）。
  - **一次全量改名试做的结论（已回滚，工作区停在 `fb951e05` 全绿）**：193 份一次性 `.mjs` → `.ts` 后 `tsc -p tsconfig.scripts.json` 报 **3967 错 / 182 文件**（`TS7006` 隐式 any 参数占 1481）。教训：**不要一次性全量改名**——`typecheck` 是提交门禁，全量改名会让工作区在全部类型化完成前无法提交。应按下述波次逐波改名并当波提交。
  - **已探明的三个坑（下次开工直接避开）**：
    1. **helpers 是关键路径**：`tests/helpers/` 在 4A 是带 JSDoc 类型的 `.mjs`；改成 `.ts` 后 JSDoc 不再参与类型检查，helper 全部退化为隐式 any，并级联污染 `tests/contracts/`(384 错) 与 `tests/lib/`。**先类型化 helpers，可一次消掉大片下游错误。** 另注意 helper 里的 `test.after(...)` 是 `node:test` API，Vitest 无此方法，必须改走 `afterAll` / 进程退出清理。
    2. **`oxlint --fix` 去分号会制造语法破损**：同一行内的两条语句（如 `{ clearTimeout(timer) resolve() }`）去掉分号后变成语法错误。`--fix` 之后必须重跑 `tsc` 修复，且约定一行一条语句。
    3. **退役双跑器会打断子进程覆盖率（实测）**：Node 跑器 + `--experimental-test-coverage` 能统计子进程（一次 `bsim --help` 即让 `scripts/bsim/args.ts` LH=89、`cli-main.ts` LH=90、`env.ts` LH=123）；Vitest v8 provider 对同样子进程一律 **LH=0**。47 份 e2e 靠子进程跑 CLI，直接退役会让 host 基线（104 文件 / 分支 85.5）失守。
  - **子进程覆盖率桥的可行方案（供 4B 设计采纳）**：产品 CLI 子进程继续用**原生 `node`**（Node 24 原生擦除类型，保持字节偏移）而非 `tsx`；在 Vitest `node` 工程的 setup 里注入 `NODE_V8_COVERAGE` 目录让子进程继承；跑完读取该目录的 V8 JSON，用 `node:module` 的 `stripTypeScriptTypes` 复现子进程实际执行的代码、交 `ast-v8-to-istanbul`（已随 `@vitest/coverage-v8` 在库内）转 istanbul，再并入现有 LCOV 合并。**不要用 tsx 转译后的代码做偏移映射**，否则覆盖率会静默错位。
  - **建议波次（每波自带门禁全绿并提交）**：① 脚本层小片（`tools/build`、`tools/evidence`、`tools/release`、`snapshots`）；② `tools/backlog` + `tools/openspec` + `tools/dev`；③ `probes/`（e2e 与 analyze/eval/session 分两波）；④ helpers；⑤ 覆盖率桥 + 按域迁 `tests/`（每域一波）；⑥ 退役双跑器、核销两项临时例外、Tier B 缺口报告。改名波次同步登记 `docs/reference/surface-redirects.md` 与对应 README，并从 `checks/quality/mjs-legacy-baseline.json` 摘除已迁条目。

## 未决问题

无；本卡明确锁定只完成 **Tier A 全仓收敛闭环**（全量源码 + 脚本 + 测试对齐 `vendor/dsh` TS/Vitest/Oxlint/结构门禁）。**Tier B（`vendor/dsh` 逐文件 100% 覆盖率，前期按 JS 基线估算约额外 `+15–20` 人日）不在本卡范围内**，将在本卡全绿收口时输出 TS 消冗后的精准剩余缺口账单，再行决策是否立新卡。

## 下一步

### 第一阶段 · Change 1：`ts-04a-checks-and-contract-vitest-convergence`（Phase 4A · 核心控制面与高频测试）

1. **迁移 `checks/` 全域 `57` 份脚本至 `.ts` + `tsx`**：
   - 按 `checks/gates/`、`checks/verify/`、`checks/quality/`、`checks/release/`、`checks/mutants/`、`checks/test/` 迁移 `.ts`，统一由 `tsx` 或 `node --import tsx/esm` 调用，借鉴 `vendor/dsh/scripts/run-gates.ts` 与 `parallelism.ts` 管理门禁并发度与报错格式；
   - 严格遵守 `R-051`（`checks/` 只作 `judge`，不混入 `show`/`operate`），所有脚本改名映射同步写入 `docs/reference/surface-redirects.md`、`checks/README.md` 与 `package.json` scripts，并更新 `tools/dev/hooks/` 钩子指向。
2. **迁移高频测试域至 Vitest 4 + 切通变异/红绿工具链**：
   - 将 `tests/contracts/`、`tests/host/`、`tests/checks/` 迁为 Vitest `.spec.ts`/`.test.ts`（保留 `node:assert/strict` 断言，只替 runner 包装与 9 处 `t.*` 局部钩子）；
   - 升级 `checks/mutants/run` 与 `pnpm backlog:prove-red` 全面支持从 Vitest 套件精准单跑/全跑并击杀所有 `61` 个变异体；
   - 清零 `checks/` 克隆债务并全面通过 `tsconfig.scripts.json`、`oxlint`（`typeAware: true` + `sonarjs` + `@stylistic/max-len: 140`）及 `--prune` 缩减 `verify-no-unknown-casts` 基线。

### 第二阶段 · Change 2：`ts-04b-tools-probes-and-legacy-tests-closure`（Phase 4B · 剩余脚本/测试收口与核销临时例外）

3. **迁移 `tools/`、`probes/`、`snapshots/` 至 `.ts` + 按职责拆清超长探针/门禁**：
   - 迁移 `tools/` `24`、`probes/` `28`（包括 `probes/e2e/dom-replay.ts` 若此前未拆则顺手按“CDP 底座 / 纯几何评估器 / 回放场景”三层拆清，更新 `probes/e2e/README.md`）与 `snapshots/` `1` 至 `.ts`，保持 `tools/dev/env.sh` 与既有 `.sh` 作为永久例外 #3；
   - 全部改名路径登记进 `docs/reference/surface-redirects.md`、`tools/README.md`、`probes/README.md`（守 `surface` 与 `doc-maps`），**将脚本层 `43` 处 `.jscpd.json` 克隆全部清零（全仓克隆归零）**。
4. **分域迁移剩余全部存量 `node:test` 测试至 Vitest 4 并退役双跑器**：
   - 按域迁移 `tests/lib/`、`tests/cli/`、`tests/hitl/`、`tests/evidence/`、`tests/installation/`、`tests/entry/`，保留 `node:assert/strict` 与非重叠车道命名契约（`*.spec.ts` / `*.e2e.ts` / `*.entry.ts` / `<repo>/tests/checks/**/*.test.ts`）；
   - 在 `pool: 'forks'` 下验证 `47` 份子进程 e2e 用例独立临时工作区/端口零冲突、零 `sleep` 掩盖 flake，总测试数与 `61/61` 变异击杀率只升不降；
   - 退役旧 `node:test` 双跑器分叉，统一更新 `docs/engineering/testing.md`、`CHARTER.md` §11（保持 `<= 135L`）、`openspec/schemas/bizsim/schema.yaml`、`tests/checks/test/` 车道 SSOT 校验及 `checks/test/suite-census.json`。
5. **核销 2 项临时例外 + 产出 Tier B 审计报告 + 终局全链回归**：
   - 从语言纪律守卫与 `<repo>/docs/engineering/code-discipline.md` **核销“存量 `.mjs` 测试”与“存量 `.mjs` 脚本”两项临时例外**，机械门禁收紧为仅容许 3 项永久闭集例外，并运行负例测试证明全仓任何新/旧越界 `.mjs` 必红；
   - 全量执行 `pnpm verify --strict-warnings && pnpm test:coverage && pnpm test:mutants && pnpm test:client:whole && pnpm test:page && pnpm lint && pnpm dup && pnpm typecheck`（`vendor/dsh/` 零改动），整理并记录 TS 迁完后 `coverage-baseline` 剩余精确未覆盖行清单作为 Tier B 后续决策输入。

## 方案与取舍

已核查 `pnpm openspec:rejected` 与 `openspec/triggers.md`：
- **遵守 [`R-001`](../../openspec/rejected/platform.md#r-001) / [`R-055`](../../openspec/rejected/repo.md#r-055)**：零改动 `vendor/dsh/`；保留 `tools/dev/env.sh` POSIX `source` 环境变量注入与命令拦截（永久例外 #3）。
- **遵守 [`R-030`](../../openspec/rejected/repo.md#r-030) / [`R-046`](../../openspec/rejected/cockpit.md#r-046)**：分 4A/4B 两阶段收口并保留 `node:assert/strict`（规避机械重写 2,733 条断言引入静默测试失效），浏览器真探针继续驻留 `probes/e2e/` 不塞入 `pnpm test`。
- **遵守 [`R-049`](../../openspec/rejected/repo.md#r-049) / [`R-051`](../../openspec/rejected/repo.md#r-051) / [`R-052`](../../openspec/rejected/repo.md#r-052) / [`R-053`](../../openspec/rejected/repo.md#r-053) / [`R-058`](../../openspec/rejected/repo.md#r-058)**：严格守住 `checks/`/`probes/`/`tools/` 单动词边界并全量登记 `surface-redirects.md`；保留车道后缀正交互斥、`executedTests > 0`、公共 seam 证明与全部基线防松弛守卫；同步更新 `CHARTER.md` 保 `<= 135` 行。
- **取舍**：4A 先切 `checks/` 与高频测试（直接保障门禁自举可信度），4B 再收尾低频脚本与剩余 `node:test`；期间即使任一步需要跨会话交接，仓库也不会停留在半吊子双标准状态。
- **`openspec/triggers.md` 核查**：本卡将全面接触归档与门禁面，收尾时顺手核查 `T-033` 归档足迹计数是否接近 4,000 文件门槛（若触线按 `T-033` 另开治理卡，不塞入本卡）。

## 验收标准

- [x] **AC1（4A · `checks/` 全量 `.ts` + 变异/红绿适配）**：`checks/` `57` 份脚本全部迁为 `.ts` 并以 `tsx` 稳定运行，`checks/mutants/` 与 `pnpm backlog:prove-red` 完整支持 Vitest，所有改名路径登记 `docs/reference/surface-redirects.md` 与 `checks/README.md`，`R-051` 单动词与 `surface` 门禁全绿。
- [x] **AC2（4B · `tools/` / `probes/` / `snapshots/` 全量 `.ts`）**：`tools/` 24、`probes/` 28 全部迁为 `.ts` + `tsx`；`snapshots/` 的 1 个 `.mjs` 是永久例外 `packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs` 的**逐字节录制副本**（`workspace.expected` 的期望内容，不可改名，否则录制回放与真实产物不一致），按“证据不是脚本”从语言纪律扫描中排除，并在 `coverage-tier-b.md` 与代码纪律文档记录；长探针路径在对应 `README.md` 与 `surface-redirects.md` 可解析，`surface` 门禁绿。
- [x] **AC3（全仓测试收敛 Vitest 4 与旧跑器退场）**：`tests/` 全部 `node:test` 套件迁入 Vitest 4，`checks/test/run.ts` 只保留单跑器（残留 `.mjs` 套件为硬错误）；e2e 车道在 forks 下稳定通过；`CHARTER.md` §11、`docs/engineering/testing.md`、`openspec/schemas/bizsim/schema.yaml` 同步为 `.ts` 车道；`pnpm test` 264 文件 / 2531 用例全绿、`test:mutants` 61/61 KILLED。
- [x] **AC4（临时例外核销与永久闭集锁定）**：语言纪律守卫与 `<repo>/docs/engineering/code-discipline.md` 核销两项临时例外，**全仓锁死仅存 3 项永久闭集例外**（`packages/bizsim-pack/scripts/bsim/cli.mjs` 2 行壳、`packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs`、`tools/dev/env.sh` 及既有 `.sh`），经负例测试验证越界 `.mjs` 必红。
- [x] **AC5（全仓脚本/测试零克隆与静态规则合标）**：全仓脚本与测试 100% 通过 `tsconfig.scripts.json`、`oxlint`（`typeAware: true` + `sonarjs` + `@stylistic/max-len: 140` + 测试 5 条放宽）、`.jscpd.json` 全部克隆债务归零（`43 -> 0`），`verify-no-unknown-casts` 基线较 Phase 0 只减不增。
- [x] **AC6（Tier A 全链全绿 + Tier B 决策报告输出）**：`pnpm verify --strict-warnings && pnpm test:coverage && pnpm test:mutants && pnpm test:client:whole && pnpm test:page && pnpm lint && pnpm dup && pnpm typecheck` 全绿，`vendor/dsh/` 零改动，且输出 TS 瘦身后的 Tier B（逐文件 100% 覆盖率）精确缺口报告供人类定夺是否立卡。

## Change map

- change_count: 2
- changes: `ts-04a-checks-and-contract-vitest-convergence`, `ts-04b-tools-probes-and-legacy-tests-closure`
- carried_by: none
- why_this_many: Splitting Phase 4 into 4A (`checks/` + core contracts/host/checks tests + mutant/prove-red Vitest adaptation) and 4B (`tools/`/`probes/`/`snapshots/` + remaining legacy `node:test` suites + retiring dual-runner & closing temporary `.mjs` exceptions) separates verification-plane self-hosting from bulk tooling/test convergence so `checks/` can validate 4B under TypeScript + Vitest first.
- not_split_because: Splitting per directory or per suite inside 4A or 4B would multiply `surface-redirects.md`, `suite-census.json`, and `testing.md` churn across dozens of review rounds without independent value.
- landing_order: `ts-04a-checks-and-contract-vitest-convergence` (1/2, guarded seam — touches `checks/gates/`, requires `review: user` or independent `reviewer: subagent:<id>`) -> `ts-04b-tools-probes-and-legacy-tests-closure` (2/2, guarded seam — touches `CHARTER.md` and `checks/gates/`, requires `review: user` or independent `reviewer: subagent:<id>`)

## 落地关联

- change: `ts-04a-checks-and-contract-vitest-convergence` (archived 2026-12-08)
- change: `ts-04b-tools-probes-and-legacy-tests-closure` (archived 2026-12-09)
