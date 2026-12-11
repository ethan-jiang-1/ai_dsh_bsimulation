---
status: 已修
opened: 2026-12-11
severity: P1
fix: ci-canary-determinism
family: none
review: agent
reviewed: 2026-12-11
reviewer: subagent:ci-reviewer
review_note: backlog:prove-red BUG-714-canary-dom-smoke-missing-vendor-build RED then GREEN; dom-smoke 在 run 48708918179 转 success
---

# BUG-714: canary dom-smoke 未构建 vendored 包导致入口无法解析

## 症状

契约（`.github/workflows/release-canary.yml`，`dom-smoke` job 注释）：该 job「runs it on every push, pull request, or manual dispatch」，即每次推送都跑
`probes/e2e/dom-replay.ts`；[`evaluation.md`](../../docs/engineering/evaluation.md) 进一步规定 `ui` 面要声明 `deterministic test`，只能靠这个 job 的真实入口断言。

实际：`release-canary` 运行 48558368383 的 `real DOM smoke (no model)` job（149193657130）在
`pnpm exec tsx probes/e2e/dom-replay.ts` 第一步就失败：

```text
Error: Failed to resolve entry for package "@deepseek-ai/dsh-client-ui-primitives".
The package may have incorrect main/module/exports specified in its package.json.
##[error]Process completed with exit code 1.
```

期望：该 job 在干净 checkout 上跑通 dom-replay；实际：包入口根本解析不到，断言一条都没执行。
后果是 [evaluation.md](../../docs/engineering/evaluation.md) 里 `ui` 面的 `deterministic test` 声明目前不成立。

## 根因

**trigger**：`dom-smoke` job 的 step 列表里只有 checkout、setup-node、corepack、`pnpm install --frozen-lockfile`、`pnpm build:pack`，随后直接跑 `dom-replay.ts`。

**mechanism**：dom-replay 加载的 pack client 会把 vendored workspace 包按各自 `package.json` 的
`exports`/`main` 解析到 `lib/*.js`；这些 `lib/` 是**本地构建产物**，只能由
`bash tools/dev/vendor-build.sh`（前置 `CI=true pnpm --dir vendor/dsh install ...`）生成。该 job 缺这两步，
解析在任何断言之前就失败。owner 是 `dom-smoke` job 的步骤定义本身，不是任何产品模块。

**boundary**：同文件里的 `whole-client` 与 `keyless` 都执行 vendored install + build，因此不受影响；
开发机上的树已有构建产物，本地跑 `pnpm exec tsx probes/e2e/dom-replay.ts` 是绿的——这正是它长期没被发现的原因。

**falsifier**：给该 job 补上 `CI=true pnpm --dir vendor/dsh install --frozen-lockfile --pm-on-fail=ignore`
与 `bash tools/dev/vendor-build.sh`（并复用 `vendor-build-<os>-<hash>` 缓存键）后，同一 commit 的
`dom-smoke` 应变为 success。

## 复现

1. 干净的 `macos-latest`、无 vendored 构建产物的 checkout；
2. 按 `dom-smoke` job 现有步骤执行到 `pnpm build:pack`；
3. 跑 `pnpm exec tsx probes/e2e/dom-replay.ts`；
4. 观测：`Failed to resolve entry for package "@deepseek-ai/dsh-client-ui-primitives"`（CI job 149193657130）。

参照记录：<https://github.com/ethan-jiang-1/ai_dsh_bsimulation/actions/runs/48558368383/job/149193657130>
（运行 48558368383，`push`，head `2505ba4a`）。

对照差分：`whole-client` job 在同一 run 里走完了 vendored install + build，只因双 React 另有失败
（BUG-715），不是解析问题。

## 本该红的检查

`执行`（execution）：没有任何本地检查面断言「job 声称要跑的入口，其前置是否在步骤里」。
`pnpm verify` 的 `dev-parity`/`release` gate 只校验文档与配置的形状，不校验 CI 步骤能否在干净树上执行到命令；
`dom-replay` 的本地绿是**入口旁路**（本地树已有产物），不是同一入口。P1 因此必须在上游留一个能发现
「job 缺前置」的检查（见修好判据）。

## 修复编组

- 编组: cluster
- 共同契约: canary 每个 job 必须在正确的树上执行它声明的 gate（前置与树形都对）
- 同组: BUG-715、BUG-716
- 不并组: BUG-717（Windows spawn EFTYPE）——平台可执行性，与「在正确的树上跑 gate」无关

## 修好判据

- 永久回归: `tests/checks/release/canary-job-prerequisites.test.ts :: every canary job that needs vendored artifacts builds them before its command`
- boundary：`keyless`、`whole-client`、`dsh-page` 三个 job 的步骤断言保持绿；`dom-replay` 本身的行为不变。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts tests/checks/release/canary-job-prerequisites.test.ts` -> `dom-smoke` 缺 vendored install/build -> `BUG-714` 用例红（AssertionError: `dom-smoke` must install the vendored DSH dependencies）
- 后绿: 同一命令 -> 3 passed
- 变异: `pnpm backlog:prove-red BUG-714-canary dom smoke missing vendor build`（反向补丁见下，即把工作流改回旧接线）

```diff
diff --git b/.github/workflows/release-canary.yml a/.github/workflows/release-canary.yml
index c4e926ee..a917376d 100644
--- b/.github/workflows/release-canary.yml
+++ a/.github/workflows/release-canary.yml
@@ -65,28 +59,7 @@ jobs:
         with:
           node-version: 24
       - run: corepack enable
-      # BUG-714: the DOM smoke loads the vendored client packages through their
-      # `lib/` entries, which are local build outputs. Without this the job dies at
-      # module resolution before any assertion runs.
-      - name: Install the vendored DSH dependencies
-        run: CI=true pnpm --dir vendor/dsh install --frozen-lockfile --pm-on-fail=ignore
-      - name: Cache vendored DSH build artifacts
-        id: vendor-build-cache
-        uses: actions/cache@v4
-        with:
-          path: |
-            vendor/dsh/vendor/*/lib
-            vendor/dsh/packages/*/*/lib
-            vendor/dsh/apps/*/lib
-            vendor/dsh/apps/web/dist
-            vendor/dsh/native/system/prebuilds
-          key: vendor-build-${{ runner.os }}-${{ hashFiles('vendor/MANIFEST.json', 'tools/dev/vendor-build.sh', 'pnpm-lock.yaml') }}
-      - name: Build vendored DSH artifacts
-        if: steps.vendor-build-cache.outputs.cache-hit != 'true'
-        run: bash tools/dev/vendor-build.sh
-      # BUG-715: the root install stays last so the test tree has one React copy.
-      - name: Install the root workspace last
-        run: pnpm install --frozen-lockfile
+      - run: pnpm install --frozen-lockfile
       - run: pnpm build:pack
       - run: pnpm exec tsx probes/e2e/dom-replay.ts --out runtime/e2e/dom/replay.png
       - uses: actions/upload-artifact@v4
```

## 修复关联

待填：fix change `ci-canary-determinism`；系统路径 `.github/workflows/release-canary.yml`（`dom-smoke` job 步骤）
与 `tests/checks/release/canary-job-prerequisites.test.ts`。扫过 `keyless`/`whole-client`/`dsh-page` 三个 job，均已有前置或不需要。
