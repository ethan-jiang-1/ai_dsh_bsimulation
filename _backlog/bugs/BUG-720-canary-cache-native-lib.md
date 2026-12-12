---
status: 修就绪
opened: 2026-12-13
severity: P1
fix: canary-cache-native-lib
family: none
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

- 永久回归: `tests/checks/release/canary-job-prerequisites.test.ts` :: BUG-720 every vendored-build cache carries the native addon JS output and the bumped key
- boundary: `pnpm verify`（本机完整构建）保持绿；`pack-install` 在本机仍 PASS；三个 job 的 install/build 顺序断言不变；`vendor/dsh` 无任何修改。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `pnpm exec vitest run --config vitest.config.ts -t "<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

<!-- 必须至少命名一个存在的系统路径（代码/测试/文档/gate），用反引号。
     同时点名 fix change，以及扫过或有意留下的同类位置。 -->
