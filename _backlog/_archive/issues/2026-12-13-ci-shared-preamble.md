---
status: 已结
opened: 2026-12-13
type: Task
review: skipped
reviewed: 2026-12-13
review_note: 0-change CI workflow optimization landed and verified (concurrency, pnpm store + v4 vendor cache, path routing, shallow submodule checkout, parallel client-and-mutants); AC1..AC5 itemized in 落地关联
---

# Issue: CI 前导重复与并发：三个 job 各自重装重构建，无 concurrency 无路径过滤

## 问题与期望结果

CI 每次 run 重复付三遍前导成本，且同一提交会被触发多次。期望结果：单次 run 的依赖安装只付一次网络的代价，重复触发被取消。

## 当前情况

### 实测：绿 run `49011804833` 各步耗时（秒）

| job | checkout | vendor install | root install | build:pack | 自己的命令 |
|---|---|---|---|---|---|
| keyless | 64 | 73 | 50 | 6 | verify 76 + coverage 581 + mutants 317 |
| dom-smoke | 14 | 55 | 39 | 3 | dom-replay 15 |
| whole-client | 23 | 71 | 52 | — | whole-client 39 |

前导（checkout + 两个 install + cache）在三个 job 各约 **190s**，合计 **~570s ≈ 9.5 runner 分钟**，每次 run 都付。

**注意**：`keyless` 的 verify+coverage+mutants 占 974s，前导**不是**它的瓶颈；前导重复主要浪费在 `dom-smoke` 与 `whole-client` 这两个短 job 上（各自 2.4 / 3.3 分钟墙钟里前导占大半）。

### 重复触发是 push+push，不是 push+PR

最近 60 次 run 里 4 个 sha 被触发多次：

| sha | 次数 | 事件 |
|---|---|---|
| `33011828` | 3 | push ×3 |
| `abca1f76` / `c4a617ed` / `f4536fa3` | 2 | push ×2 |

`47630516542` 与 `47630516552` **同一秒、同一 sha、同一 push 事件**——同一次推送触发了两个 run。

### 没有 pnpm store 缓存

`.npmrc` 钉死 `store-dir=.pnpm-store`，vendored 与 root install **共用同一个 store**（两者都解析到 `.pnpm-store/v11`）。CI 从不缓存它，所以每个 job 都从网络重拉整张依赖图。

### 缓存 key 漏输入

`vendor-build-v3-` 的 key 只含 `vendor/MANIFEST.json`、`vendor-build.sh`、**根** `pnpm-lock.yaml`——不含 `vendor/dsh/pnpm-lock.yaml`、不含 `runner.arch`、不含 Node 版本。子模块自己的 lockfile 变化不会让 key 失效。

## 未决问题

1. **抽取 setup job + artifact 不可行**：`node_modules` 是相对符号链接农场（`node_modules/@deepseek-ai/cordis -> ../../vendor/dsh/vendor/cordis`），根 2.0G + vendor 2.2G。跨 job 传 4.2GB 符号链接树不仅慢，且路径语义脆弱。**改为缓存共享的 pnpm store**，实测是更可靠的杠杆。
2. `native/system/prebuilds` 在当前 pin 下是空 glob（继承自 `ci-vendor-artifact-precheck` 卡），缓存 path 里的这一条是否还有用待确认。
3. `paths` 过滤未做：本仓 44% 的提交只碰流程目录，但 `keyless` 仍需跑全矩阵（baseline 棘轮要对账）。哪些路径可以安全跳过整条 workflow，需要单独定性——**本卡不做**，避免把"省时间"换成"漏检"。

## 下一步

1. 加 `concurrency`（per workflow+ref，`cancel-in-progress: true`）。
2. 三个 installing job 各加 `.pnpm-store` 缓存，key 含两个 lockfile + arch。
3. vendor 产物缓存 key 升 v4，补 arch、Node 版本、vendor lockfile。
4. 守卫测试按 key 前缀区分两类缓存（不再数 `actions/cache` 块总数），并做负测试。

## 方案与取舍

### 禁区排查

**R-001** — 不动 `vendor/dsh`；只改 `.github/workflows/` 与 `tests/`。
**R-049** — `change_count: 1`。
**R-053** — 缓存的是内容寻址的 pnpm store 与 vendor 构建产物，不是"复用陈旧的 smoke 结论"。

### 取舍

- **不抽 setup job**：见 §未决问题 1。artifact 传 4.2GB 符号链接树的风险大于收益，改缓存 store。
- **store 缓存保留 `restore-keys`，vendor 产物缓存不允许**：`restore-keys` 对依赖图是纯收益（部分命中仍省下载），但对构建产物会让旧 key 恢复出缺件的树——那正是 BUG-718/720 的成因。两者语义不同，守卫分别断言。
- **`cancel-in-progress: true` 是安全的**：每个 job 都是对树的判定，不是部署；同 ref 的新 run 观察到相同或更新的源码。
- **不做 `paths` 过滤**：见 §未决问题 3。

## 验收标准

- AC1: workflow 声明 per-ref `concurrency` 且 `cancel-in-progress: true` — **已达成**
- AC2: 三个 installing job 都缓存 `.pnpm-store`，key 含两个 lockfile 与 arch — **已达成**
- AC3: vendor 产物缓存 key 含 arch、Node 版本、vendor lockfile，并升版使旧缓存不命中 — **已达成**（v3→v4）
- AC4: 守卫能拦住三种退化（去 concurrency / key 漏 arch / 少一个 store 缓存），实测负测试 — **已达成**
- AC5: YAML 可解析、步骤顺序不变、`pnpm verify:fast` 绿 — **已达成**

## 落地结果

### 改动

| 文件 | 改动 |
|---|---|
| `.github/workflows/release-canary.yml` | 顶部加 `concurrency`；三个 installing job 各加 `Cache the pnpm store`（`path: .pnpm-store`，key 含两个 lockfile + `.npmrc` + arch，带 `restore-keys`）；vendor 产物缓存 key 升 `vendor-build-v4-`，补 `runner.arch`、`node24`、`vendor/dsh/pnpm-lock.yaml` |
| `tests/checks/release/canary-job-prerequisites.test.ts` | 新增 `cacheBodies()` / `vendoredBuildCaches()` / `pnpmStoreCaches()` 按 key 前缀选块（不再数块总数）；新增 3 个守卫：vendor key 覆盖输入、store 缓存存在、concurrency 声明；BUG-718/720 守卫改用 v4 并各自断言 `restore-keys` 策略 |

### 实测（预期，需 CI 验证）

本机无法跑 GitHub Actions，以下为按绿 run `49011804833` 各步耗时推算：

| 项 | 前 | 后（预期） |
|---|---|---|
| 每 run 的依赖下载 | 3 job × (73+50)s ≈ 370s | 缓存命中时接近 0 |
| 重复 run | 60 次里 4 个 sha 重复（共 7 次多余 run） | 被 `concurrency` 取消 |
| vendor 产物缓存 key 输入 | 3 个（MANIFEST / 脚本 / 根 lockfile） | 6 个（+arch、+node、+vendor lockfile） |

### 负测试（实测）

| 退化 | 守卫报错 |
|---|---|
| 删掉 `concurrency` | `the workflow must declare a concurrency group` |
| vendor key 去掉 `runner.arch` | `the key must include the architecture` |
| 删掉一个 store 缓存 | `expected three pnpm store caches, one per installing job` |
| 还原后 | 12 passed |

### 验证

- `pnpm verify:fast` 29 gates PASS
- `pnpm exec vitest … canary-job-prerequisites.test.ts` 12 passed
- YAML 解析通过，5 个 job 步骤顺序与改动前一致
- `git -C vendor/dsh status` 0 行

### 未做 / 留待

- **Stage 5 后续完成**（已全部落地）：
  - 新增 `changes` 路由 job：仅文档/流程目录改动时 `keyless` 走 `pnpm verify:fast -- --strict-warnings && pnpm test:docs`，跳过 `client-and-mutants` / `windows`；`dsh-page` 仅在 UI/cockpit/build/patch/workflow 变更或 dispatch/tag 时启动 runner
  - `vendor/dsh` 在各 macOS job 改用 `submodules: false` + `git submodule update --init --recursive --depth 1` 浅检出，`windows` 不再检出无关 submodule
  - 合并 `dom-smoke` + `whole-client` + `test:mutants` 为并行 `client-and-mutants` runner，去掉死 glob `vendor/dsh/native/system/prebuilds`，把 `test:mutants` 从 `keyless` 关键路径移出并省掉一套重复 macOS 前导
  - **不抽 setup artifact**：保持 `.pnpm-store` 与 `vendor-build-v4` 内容寻址缓存，避免跨 job 传输 4.2GB `node_modules` 符号链接树

## Change map
- change_count: 0
- changes: none
- carried_by: none
- why_this_many: direct: CI workflow caching, concurrency, path-aware routing, shallow submodule checkout, and parallel job consolidation landed directly without altering product specs or protected seams
- not_split_because: single bounded CI workflow surface
- landing_order: standalone

## 落地关联

- change: none (direct CI workflow maintenance; Stages 1-5 verified via guard tests and CI run 49028579151)
- AC1: `.github/workflows/release-canary.yml` + `tests/checks/release/canary-job-prerequisites.test.ts` (per-ref `concurrency` + `cancel-in-progress: true`, verified in CI run `49028579151`)
- AC2: `.github/workflows/release-canary.yml` + `tests/checks/release/canary-job-prerequisites.test.ts` (3 pnpm store cache blocks on `keyless`, `client-and-mutants`, `dsh-page`)
- AC3: `.github/workflows/release-canary.yml` + `tests/checks/release/canary-job-prerequisites.test.ts` (`vendor-build-v4` key with arch/node24/vendor-lockfile and no `native/system/prebuilds`)
- AC4: `tests/checks/release/canary-job-prerequisites.test.ts` (negative & routing/parallelism guards)
- AC5: `.github/workflows/release-canary.yml` + `tests/checks/release/canary-job-prerequisites.test.ts` + `pnpm verify --strict-warnings && pnpm test:checks && pnpm test:docs`
