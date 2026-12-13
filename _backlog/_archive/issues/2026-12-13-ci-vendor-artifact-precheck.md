---
status: 已结
opened: 2026-12-13
type: Task
review: skipped
reviewed: 2026-12-13
review_note: 0-change CI precheck landed and verified (CI run 49028579151 PASS); AC1..AC6 itemized in 落地关联
---

# Issue: CI 环境前置断言：vendor 产物缺失被报成覆盖率塌陷

## 问题与期望结果

CI 的 `keyless` job 从 `actions/cache` 恢复 vendor 构建产物。缓存 path 是一份**手写的 glob 清单**，没有任何步骤校验恢复出来的树是否完整。清单一旦漂移，缓存命中就恢复出一棵缺件的树，job 在很远的地方失败。

期望结果：环境缺件在消费产物之前被具名报出，**不再伪装成质量回归**。

## 当前情况

### 症状：一个环境问题被报成覆盖率不达标

run `48720831164` 的 `keyless` 失败信息：

```
test: combined line coverage 7.00% is below 90% (765/10934)
test: combined branch coverage 3.43% is below 80% (398/11600)
test: combined function coverage 5.92% is below 90% (90/1521)
```

7% 不是回归：产物缺失让 suite 大面积崩溃，覆盖率根本没被收集。阈值硬编码在 `checks/test/run.ts:32` 并在 `:353-362` 判定，于是一个环境故障被报成质量结论。

### 同一个根因连红两次

| 事故 | 缺的文件 | 症状 |
|---|---|---|
| BUG-718 | `native/system/packages/darwin-arm64/bin/system.node` | `Cannot find module …/bin/system.node` |
| BUG-720 | `native/system/packages/entry/lib/flock.js` | `Cannot find module …/node-addon-system/lib/flock.js`，级联成 `sessionPersistence` pending |

两次都是"给手写清单补一条 path"，所以清单还能再漂移。

### `vendor-build.sh` 自己的断言覆盖不到 BUG-720

`tools/dev/vendor-build.sh:56-92` 的落地断言有两处盲区，正好放过 `flock.js`：

1. 只 walk `packages`、`apps`、`vendor`（`:84`）——**不含 `native`**
2. 只解析 `main` / `exports["."]`（`:75`）——而 `@deepseek-ai/node-addon-system` 两者都没有，它只有子路径导出 `./flock`、`./landlock-run`

## 未决问题

1. 平台二进制包在 CI 上是**逐平台构建**的：本机只有 `darwin-arm64` 的 `system.node`。自检必须按 `os`/`cpu` 过滤，否则另外三个平台包会永久假红（已实现，见 §落地结果）。
2. `native/system/prebuilds` 在当前 pin 下匹配 0 个目录（空 glob），缓存 path 里的这一条是否还有用，需在 CI 前导去重卡里一并确认。

## 下一步

1. 写 `checks/release/vendor-artifacts.ts`：walk vendored 树的全部 workspace 包，断言每个声明的 `lib/`/`bin/` 入口落地。
2. 用两个真实事故文件做负测试（`flock.js`、`system.node`）。
3. 在三个消费 vendor 产物的 job 里，把自检放在 cache/build 之后、消费命令之前；**不得**加 `if:` 条件——缓存命中正是它存在的理由。
4. 给 `canary-job-prerequisites.test.ts` 加守卫，并做负测试证明删掉一步会红。

## 方案与取舍

### 禁区排查

**R-051**（`openspec/rejected/repo.md:52`）— *Mixing judge/show/operate verbs*。新模块在 `checks/release/`（judge），只判定不写状态。

**R-001** — 不动 `vendor/dsh`；自检只读它的 manifest 与产物是否存在。

**R-053**（`openspec/rejected/repo.md:68`）— 自检**不是**"复用陈旧 smoke 报告"：它每次都实扫当前树，不缓存任何结论。

**R-049**（`openspec/rejected/repo.md:36`）— `change_count: 1`，不按文件拆。

### 取舍

- **不靠"再补一条 cache path"修**：那正是两次事故的做法，第三次还会漂移。改为**恢复后必须自检**。
- **自检不条件化**：若写成 `if: cache-hit != 'true'` 就恰好漏掉它要防的场景。
- **不扩大到产品包**：只扫 `vendor/dsh` 的 workspace 包；本仓自己的 `packages/bizsim-pack` 由 `pack`/`pack-artifact` 门禁负责。
- **排除通配符导出**（`"./lib/*": "./lib/*"`）：它不指名任何单个文件，无法断言存在性。

## 验收标准

- AC1: 基线树 PASS，且断言数 > 0（空扫描算失败） — **已达成**（708 entries）
- AC2: 删掉 BUG-720 的 `flock.js` → FAIL 并指名该文件 — **已达成**
- AC3: 删掉 BUG-718 的 `system.node` → FAIL 并指名该包 — **已达成**
- AC4: 报错文案明确说"环境缺口，不是代码回归" — **已达成**
- AC5: 三个 job 都在消费前自检，且无 `if:` 条件；守卫测试能在删掉时变红 — **已达成**（负测试实测）
- AC6: 不新增顶层目录、不动 `vendor/dsh`、`git status` 干净 — **已达成**

## 落地结果

### 改动

| 文件 | 改动 |
|---|---|
| `checks/release/vendor-artifacts.ts` | 新增。walk `packages`/`apps`/`vendor`/**`native`** 四个根；断言三类入口：`main`/`exports["."]`、子路径 `exports`（含 `{types, default}` 形状）、平台包的 `bin/*.node`；按 `os`/`cpu` 过滤平台包；排除通配符导出与 `./package.json` |
| `tests/checks/release/vendor-artifacts.test.ts` | 新增 9 个用例：真实树 PASS、三类入口解析、`./` 归一、通配符排除、平台识别与过滤、缺件具名、vendor 缺席、空扫描失败 |
| `.github/workflows/release-canary.yml` | 三个 job 各加一步 `Assert the vendored build artifacts landed`（cache/build 之后、消费命令之前，无条件） |
| `tests/checks/release/canary-job-prerequisites.test.ts` | 新增守卫：每个消费 vendor 产物的 job 都要有该步、位置正确、且无 `if:` 条件 |
| `tests/checks/README.md`、`checks/test/suite-census.json` | 登记新测试 |

### 实测

| 场景 | 结果 |
|---|---|
| 基线（构建完整的树） | `PASS (708 vendored entries present)` |
| 移除 `entry/lib/flock.js`（BUG-720） | `FAIL (1 of 708)`，指名 `[subpath] @deepseek-ai/node-addon-system (native/system/packages/entry -> lib/flock.js)` |
| 移除 `darwin-arm64/bin/system.node`（BUG-718） | `FAIL (1 of 708)`，指名 `[platform-binary] …darwin-arm64 -> bin/*.node` |
| 还原后 | `PASS (708)`，`git -C vendor/dsh status` 0 行 |
| 删掉 `keyless` 的自检步骤 | 守卫测试红：`keyless must assert the vendored build artifacts landed` |

### 过程中修掉的两个自身缺陷

1. **初版漏掉 BUG-720**：照抄 `vendor-build.sh` 的 walk roots（无 `native`）与入口解析（只看 `main`/`exports["."]`）——**这正是该脚本放过 BUG-720 的原因**。扩展后才发现。
2. **平台假红**：初版对四个平台包都断言，本机报 3 个假阳性；按 `os`/`cpu` 过滤后消除。
3. **`./` 前缀**：`"./lib/flock.js"` 被 `startsWith('lib/')` 判否；归一后断言面从 385 扩到 708，才真正覆盖到 `flock.js`。
4. **通配符假红**：`"./lib/*": "./lib/*"` 被当成字面路径，报 4 个假阳性；排除后消除。

### 验证

- `pnpm verify:fast` 29 gates PASS
- `pnpm test` 295 文件 / 2757 用例 PASS
- `git -C vendor/dsh status --short` 0 行（vendor 树未被触碰）

### 未做

`native/system/prebuilds` 的空 glob（§未决问题 2）留给 `2026-12-13-ci-shared-preamble` 卡在 Stage 5 workflow 优化中清理。

## Change map
- change_count: 0
- changes: none
- carried_by: none
- why_this_many: direct: CI vendored artifact precheck and workflow prerequisite guard landed directly without altering product specs or protected seams
- not_split_because: single bounded CI environment precheck surface
- landing_order: standalone

## 落地关联

- change: none (direct CI precheck maintenance; verified on CI run 49028579151)
- AC1: `checks/release/vendor-artifacts.ts` + `tests/checks/release/vendor-artifacts.test.ts` (`708` vendored entries PASS)
- AC2: `checks/release/vendor-artifacts.ts` + `tests/checks/release/vendor-artifacts.test.ts` (missing `entry/lib/flock.js` negative test)
- AC3: `checks/release/vendor-artifacts.ts` + `tests/checks/release/vendor-artifacts.test.ts` (missing `darwin-arm64/bin/system.node` negative test)
- AC4: `checks/release/vendor-artifacts.ts` (explicit environment-gap error formatting)
- AC5: `.github/workflows/release-canary.yml` + `tests/checks/release/canary-job-prerequisites.test.ts` (unconditional step guard across all 3 jobs; CI run `49028579151` PASS)
- AC6: `checks/gates/vendor.ts` + `checks/gates/root.ts` (`vendor/dsh` clean, no new top-level dir)
