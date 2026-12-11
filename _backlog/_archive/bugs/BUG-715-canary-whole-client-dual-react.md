---
status: 已修
opened: 2026-12-11
severity: P1
fix: ci-canary-determinism
family: none
review: agent
reviewed: 2026-12-11
reviewer: subagent:ci-reviewer
review_note: backlog:prove-red BUG-715-canary-whole-client-dual-react RED then GREEN; whole-client 在 run 48708918179 转 success
---

# BUG-715: canary whole-client 在双份 React 下 hooks 失效

## 症状

契约：`pnpm test:client:whole` 是 [dev-loop.md](../../docs/engineering/dev-loop.md) 规定的 push 层证明之一
（`test:client:whole`），也是 `.github/workflows/release-canary.yml` 的 `whole-client` job 唯一命令；
它必须对同一棵树给出与本地一致的结果。

实际：CI run 48558368383 的 `whole-client assembly (no browser, no model)`（job 149193657079）失败：

```text
TypeError: Cannot read properties of null (reading 'useRef')
 ❯ useRef vendor/dsh/node_modules/.pnpm/react@18.3.1/node_modules/react/cjs/react.development.js:1630:21
 ❯ useSyncExternalStoreWithSelector .../use-sync-external-store/shim/with-selector.development.js:36:21
 ❯ useSelector vendor/dsh/packages/client/ui-renderer/src/client/bind.ts:24:12
```

期望：42 个用例通过。实际：挂载前就抛错。

同一命令在本机当前树（root install 接线）实测 **42 passed (42)**、exit 0 —— 所以这是「同一命令两种接线」的分叉，
不是产品行为差异。

## 根因

**trigger**：CI job 在 root `pnpm install --frozen-lockfile` **之后**再执行
`CI=true pnpm --dir vendor/dsh install --frozen-lockfile --pm-on-fail=ignore`。

**mechanism**：根 [`pnpm-workspace.yaml`](../../pnpm-workspace.yaml) 把 `vendor/dsh/packages/*/*` 等纳入根工作区，
因此 root install 会把 vendored 包依赖链到**根**虚拟 store —— 实测本机
`vendor/dsh/packages/client/ui-renderer/node_modules/react -> ../../../../../../node_modules/.pnpm/react@18.3.1/...`
（realpath 落在仓库根的 store，只有一份 React）。随后那次 `--dir vendor/dsh` 安装把 vendored 工作区**独立**安装，
把这些软链改指 `vendor/dsh/node_modules/.pnpm/react@18.3.1`，于是出现第二份 React。
[`vitest.config.ts`](../../vitest.config.ts) 的 `sharedResolve` 只把 ESM 的裸 `react` 指到根副本；
`use-sync-external-store` 被 externalize，它内部的 `require('react')` 走 Node 解析，落到 vendor 那份，
与根 `react-dom` 设置的 dispatcher 不是同一个实例，hooks 读到 null。

**boundary**：只做过 root install 的树（当前开发树、`unit`/`client` lane）保持绿；
`dom-replay`/`dsh-page` 不经过这条 shim 链。产品代码本身不需要改。

**falsifier**：把 vendored 安装改到 root install **之前**（或在 harness 里让 shim 也走同一个 alias），
同一 commit 的 `whole-client` 应变为 success，且本机接线不变时仍 42/42。

## 复现

1. 干净 checkout（submodule 递归）；
2. `pnpm install --frozen-lockfile`；
3. `CI=true pnpm --dir vendor/dsh install --frozen-lockfile --pm-on-fail=ignore`；
4. `bash tools/dev/vendor-build.sh`；
5. `pnpm test:client:whole` → 期望 `TypeError: Cannot read properties of null (reading 'useRef')`。

本地差分证据（已实测）：第 2 步之后 `react` 软链指向根 store ⇒ 绿；第 3 步把它重指到 vendor store ⇒ 红。

参照记录：<https://github.com/ethan-jiang-1/ai_dsh_bsimulation/actions/runs/48558368383/job/149193657079>

## 本该红的检查

`可见性`（visibility）：本地 push 闸跑的是同一条命令，但它跑在「只有 root install 接线」的树上，
从未见过 CI 那种接线；`test:client:whole` 的绿灯因此不覆盖「vendored 独立安装后仍只有一份 React」这一条。
`pnpm verify` 的 `dev-parity` gate 只比文档与配置形状，不比安装顺序。

## 修复编组

- 编组: cluster
- 共同契约: canary 每个 job 必须在正确的树上执行它声明的 gate（前置与树形都对）
- 同组: BUG-714、BUG-716
- 不并组: BUG-717（Windows spawn EFTYPE）——平台可执行性，与「在正确的树上跑 gate」无关

## 修好判据

- 永久回归: `tests/checks/release/canary-job-prerequisites.test.ts :: BUG-715: the canary installs the root workspace after the vendored tree`
- boundary：本机现有接线（root install 收尾）下 `pnpm test:client:whole` 继续 42/42；`unit`/`client` lane 不受影响。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts tests/checks/release/canary-job-prerequisites.test.ts` -> `keyless` root install 先于 vendored -> `BUG-715` 用例红（AssertionError: `keyless` must install the vendored tree before the root workspace）
- 后绿: 同一命令 -> 3 passed
- 变异: `pnpm backlog:prove-red BUG-715-canary whole client dual react`（反向补丁见下，即把工作流改回旧接线）

```diff
diff --git b/.github/workflows/release-canary.yml a/.github/workflows/release-canary.yml
index c4e926ee..a917376d 100644
--- b/.github/workflows/release-canary.yml
+++ a/.github/workflows/release-canary.yml
@@ -18,11 +18,7 @@ jobs:
         with:
           node-version: 24
       - run: corepack enable
-      # BUG-715: the vendored workspace must be installed before the root workspace.
-      # The root install is what links the vendored packages at the root store, so
-      # keeping it last is what leaves the test tree with a single copy of React.
-      - name: Install the vendored DSH dependencies
-        run: CI=true pnpm --dir vendor/dsh install --frozen-lockfile --pm-on-fail=ignore
+      - run: pnpm install --frozen-lockfile
       - name: Cache vendored DSH build artifacts
         id: vendor-build-cache
         uses: actions/cache@v4
@@ -36,9 +32,7 @@ jobs:
           key: vendor-build-${{ runner.os }}-${{ hashFiles('vendor/MANIFEST.json', 'tools/dev/vendor-build.sh', 'pnpm-lock.yaml') }}
       - name: Build vendored DSH artifacts
         if: steps.vendor-build-cache.outputs.cache-hit != 'true'
-        run: bash tools/dev/vendor-build.sh
-      - name: Install the root workspace last
-        run: pnpm install --frozen-lockfile
+        run: CI=true pnpm --dir vendor/dsh install --frozen-lockfile --pm-on-fail=ignore && bash tools/dev/vendor-build.sh
       - run: pnpm build:pack
       - name: Fetch the pull-request base for the baseline ratchet
         if: github.event_name == 'pull_request'
@@ -107,10 +80,8 @@ jobs:
         with:
           node-version: 24
       - run: corepack enable
-      # BUG-715: vendored install first, root install last — the root install links
-      # the vendored packages at the root store, leaving one React in the test tree.
-      - name: Install the vendored DSH dependencies
-        run: CI=true pnpm --dir vendor/dsh install --frozen-lockfile --pm-on-fail=ignore
+      - run: pnpm install --frozen-lockfile
+      - run: CI=true pnpm --dir vendor/dsh install --frozen-lockfile --pm-on-fail=ignore
       - name: Cache vendored DSH build artifacts
         id: vendor-build-cache
         uses: actions/cache@v4
@@ -125,8 +96,6 @@ jobs:
       - name: Build vendored DSH artifacts
         if: steps.vendor-build-cache.outputs.cache-hit != 'true'
         run: bash tools/dev/vendor-build.sh
-      - name: Install the root workspace last
-        run: pnpm install --frozen-lockfile
       - run: pnpm test:client:whole
 
   dsh-page:
```

## 修复关联

待填：fix change `ci-canary-determinism`；系统路径 `.github/workflows/release-canary.yml`（`keyless`/`whole-client`
的步骤顺序）与 `tests/checks/release/canary-job-prerequisites.test.ts`。扫过 `keyless` job，它同样先 root 后 vendored，
若只改 `whole-client` 会让 `keyless` 的主套件继续跑在双 React 接线上。
