---
status: 已修
opened: 2026-12-11
severity: P1
fix: canary-test-prerequisites
family: none
review: agent
reviewed: 2026-12-12
reviewer: subagent:bug719-review
review_note: backlog:prove-red BUG-719-keyless-remaining-7-failures RED then GREEN (independent review PASS)
---

# BUG-719: keyless 修好原生 addon 后仍有 7 个 CI-only 失败

## 症状

BUG-718（缓存不含 `native/system/packages/*/bin`，宿主起不来）修复后，同一 job 的
`pnpm test:coverage` 从 **22 failed / 2673** 降到 **7 failed / 2675**，`Cannot find module …/system.node` 消失；
但 `combined line coverage 14.54% (1590/10934)` 仍低于 90% 门槛，job 依旧红。

本地同一 commit 跑 `pnpm test`（无 `--coverage`）是 284 files / 2673 cases 全绿。

参照：<https://github.com/ethan-jiang-1/ai_dsh_bsimulation/actions/runs/48718939629>（keyless job）。

## 根因

**已定位。** 7 条分为三种原因：

1. **5 条：CI 上没有 `dsh` 二进制**（4 条 `setup refuses/rejects …` + 1 条 `a refused --create …`）。
   报错统一是 `dsh not found; install DSH or pass --dsh <path> (or set DSH_BIN)`，而断言等的是
   `inside the DSH home` / `Agent Teams` / `not a profile layer` / `without @deepseek-ai/dsh-web-app`——即用例
   根本没走到被断言的行为。`keyless` 只做 `pnpm install` 与构建，PATH 上没有 `dsh`；本地机器有全局安装，所以本地绿。
2. **1 条：`prove-red applies the reverse patch …`**。该用例在一次性 worktree 里提交，runner 没有 committer identity，
   提交失败，反向补丁输出为空（`Input: ''`），断言 `/a guard bites/` 失败。
3. **1 条：`the live tests/checks tree is subject-grouped and mapped`**。我新增的
   `tests/checks/release/windows-canary-spawn.test.ts` 没登记进 `tests/checks/README.md` 地图——**本卡的自身回归**。

**mechanism**：CI 的 job 与本地开发环境之间存在未声明的依赖（宿主二进制、git 身份），job 在「缺依赖」时
仍然运行并让用例以错误的理由失败；而目录地图是手写清单，新增 suite 时必须同步。

**boundary**：`dom-smoke`/`whole-client`/`dsh-page` 不跑这些用例；本地环境两样都有。

**falsifier**：给 `keyless` 装上 vendored `dsh`（`DSH_BIN`）与 committer identity，并补上地图行之后，这 7 条应转绿。请求头缺 `bash` 不是这 7 条的原因，本机复现不了，keyless 不再把它当门禁。

## 复现

1. 推送任一 commit 到 `master`；
2. `keyless` 走完 vendored 构建与 `verify`；
3. `pnpm test:coverage` → 7 failed，coverage 14.54%。

本地对照（已实测）：`pnpm test` → 284 files / 2673 cases 全绿。

## 本该红的检查

`可见性`：覆盖率门槛与 7 个失败在本地不可见（本地无 `--coverage` 全量通过），CI 是唯一观测面。

## 修复编组

- 编组: solo
- 共同契约: none: 尚未定位到机制
- 同组: none
- 不并组: BUG-718（原生 addon 缺失）——已修且已把 22 降到 7，属上游一层；本卡是其后暴露的下一层

## 修好判据

- 永久回归: `tests/checks/release/canary-job-prerequisites.test.ts :: BUG-719: the verify job provisions the host binary and a committer identity`
- boundary：`dom-smoke`/`whole-client`/`dsh-page` 不跑这些用例，不受影响；本地 `pnpm test` 保持全绿。

## 红绿证据

- 先红: 旧 job（无 `dsh`、无 git 身份）-> `BUG-719` 用例红（`keyless` must install the pinned host binary）
- 后绿: 同一命令 -> 5 passed（含新增用例）
- 变异: `pnpm backlog:prove-red BUG-719-keyless-remaining-7-failures`（反向补丁见下）

```diff
diff --git a/.github/workflows/release-canary.yml b/.github/workflows/release-canary.yml
--- a/.github/workflows/release-canary.yml
+++ b/.github/workflows/release-canary.yml
@@ -43,21 +43,6 @@ jobs:
         run: bash tools/dev/vendor-build.sh
       - name: Install the root workspace last
         run: pnpm install --frozen-lockfile
-      # BUG-719: fixtures resolve `dsh` through DSH_BIN. Point it at the vendored
-      # build so those cases reach the behavior they assert.
-      - name: Point CLI fixtures at the vendored DSH
-        run: |
-          mkdir -p "$RUNNER_TEMP/dsh-vendored"
-          printf '%s\n' '#!/usr/bin/env bash' 'exec node "$GITHUB_WORKSPACE/vendor/dsh/apps/cli/lib/bin.js" "$@"' > "$RUNNER_TEMP/dsh-vendored/dsh"
-          chmod +x "$RUNNER_TEMP/dsh-vendored/dsh"
-          test -x "$RUNNER_TEMP/dsh-vendored/dsh"
-          echo "DSH_BIN=$RUNNER_TEMP/dsh-vendored/dsh" >> "$GITHUB_ENV"
-      # `prove-red` commits inside a throwaway worktree; a runner with no
-      # committer identity fails there and the proof returns empty output.
-      - name: Give the runner a git identity for worktree proofs
-        run: |
-          git config --global user.name "canary"
-          git config --global user.email "canary@example.invalid"
       - run: pnpm build:pack
       - name: Fetch the pull-request base for the baseline ratchet
         if: github.event_name == 'pull_request'
```

## 修复关联

fix change `canary-test-prerequisites`；系统路径 `.github/workflows/release-canary.yml`（`keyless` 的 vendored `DSH_BIN` 与
git 身份）、`tests/checks/README.md`（地图行）与 `tests/checks/release/canary-job-prerequisites.test.ts`。
