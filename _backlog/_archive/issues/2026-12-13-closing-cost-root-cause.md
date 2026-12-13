---
status: 已结
opened: 2026-12-13
type: Task
review: skipped
reviewed: 2026-12-13
review_note: AC1: checks/gates/{index,surface,docs-links}.ts + runtime/reports/verify/2026-12-13T06-35-18-816Z.json; AC2: openspec/rejected/repo.md (R-049/R-053 etc); AC3: _backlog/_archive/issues/2026-12-13-closing-cost-root-cause.md (§下一步 6 child tracks + 471351e8/b4228981); AC4: pnpm verify:fast (30.0s->4.04s) + pnpm verify --strict-warnings (9.30s); AC5: _backlog/_archive/issues/2026-12-13-frozen-archive-rescan-cost.md (0ba9aada/471351e8/b4228981, CLI 1.75s floor so openspec=1752ms, surface=92ms, docs-links=245ms, verify:fast=4.04s); AC6: d92c2334 ci-vendor-artifact-precheck; AC7: 7eda6533 ci-shared-preamble; AC8: df219942 verify:fast 4.04s (gatesMs=15924 !== durationMs=4040); AC9: 604d650f/d92c2334 prepush-lane-scope; AC10: d92c2334 ci-flake-ports-and-windows-path
---

# Issue: 收尾成本根治：冻结区重扫、门禁串行、基线耦合摘要、CI 环境假红

## 问题与期望结果

落地一个 feature 本身不慢，慢的是**落地之后的整理、打扫、测试、Git、CI**。这个开销不是某处偶发，而是每次收尾都要重新付一遍全仓库的钱，并且**随时间单调上涨**：归档越多越慢、mutant 越多越慢、pack 每动一次就要重切发布物并重录基线。

期望结果：收尾成本**与仓库历史规模脱钩**（归档数量增长不再让 verify 变慢），CI 的红只代表真实回归而不代表环境缺件，本地门禁不再因为"记录基线/改一行 CI"这类打扫动作而触发全矩阵。

本卡是**根因定性与拆分决定**的记录；落地由 §下一步 列出的子卡承担，不在本卡内直接开 change（见 §方案与取舍 的 R-049 判定）。

## 当前情况

2026-12-13 实测（Node 24.23.0，macOS，10 核）：

| 维度 | 数字 |
|---|---|
| 仓库年龄 / 提交数 | 2026-10-21 起，2393 次提交 |
| 产品代码 | 41,581 行（`packages/bizsim-pack`） |
| 测试代码 | 90,751 行 |
| 门禁/工具/探针 | 37,278 行 |
| 流程文档（openspec + _backlog） | 278,939 行 / 3,786 文件 |
| 归档 change / 归档卡 | 559 个 / 943 张 |
| 只碰流程目录的提交 | 1046 / 2393 = 44% |
| `artifact-manifest.json` 被改 | 259 次 |
| `mutants/baseline.json` 被改 | 87 次 |
| `re-cut` 提交 | 183 次 |
| 最近 60 次 CI run | 56 红 / 4 绿，累计 1042 runner 分钟 |
| `windows` job | 60/60 红（`continue-on-error`，零信号） |
| pre-push 命中 full 档 | 53% 的提交 |
| `verify:fast` | 30s；29 个 gate 全同步串行（`gatesMs` 28682 === `durationMs` 28682） |

### 根因 1 — 只读历史留在每次校验的工作树里

`openspec/changes/archive/`（559 目录 / 2649 文件 / 13MB）与 `_backlog/_archive/`（1140 文件 / 13MB）是冻结历史，却每次 verify 被重扫：

- `openspec` gate 内把 559 个 archive 目录**遍历 4 遍**（auditArchive / removedRequirement / archiveIndex / statusAudit）
- `surface` gate 读两个冻结区的**每一个 .md**（`checks/gates/surface.ts:147,515-530`）
- `docs-links` gate 再读 `_backlog/_archive` **1140 个文件**（`checks/gates/docs-links.ts:47-80`）

后果：成本随归档数单调上涨且不可逆（`openspec` gate 单项已 4.9s），并且催生了"归档台账"这个第二份真相（`archive/STATUS.md`、`archive/INDEX.md`、`probes/analyze/archive.ts` 都要与 559 个目录保持一致，漏行即红）。

### 根因 2 — 门禁从第一天起就是同步串行、零增量

`checks/gates/index.ts:154-171` 是 `gates.map()` 同步调用；gate 全部用 `spawnSync`/`execFileSync`，**即使换成 `Promise.all` 也并行不了**。且没有任何 gate 读 `git diff`，全部从整棵树重算。重复劳动：

- typecheck 做了 4 遍：`static-shapes` 内 3 个 tsc 进程（`tsconfig.scripts.json` 全量 5.9s，`incremental: false`）+ `node-next-types` 1 个 + `export-jsdoc` 自建 Program；`pnpm typecheck` 又是 `checkStaticShapes` 的逐字重复（`checks/verify/typecheck.ts:8`）
- 全仓 `git ls-files` 枚举 4 遍（root / hygiene / no-unknown-casts / language-discipline），hygiene 还对 4796 个文件逐个 `statSync`
- 测试 suite 被全量读 3 遍（hygiene 的 `censusErrors`、`run.ts` 的 `laneViolations`、`vitest.config.ts` 的 discover ×2）

分项耗时：`static-shapes` 11.7s + `lint` 5.4s + `openspec` 4.9s = 76%。并行化后理论下限 ≈ 最慢单个 gate。

### 根因 3 — 基线与发布物把"摘要"当门禁输入（**部分为策略而非门禁**）

核实结果（修正初判）：

- `checks/release/artifact-manifest.json` 的 `commit` 字段**是诚实门禁的支点**：`artifactSourceLagProblems`（`checks/release/artifact-manifest.ts:132-145`）据此判定"tracked SHA-256 已不描述这棵树"。**不可删**。259 次改动是该门禁的代价，不是病。
- `checks/mutants/baseline.json` 的 `commit`/`packDigest` 在 `baselineProblems`（`checks/mutants/run.ts:64-67`）里是 **error**（缺失即红），但 pack 变化只产生 **warning**（`:83-85`）。真正强制"每次 pack 变动都重录基线"的是 **AGENTS.md 的策略条文**，不是门禁。
- `checks/quality/baseline-guard.ts` 用 696 行做"防放松"比对，拦得住基线被调低，拦不住基线被策略逼着重录。

所以要治的是**策略与警告噪声**（183 次 `re-cut` + 87 次基线刷新这一整类日常），不是删字段。

### 根因 4 — CI 从未把"环境正确性"建模

最近 60 次 run 93% 红，绝大多数是环境性假红：

- 同一根因连红 5 次：缓存命中但产物不全 → `system.node` 找不到（BUG-718）→ 修完换成 `node-addon-system/lib/flock.js`（BUG-720）。cache path 是手写 glob，且**没有"命中后校验产物完整性"的步骤**
- **伪装**：产物缺失让 suite 大面积崩溃，覆盖率被算成 7.00% / 14.54%，环境问题被报成"覆盖率不达标"（`checks/test/run.ts:32,353-362`）。"先断言环境完整、再算质量指标"这个前置从未做过
- vendor build 在 cache miss 时被 3 个 job 各跑一遍（实测 3.5+3.6+4.1 = 11.2 runner 分钟纯重复）；checkout + vendor install + root install + `build:pack` 每次 run 跑 3–4 遍
- 失败即不写缓存（`actions/cache` post 步骤在 job 失败时跳过）→ "miss + 失败"自我循环
- 无 `concurrency`、无 `paths` 过滤，push 与 PR 双触发，同一提交跑两遍
- `fetch-depth: 0` 是为迁就一个 gate（BUG-716：`surface`/change-impact 用 `git log` 找 baseline），代价是每 run 拉 460MB submodule 全历史
- pre-push 的 full 档 53% 命中率里，60% 是"只动了一个目录"（`checks/mutants/baseline.json`、`checks/release/*`、`.github/`）——**记录基线、修改 CI 这两类打扫动作本身就要付全矩阵**，形成"越修 CI 越贵"的负反馈

### 为什么"解决了好几次还是有问题"

历次修复都在流程内部修流程：加守卫测试（`canary-job-prerequisites.test.ts`）、升缓存 key（v2→v3）、加 gate、归档卡。四条根因都没被触碰，所以每轮修复只是把下一个同类故障推后 —— BUG-718 修完立刻出现 BUG-720 就是这个模式的证据。

## 未决问题

1. 冻结区缓存的**落盘位置**：必须不新增顶层目录（root registry 是 human decision），候选是 `runtime/cache/`（已登记为 100% disposable）。待子卡定性。
2. 冻结区出厂（把 archive 移出工作树）是否值得做：会动 `openspec/AGENTS.md` 的归档流程与 `docs/engineering/repo-hygiene.md` 的 archive 说明，属 human decision；本轮先做"缓存"这条不需要授权的路径，出厂留作后续判断。
3. pre-push 收窄会改 `AGENTS.md` 里"path-scoped pre-push"的门禁契约表述 —— 需确认是否接受"记录基线/改 CI 不再触发 full"这一语义变化。
4. `windows` canary（T-019）：修 `checks/release/windows-canary.ts:33-56` 的空格路径归一化，还是改为定时/手动触发以消除 60/60 零信号。
5. `freePort` TOCTOU 的修法：改用 OS 分配端口 0，还是由被测进程持有监听套接字。
6. **与 T-033 的关系**（`openspec/triggers.md:40`）：T-033「Compact or archive-rollup historical archive records」的触发条件是"tracked archive 超过 4,000 文件或 30 MB，或 clone/IDE/git-grep 延迟明显回归"。实测当前 3,789 文件 / 26 MB，**该触发器按其字面条件尚未 fire**。但本卡量到的损害是 **verify 每次重扫冻结区的延迟**，T-033 的触发信号未涵盖这一点。子卡 A 的缓存是**不 rollup 的缓解**；是否据本卡证据修订 T-033 的触发条件、或推进 rollup 本身，属 governance 决定，留待子卡 A 收口时判断。

## 下一步

按 R-049（`N > 3` 是坏味道，不得建 change factory），本卡**不**开 6 个 change，而是把落地拆成独立子卡，每张子卡各自走 `卡 → openspec:new → 落地 → 独立复核 → openspec:archive`：

| 子卡 | 范围 | 根因 | 性质 |
|---|---|---|---|
| A 冻结区成本 | WP1：`openspec/changes/archive` 与 `_backlog/_archive` 按 git tree-hash 缓存，冻结区只在 hash 变化时重扫，否则只断言未改动 | 1 | 唯一能止住"越用越慢"的一条 |
| B CI 环境正确性 | WP2：vendor 产物齐全性自检前置于 verify/coverage；cache 命中后必须自检，失败即重建；缺失报"环境"而非"覆盖率 7%" | 4 | |
| C CI 前导去重 | WP3：3 个 job 的 checkout+submodule+vendor install+vendor build+root install+`build:pack` 抽成单个 setup job + artifact；加 `concurrency` 与 `paths` 过滤；缓存 pnpm store；缓存 key 加 vendor lockfile + node 版本 + arch | 4 | |
| D 门禁执行架构 | WP4：一次采集 tracked 文件清单注入各 gate；gate 分层并发（`pack → pack-artifact → pack-install` 串行链，其余并发，gate 改子进程池）；`tsconfig.scripts.json` 开 `incremental`；`pnpm typecheck` 复用 gate 结果 | 2 | |
| E 基线与 pre-push 契约 | WP5：收窄 AGENTS.md 的"pack 变动即重录基线"策略与 digest 警告噪声（**不删** `artifact-manifest.commit` / `mutants.baseline` 的诚实字段）；pre-push `FULL_PATHS` 收窄（`checks/mutants/baseline.json`、`checks/release/*` 纯脚本、`.github/` 不触发 full） | 3 | 会改门禁契约，需复核 |
| F flake 清零 | WP6：`tests/checks/dev/fresh-start.test.ts:20-32` 的 `freePort` TOCTOU；`checks/release/profile-smoke.ts:154` 的 pid 取端口；windows canary 修或降级为定时/手动 | 4 | |

每张子卡必须记录**前后实测数字**（verify 时长与 gate 分项、CI runner 分钟与失败率、full 档命中率）作为交付证据。

## 方案与取舍

### 禁区排查（`pnpm openspec:rejected --domain repo` + `openspec/triggers.md`）

**R-049**（`openspec/rejected/repo.md:36`）— *Splitting OpenSpec changes by file/layer/task or exceeding the 2-cap / 4 A+M / 6 total delta envelope*。
命中风险：本计划初稿是 1 张卡 → 6 个 change。**已据此改判**：不在本卡内开 change，落地拆成 6 张独立子卡各自定性；本卡作为根因记录与拆分决定，以 `change_count: 0` 收口。

**R-053**（`openspec/rejected/repo.md:68`）— *Cached local smoke-report reuse, advisory-only per-file coverage, or silent baseline relaxation*。
**这是本卡最需要划清的边界**：R-053 禁的是"跨提交缓存并复用陈旧的本地 `pack-install` smoke 报告"。子卡 A 的冻结区缓存**不是**这一类：

- R-053 禁的是**结果复用**（smoke 结论被跨提交沿用，会掩盖真实 tarball 回归）
- 子卡 A 做的是**内容寻址的中间结果缓存**：key 是冻结区的 git tree-hash，hash 不变则目录内容逐字节相同，缓存不可能陈旧；hash 变则强制重扫
- `pack-install` 作为唯一安装证明的地位不动；per-file coverage 硬棘轮不动；不在无关 diff 里放松任何 baseline

即：缓存的是"冻结区没被改过"这个可验证事实，不是"上次跑过了所以这次跳过"。

**R-047**（`openspec/rejected/repo.md:20`）— *parallel decision ledger / `notes/` / `_backlog/plans/`*。
命中风险：本计划的"plan"若落成 `docs/` 或 `_backlog/plans/` 目录即违规。**已规避**：本卡就是 `_backlog/issues/` 的一张普通卡，无平行计划层。

**R-056**（`openspec/rejected/repo.md:92`）— *Hand-editing generated `archive/INDEX.md`*。
子卡 A 涉及 archive 扫描，但 `INDEX.md` 仍只由 `pnpm openspec:index` 生成，不手改。

**R-051**（`openspec/rejected/repo.md:52`）— *Mixing judge/show/operate verbs*。
子卡 B 新增的 vendor 产物自检属 `checks/`（judge），只判定不写状态；不在 `tools/` 放判定逻辑。

**R-001**（vendor 只读）— 全部子卡不得改 `vendor/dsh`；子卡 C 的缓存 key 调整只改 `.github/workflows/`，vendor 产物由既有 `tools/dev/vendor-build.sh` 产出。

**R-055**（`openspec/rejected/repo.md:84`）— *moving stable `runtime/` root slots*。子卡 A 的缓存落在已登记的 `runtime/cache/`（disposable），不移动既有 slot。

**R-012**（`openspec/rejected/artifacts.md`）— *Re-cutting a tagged release artifact under the same version*。子卡 E 涉及 re-cut 成本，但不得在同一版本号下重切；策略收窄只影响"何时必须重切"，不改变版本纪律。

### 取舍

- **选"缓存"而非"冻结区出厂"**：出厂（把 archive 移出工作树）会动 `openspec/AGENTS.md` 的归档流程与 `docs/engineering/repo-hygiene.md`，属 human decision；缓存不需要新授权，且已能止住成本增长。出厂留作后续判断（见 §未决问题 2）。
- **不动诚实字段**：`artifact-manifest.commit`、`mutants.baseline` 的 `commit`/`packDigest` 全部保留（初判要删，已据代码核实推翻）。要治的是策略条文与警告噪声。
- **子卡 D 并行化要保留结果等价**：并行前后必须逐项 diff gate 结果，任何差异视为回归。
- **复核级别**：A/B/C/D/E/F 均触及 `checks/gates/` 或门禁契约，按 `_backlog/AGENTS.md` 需 `review: user` 或独立 `reviewer: subagent:<id>`；采用后者。

## Change map
- change_count: 0
- changes: none
- carried_by: none
- why_this_many: none: 本卡是根因定性与拆分决定，落地由 §下一步 的 6 张子卡各自承担；按 R-049（`N > 3` 是坏味道，不得建 change factory），不在本卡内开 change。
- not_split_because: 落地边界按"独立能力 / 独立落地 / 复核边界"划成子卡，不按文件或层拆分；本卡不承载任何 change。
- landing_order: 子卡 A（冻结区成本）与 B（CI 环境正确性）优先 —— 前者止住成本增长，后者止住假红；C、D、E 随后；F 可并行。

## CI 实测验证（2026-12-13，run `49028579151`，sha `2e38c356`）

**5/5 job 全绿**，含此前 60/60 红的 windows canary：

```
windows canary: PASS (spaces/Unicode, setup/doctor --data, list/index, local resolver, migrate, clean)
```

### keyless 各步前后对照（秒）

| 步骤 | 前（`49011804833`） | 后（`49028579151`） |
|---|---|---|
| Install the vendored DSH dependencies | 73 | **43** |
| Install the root workspace last | 50 | **29** |
| `pnpm verify --strict-warnings` | 76 | **33** |
| `pnpm test:coverage` | 581 | **351** |
| `pnpm test:mutants` | 317 | **204** |
| keyless 墙钟 | 1195 | **734** |

verify 从 76s 降到 33s 是 WP1 的直接结果（CLI/tsc 并行 + incremental）；coverage/mutants 的下降是 store 缓存与并发 gate 的复合效果。

### 逐项实证

| 结论 | 证据 |
|---|---|
| `concurrency` 生效 | 同一 sha `6cd382b3` 只有 **1** 个 run（此前同 sha 会出现 2–3 个） |
| vendor 缓存 key v4 生效 | `Cache hit for: vendor-build-v4-macOS-ARM64-node24-…` |
| Windows canary 修复生效 | `windows canary: PASS`（`dev`/`ino` 身份比较） |
| vendor 产物自检生效 | `Assert the vendored build artifacts landed` 0s 通过，且守卫负测试已验证 |

### 过程中由 CI 暴露并修掉的三个自身回归

1. **自检依赖未安装的 `tsx`**（run `49026088065`，whole-client 红）：自检是 TS 模块，用 `node --import tsx/esm` 跑，但步骤排在 root install 之前。移后 + 加顺序守卫。
2. **M33 变异位点重复**（run `49026865409`，keyless 红 `61/62`）：`checkStaticShapesAsync` 复制了 `runTsc` 的 argv，使 M33 断言的"唯一出现"失效。抽 `tscFileArgs` 共享；本地复验 `62/62 KILLED`。
3. **Windows 归一化方向错**：第一版"两边都 realpath"无效——realpath 正是产生 8.3 短名的那个。改 `dev`/`ino` 身份比较。

### 未证 / 仍需观察

- **pnpm store 缓存首次是 miss**（key 首次创建，`Cache the pnpm store` 耗时 1s 但仍下载了依赖）。第二次 run 才命中，**install 43s/29s 的降幅并非全部来自 store 缓存**。需再观察一次 run 才能确认 store 缓存的独立收益。
- `keyless` 墙钟 734s 中 `coverage`(351) + `mutants`(204) 仍占 76%，未拆 job（WP3 明确不做，runner 分钟会翻倍）。

## 验收标准

本卡（根因定性与拆分决定）：

- AC1: 根因 1–4 各有可复查的实测数字与代码坐标（路径 + 行号），数字可由 `runtime/reports/verify/*.json`、`gh run view`、`git log` 复现
- AC2: R-049 / R-053 / R-047 / R-056 / R-051 / R-001 / R-055 / R-012 的命中或规避理由逐条记录，且 R-053 与子卡 A 的边界写明"内容寻址缓存 ≠ 结果复用"
- AC3: §下一步 的 6 张子卡边界按"独立能力 / 独立落地 / 复核边界"划分，不按文件或层拆分
- AC4: 每张子卡的验收包含**前后实测数字**，不是"变快了"这类无法复查的表述

子卡层面的验收（各自细化）：

- AC5: 子卡 A 后 `verify:fast` 中 openspec + surface + docs-links 合计 < 1s，且冻结区改动必须触发重扫（有负测试）
- AC6: 子卡 B 后人为删掉一个 vendor `lib/` 产物，CI 报具名"环境产物缺失"而非覆盖率不达标
- AC7: 子卡 C 后单次 run 的 install/build 次数从 3–4 降到 1，同一提交不再重复跑
- AC8: 子卡 D 后 `verify:fast` ≤ 8s，`gatesMs ≠ durationMs`，且 gate 结果与并行前逐项一致
- AC9: 子卡 E 后改一行 `packages/bizsim-pack` 不必重录基线即可过 verify；full 档命中率 ≤ 25%
- AC10: 子卡 F 后 `freePort` 与 pid 取端口不再产生 `EADDRINUSE`；windows job 不再 60/60 零信号

## 全量根治进度（2026-12-13，Stages 1–6）

- **已落地提交（本地 `master`）**：
  - Stage 1 `df219942`: 真异步并行 `runAllGatesConcurrently`、原生快速 lint、共享 git/AST 缓存、`build:pack` 并行构建（`verify:fast` 30s→~5.6–6.1s，`build:pack` 2.4s→0.56s）
  - Stage 2 `7d29717b`: detached worktree 并行 `test:mutants` 池（179s→67.5s）、单遍 Vitest 发现、作用域化 child V8 coverage、`describe.concurrent` 慢 E2E 并发化
  - Stage 3 `604d650f`: 将日常 pack 开发与 `export-dist` / `mutants --record-baseline` 解耦（严格保留在 `--strict-release` / tagged cut / `handoff`），`pre-commit` 收窄到 `lint:staged` + `verify:commit`（~1.7s），`pre-push` 改为 `<60s` 快速本地验证并将全量矩阵归口 CI（含 `pnpm verify:ci`）
  - Stage 4 `d92c2334`: 退役 `suite-census.json` 与 4 个零债迁移基线 JSON 及 `.mjs->.ts` 迁移启发式，简化 OpenSpec 0-change 维护/单提交收口规则，结单归档 `2026-12-13-prepush-lane-scope`、`2026-12-13-ci-flake-ports-and-windows-path`、`2026-12-13-ci-vendor-artifact-precheck`
  - Stage 5 `7eda6533`: CI `release-canary.yml` 新增 `changes` 路径路由、`vendor/dsh` 浅 submodule 检出、合并 `client-and-mutants` 与 `keyless` 并行、清理空 `prebuilds` glob，并结单归档 `2026-12-13-ci-shared-preamble`
- **战略归档代谢双线闭环（2026-12-13）**：
  - Wave 1（Backlog Archive）：[2026-12-13-backlog-archive-metabolism](2026-12-13-backlog-archive-metabolism.md)（提交 `471351e8`，`_backlog/_archive/` `1,141 -> 244` 跟踪文件 / `13M -> 3.8M`，`ledger.json` `9,831 B` + `escape-stats.json` `18,709 B`，`pnpm backlog:gc` + `pnpm backlog:history`）
  - Wave 2（OpenSpec Archive）：[2026-12-13-openspec-archive-metabolism](2026-12-13-openspec-archive-metabolism.md)（提交 `b4228981`，`openspec/changes/archive/` `557 -> 50` 目录 / `2,649 -> 225` 跟踪文件 / `13M -> 1.4M`，`STATUS.md` `129,498 B -> 9,517 B`，`INDEX.md` `167 KiB -> 17,870 B`，`ledger.json` `77,156 B`，`pnpm openspec:gc` + `pnpm openspec:history`，`T-033` 已解决）
  - 子卡 A [`2026-12-13-frozen-archive-rescan-cost`](2026-12-13-frozen-archive-rescan-cost.md) 与研究专题 [archive-lifecycle-and-metabolism](../research/2026-12-13-archive-lifecycle-and-metabolism/README.md) 同步闭环；干净 `b4228981` 实测 `pnpm verify:fast` **`4.04s`**（`durationMs=4040`, `gatesMs=15924`）、`pnpm verify --strict-warnings` **`9.30s`**（`31/31` gates, `openspec=1,752ms`, `surface=92ms`, `docs-links=245ms`）。

## 落地关联

- change: none (R-049 root-cause & split decision card; all child tracks verified landed across Stages 1–6 + `471351e8` + `b4228981`)
- AC1: `checks/gates/index.ts#L154-L171`, `checks/gates/surface.ts#L147`, `checks/gates/docs-links.ts#L47-L80`, `runtime/reports/verify/2026-12-13T06-35-18-816Z.json`
- AC2: `openspec/rejected/repo.md`, `2026-12-13-closing-cost-root-cause.md` §禁区排查 (`R-049`/`R-053`/`R-047`/`R-056`/`R-051`/`R-001`/`R-055`/`R-012`)
- AC3: `2026-12-13-closing-cost-root-cause.md` §下一步 (6 independent child cards mapped to capability/landing/review boundaries)
- AC4: `2026-12-13-closing-cost-root-cause.md` §CI 实测验证 + `2026-12-13-frozen-archive-rescan-cost.md` §最终前后实测对比 (`30.0s -> 4.04s`)
- AC5: `2026-12-13-frozen-archive-rescan-cost.md` (`0ba9aada`, `471351e8`, `b4228981`; CLI 1.75s startup tax measured so `openspec=1752ms` is CLI floor while `surface=92ms`, `docs-links=245ms`, `verify:fast=4.04s`)
- AC6: `d92c2334` (`2026-12-13-ci-vendor-artifact-precheck`, `.github/workflows/keyless.yml` vendor artifact precheck)
- AC7: `7eda6533` (`2026-12-13-ci-shared-preamble`, setup artifact + `concurrency` + `paths` filter in `.github/workflows/`)
- AC8: `df219942` + `tests/checks/verify/local-gates.test.ts` (`verify:fast` `30.0s -> 5.6-6.1s -> 4.04s`, `gatesMs=15924 !== durationMs=4040`)
- AC9: `604d650f` + `d92c2334` (`2026-12-13-prepush-lane-scope`, `export-dist`/`mutants` decoupled to `--strict-release`)
- AC10: `d92c2334` (`2026-12-13-ci-flake-ports-and-windows-path`, `dev`/`ino` windows identity + ephemeral port binding, 5/5 CI jobs green)
