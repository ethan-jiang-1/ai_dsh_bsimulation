---
status: 已修
opened: 2026-12-13
severity: P1
fix: canary-cache-native-lib
family: none
review: agent
reviewed: 2026-12-13
reviewer: subagent:reviewer
review_note: 独立复核 PASS (subagent:reviewer, aff2b0a2; nits closed in f4770e7e)。修复: 三个缓存块补 native/system/packages/*/lib，key v2->v3；守卫测试锁路径与 key。backlog:prove-red BUG-720 RED -> GREEN；本机 verify 31 gates、test 2743 pass；远端 run 49006087748 与 49009171590（一次 flake 重跑后）keyless success；windows 可选非阻塞仍红 (T-019)。
---

# BUG-720: canary-cache-native-lib

## 症状

`release-canary` 的 `keyless` job 在干净 checkout 上 `pnpm verify --strict-warnings` 恒红，唯一红项是 `pack-install`：

```
session-persistence-jsonl (...): failed to import: Error [ERR_MODULE_NOT_FOUND]:
Cannot find module '.../vendor/dsh/packages/session/session-persistence-jsonl/node_modules/@deepseek-ai/node-addon-system/lib/flock.js'
sandbox (...): failed to import: ... node-addon-system/lib/index.js
```

随后 `workspace`/`session-controller`/`schedule`/`workspace-controller`/`ui-deliverables` 以 `pending (waiting for service: sessionPersistence|workspaceRegistry)` 级联。同一 commit 在本机（vendor 已完整构建）`pnpm verify` 的 `pack-install` 通过，跨过的边界是 CI 的 vendored-build 缓存命中。

## 根因

`actions/cache` 的三个 vendored-build 缓存块只收集 `native/system/prebuilds` 与 `native/system/packages/*/bin`，**没有收集 `native/system/packages/*/lib`**。`@deepseek-ai/node-addon-system` 是指向 `native/system/packages/entry` 的 workspace 链接；它的 JS 入口（`lib/index.js`、`lib/flock.js`）是 `build:artifacts` 的 tsc 产物，缓存命中时 `Build vendored DSH artifacts` 被跳过，`packages/entry/lib` 永远不存在，于是 `session-persistence-jsonl` 与 `sandbox-local` 导入失败，`sessionPersistence`/`workspaceRegistry` 两个服务不注册，boot 以 pending 级联。

边界：不改 `vendor/dsh` 内容；非缓存命中（本机/新 key）的完整构建不受影响；`packages/*/*/lib` 与 `apps/*/lib` 的既有缓存项不动。证伪观察：在任何命中旧 key 的 runner 上 boot 都会复现 `node-addon-system/lib` 缺失；加上该路径并换 key 后同一 commit 的 `keyless` 通过。

## 复现

- CI：run `49005021229`，job `keyless (macos-latest)` = `150730453714`，`pnpm verify --strict-warnings` 在 `pack-install` 红（缓存命中，`Build vendored DSH artifacts` 被 skip）。
- 本机对照：`DSH_BIN=<wrapper> node --import tsx/esm checks/release/profile-smoke.ts` 通过（vendor 完整构建存在 `native/system/packages/entry/lib/flock.js`）。
- 不能在本机直接编辑 `vendor/dsh` 删除该 lib 来复现（R-001）；回归测试改为对工作流缓存块做确定性断言。

## 本该红的检查

`tests/checks/release/canary-job-prerequisites.test.ts` 已经断言 vendored install/build 的顺序与缓存 key 版本，但**没有断言缓存块覆盖 native addon 的 JS 产物**；`tools/dev/vendor-build.sh` 的入口产物断言只在真正执行构建时运行，缓存命中时整段被跳过，所以没有检查面看见"恢复出的构建不完整"。

## 修复编组

- 编组: solo
- 共同契约: 缓存键代表一次完整 vendored build；恢复出的树必须能加载每个 workspace 包的 manifest 入口
- 同组: none
- 不并组: BUG-718（缓存漏 native 二进制，已修）/ BUG-719（host binary 与 git identity）是不同的缓存面与消费者

## 修好判据

- 永久回归: `tests/checks/release/canary-job-prerequisites.test.ts` :: BUG-720: every vendored-build cache carries the native addon JS output
- boundary: `pnpm verify`（本机完整构建）保持绿；`pack-install` 在本机仍 PASS；三个 job 的 install/build 顺序断言不变；`vendor/dsh` 无任何修改。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts --project node tests/checks/release/canary-job-prerequisites.test.ts` -> 2 failed / 6 passed（缓存块缺 `native/system/packages/*/lib`、key 仍是 v2）
- 后绿: 同一命令 -> 8 passed
- 变异: `pnpm backlog:prove-red BUG-720-canary-cache-native-lib`（反向补丁见下）

```diff
diff --git b/.github/workflows/release-canary.yml a/.github/workflows/release-canary.yml
index b7195c66..f0e363a2 100644
--- b/.github/workflows/release-canary.yml
+++ a/.github/workflows/release-canary.yml
@@ -37,8 +37,7 @@ jobs:
             vendor/dsh/apps/web/dist
             vendor/dsh/native/system/prebuilds
             vendor/dsh/native/system/packages/*/bin
-            vendor/dsh/native/system/packages/*/lib
-          key: vendor-build-v3-${{ runner.os }}-${{ hashFiles('vendor/MANIFEST.json', 'tools/dev/vendor-build.sh', 'pnpm-lock.yaml') }}
+          key: vendor-build-v2-${{ runner.os }}-${{ hashFiles('vendor/MANIFEST.json', 'tools/dev/vendor-build.sh', 'pnpm-lock.yaml') }}
       - name: Build vendored DSH artifacts
         if: steps.vendor-build-cache.outputs.cache-hit != 'true'
         run: bash tools/dev/vendor-build.sh
@@ -104,8 +103,7 @@ jobs:
             vendor/dsh/apps/web/dist
             vendor/dsh/native/system/prebuilds
             vendor/dsh/native/system/packages/*/bin
-            vendor/dsh/native/system/packages/*/lib
-          key: vendor-build-v3-${{ runner.os }}-${{ hashFiles('vendor/MANIFEST.json', 'tools/dev/vendor-build.sh', 'pnpm-lock.yaml') }}
+          key: vendor-build-v2-${{ runner.os }}-${{ hashFiles('vendor/MANIFEST.json', 'tools/dev/vendor-build.sh', 'pnpm-lock.yaml') }}
       - name: Build vendored DSH artifacts
         if: steps.vendor-build-cache.outputs.cache-hit != 'true'
         run: bash tools/dev/vendor-build.sh
@@ -147,8 +145,7 @@ jobs:
             vendor/dsh/apps/web/dist
             vendor/dsh/native/system/prebuilds
             vendor/dsh/native/system/packages/*/bin
-            vendor/dsh/native/system/packages/*/lib
-          key: vendor-build-v3-${{ runner.os }}-${{ hashFiles('vendor/MANIFEST.json', 'tools/dev/vendor-build.sh', 'pnpm-lock.yaml') }}
+          key: vendor-build-v2-${{ runner.os }}-${{ hashFiles('vendor/MANIFEST.json', 'tools/dev/vendor-build.sh', 'pnpm-lock.yaml') }}
       - name: Build vendored DSH artifacts
         if: steps.vendor-build-cache.outputs.cache-hit != 'true'
         run: bash tools/dev/vendor-build.sh
```

## 修复关联

- 系统路径: `.github/workflows/release-canary.yml`（三个缓存块）、`tests/checks/release/canary-job-prerequisites.test.ts`（BUG-720 守卫）、`checks/test/suite-census.json`（suite 计数 9→10）、`checks/release/profile-smoke.ts`（诊断，`b685a23b`）
- fix change: `canary-cache-native-lib`
- 扫过同类位置: `vendor/dsh/native/system/packages/*/lib`（entry 与平台包）；`native/system/lib` 不存在，故不缓存；`vendor/dsh/packages/*/*/lib`、`apps/*/lib`、`native/system/prebuilds`、`packages/*/bin` 原有项保留
