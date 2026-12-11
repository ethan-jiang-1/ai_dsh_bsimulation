---
status: 已修
opened: 2026-12-11
severity: P1
fix: canary-native-cache
family: canary-executes-declared-gates
review: agent
reviewed: 2026-12-11
reviewer: subagent:cache-reviewer
review_note: backlog:prove-red BUG-718 RED then GREEN; 远端 run 48718939629 上 addon 报错消失、失败 22→7（剩余附 BUG-719）；独立评审 subagent:cache-reviewer PASS，nits 已修
---

# BUG-718: keyless 缓存命中时缺少原生 addon（22 个 CI-only 失败的主因）

## 症状

`keyless` job 的 `pnpm test:coverage` 在同一 commit 上：

- **本地（node 24.23.0，同一棵树）**：`284 file(s) / 2673 executed case(s)` 全绿，exit 0；
- **CI（macos-latest，node 24）**：`22 failed | 2651 passed (2673)`，随后
  `combined line coverage 8.52% is below 90% (932/10934)`、branch 4.44%、function 8.02%。

覆盖率崩塌是**失败的后果**（用例没跑到，模块没被加载），不是独立缺陷。

参照：<https://github.com/ethan-jiang-1/ai_dsh_bsimulation/actions/runs/48710475079>（keyless job）。

失败清单（CI 日志，按耗时分两类）：

修复后复跑（run 48718939629）：**22 failed → 7 failed**，`Cannot find module …/system.node` 消失。
即其中 15 条由本卡的 addon 缺失造成；剩余 7 条与覆盖率崩塌另立 BUG-719。

原清单（22 条）分两类：

**A. 60 秒超时（宿主/回放类 e2e，共 12 条）**：
`a different recorded tool-call lands a different world`、`breaking the replay mount goes red`、
`dsh-llm-mock-server (0.2.2): non-retryable auth_error fails loud on attempt 1 …`、
`dsh-llm-mock-server (0.2.2): real DSH host + BizSim pack recovers across …`、
`dsh-llm-replay (0.2.2 childFiles + paceMs): multi-role Lead -> analyst delegation …`、
`lead-bsim-init: replays keylessly`、`lead-short: replays keylessly`、
`llm-replay hang + readyFile barrier (0.2.2) …`、`the recorded turn replays through the real host …`、
`the workspace comparison is byte-sensitive`、`self-check reaches a verdict inside its budget`、
`runSelfCheck calibrates all 19 slices …`

**B. 快速失败（setup/生命周期类，共 10 条）**：
`a refused --create leaves the protected root untouched`、`an unreadable ambient DSH_HOME does not change the verdict`、
`dsh-tool-testkit executeToolFixture …`、`prove-red applies the reverse patch …`、
`setup refuses a duplicate Agent Teams layer`、`setup refuses a profile patch that already has the answerer`、
`setup refuses an existing profile that is not a web profile`、`setup rejects invalid profile, data, port, tarball, and dsh`、
`shutdown-drain (host-first)`、`shutdown-drain (loop-first)`

期望：CI 与本地同一 commit 得到同一结论。

## 根因

**已定位。** 症状是**原生 addon 缺失**，不是测试逻辑错：

```text
Error: Cannot find module '…/vendor/dsh/native/system/packages/darwin-arm64/bin/system.node'
```

**trigger**：`keyless`（及另外两个 job）的 `vendor-build` 缓存命中。

**mechanism**：缓存路径列表包含 `vendor/dsh/native/system/prebuilds`，但**不含** `vendor/dsh/native/system/packages/*/bin`；
后者是 vendored 子模块里被 gitignore 的构建产物（`native/system/.gitignore: packages/*/bin/`）。
缓存命中时 `Build vendored DSH artifacts` 被跳过，于是 `system.node` 从未落地；所有需要启动 vendored 宿主的用例
（回放、mock-server、self-check、setup/shutdown）随之失败：12 条 60 秒超时 + 10 条快速失败，覆盖率因模块未加载跌到 8.52%/14.55%。

**boundary**：`dom-smoke`/`whole-client` 不启动该宿主，故一直绿；本地树有该二进制（2026-12-06 构建），故本地全绿。

**falsifier**：把 `packages/*/bin` 加进缓存路径并给缓存键升版后，同 commit 的 `keyless` 应越过 `test:coverage`。

## 复现

CI 专属复现（本地不成立）：

1. 推送任一 commit 到 `fix/ci-canary-determinism`；
2. `keyless` job 走完 `pnpm verify --strict-warnings`；
3. `pnpm test:coverage` → 22 failed，覆盖率 8.52%。

本地对照（已实测）：`PATH=…/v24.23.0/bin pnpm test` → `284 passed / 2673 passed`。

## 本该红的检查

`可见性`（visibility）：CI 的 keyless 一个月没能跑完（先是被早期失败挡住，后来被取消），
所以「主套件在 CI 环境上是否绿」这条事实长期没有观测者；本地闸只证明本地树。

## 修复编组

- 编组: solo
- 共同契约: none: 尚未定位到机制
- 同组: none
- 不并组: BUG-714/715/716（已定位的三处接线缺陷）——它们已修复且被独立验证；本卡是修好接线后才暴露出来的下一层

## 修好判据

- 永久回归: `tests/checks/release/canary-job-prerequisites.test.ts :: BUG-718: the vendored build cache carries the native addon binary`
- boundary：三个 job 的缓存都要带上该路径；`dom-smoke`/`whole-client` 不启动宿主，行为不变；
  缓存键升到 v2，避免旧缓存继续命中。

## 红绿证据

- 先红: 旧工作流（缓存路径缺 `packages/*/bin`）-> `BUG-718` 用例红（`each of the three vendored-build caches must carry packages/*/bin`）
- 后绿: 同一命令 -> 4 passed
- 变异: `pnpm backlog:prove-red BUG-718-canary-keyless-ci-only-suite-failures`（反向补丁见下）

```diff
diff --git b/.github/workflows/release-canary.yml a/.github/workflows/release-canary.yml
index 8288bcf0..311758c9 100644
--- b/.github/workflows/release-canary.yml
+++ a/.github/workflows/release-canary.yml
@@ -36,8 +36,7 @@ jobs:
             vendor/dsh/apps/*/lib
             vendor/dsh/apps/web/dist
             vendor/dsh/native/system/prebuilds
-            vendor/dsh/native/system/packages/*/bin
-          key: vendor-build-v2-${{ runner.os }}-${{ hashFiles('vendor/MANIFEST.json', 'tools/dev/vendor-build.sh', 'pnpm-lock.yaml') }}
+          key: vendor-build-${{ runner.os }}-${{ hashFiles('vendor/MANIFEST.json', 'tools/dev/vendor-build.sh', 'pnpm-lock.yaml') }}
       - name: Build vendored DSH artifacts
         if: steps.vendor-build-cache.outputs.cache-hit != 'true'
         run: bash tools/dev/vendor-build.sh
@@ -84,8 +83,7 @@ jobs:
             vendor/dsh/apps/*/lib
             vendor/dsh/apps/web/dist
             vendor/dsh/native/system/prebuilds
-            vendor/dsh/native/system/packages/*/bin
-          key: vendor-build-v2-${{ runner.os }}-${{ hashFiles('vendor/MANIFEST.json', 'tools/dev/vendor-build.sh', 'pnpm-lock.yaml') }}
+          key: vendor-build-${{ runner.os }}-${{ hashFiles('vendor/MANIFEST.json', 'tools/dev/vendor-build.sh', 'pnpm-lock.yaml') }}
       - name: Build vendored DSH artifacts
         if: steps.vendor-build-cache.outputs.cache-hit != 'true'
         run: bash tools/dev/vendor-build.sh
@@ -126,8 +124,7 @@ jobs:
             vendor/dsh/apps/*/lib
             vendor/dsh/apps/web/dist
             vendor/dsh/native/system/prebuilds
-            vendor/dsh/native/system/packages/*/bin
-          key: vendor-build-v2-${{ runner.os }}-${{ hashFiles('vendor/MANIFEST.json', 'tools/dev/vendor-build.sh', 'pnpm-lock.yaml') }}
+          key: vendor-build-${{ runner.os }}-${{ hashFiles('vendor/MANIFEST.json', 'tools/dev/vendor-build.sh', 'pnpm-lock.yaml') }}
       - name: Build vendored DSH artifacts
         if: steps.vendor-build-cache.outputs.cache-hit != 'true'
         run: bash tools/dev/vendor-build.sh
```

## 修复关联

fix change `canary-native-cache`；系统路径 `.github/workflows/release-canary.yml`（三处缓存的 `path` 与 `key`）
与 `tests/checks/release/canary-job-prerequisites.test.ts`（`BUG-718` 用例）。扫过三个 job：`keyless`、`whole-client`、
`dom-smoke` 的缓存都需要该路径，已一起改。
