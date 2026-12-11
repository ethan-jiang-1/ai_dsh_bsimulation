---
status: 已修
opened: 2026-12-11
severity: P1
fix: ci-canary-determinism
family: canary-executes-declared-gates
review: agent
reviewed: 2026-12-11
reviewer: subagent:ci-reviewer
review_note: backlog:prove-red BUG-716-canary-shallow-clone-gates RED then GREEN; keyless 在 run 48710475079 越过 verify 闸
---

# BUG-716: canary 在浅克隆上跑历史依赖的 gate

## 症状

`keyless` job 的 `pnpm verify --strict-warnings` 失败两处，而同一棵树在完整历史的本地跑 `pnpm verify:fast` 是绿的：

```text
FAIL surface
  - docs/reference/surface-redirects.md: frozen openspec/changes/archive/2026-12-07-exploratory-qa-harness-and-022-oracles/design.md
    names retired probes/lib/, which no row covers
  ! cannot verify artifact cut commit fc375e4f...: fatal: bad object
FAIL openspec
  - change ci-canary-determinism: skip_specs: true cannot modify shipped pack surface
    (packages/bizsim-pack/... 全量) without x-conforms-to
```

参照：<https://github.com/ethan-jiang-1/ai_dsh_bsimulation/actions/runs/48708918179>（keyless job 149727004716）。

期望：与本地同一 commit 得到同一结论——两个 gate 都通过（本机实测 `pnpm verify:fast` PASS，`PASS surface`、`PASS openspec`）。

## 根因

**trigger**：`keyless` 的 `actions/checkout@v4` 没有 `fetch-depth`，默认浅克隆（depth 1）。

**mechanism**：两个 gate 都要读 git 历史，浅克隆让它们静默降级为错误结论：

- `checks/gates/surface.ts` 的 `everTracked()` 在 `git rev-parse --is-shallow-repository` 为 true 时**直接 `return true`**
  （"假定它曾被跟踪"），于是归档文件里提到的已退役 `probes/lib/` 被当成现存行，报「which no row covers」；
  同一函数对 `fc375e4f` 的 `git cat-file` 也因缺少对象而告警（`--strict-warnings` 下升级为红）。
- `tools/backlog/card.ts` 的 `resolveChangeModifiedFiles()` 用 `git log --diff-filter=A` 定位 change 的诞生提交；
  浅克隆的边界提交被当成 root commit，`diff-tree --root` 于是列出整个树，`skip_specs` 的"被改动面"变成整份 shipped pack。
  （修正：早先写成"解析退化为空"是错的——空集不会产生该报错。）

**boundary**：完整历史（本机、任何 `fetch-depth: 0` 的 job）下两 gate 都正常；`whole-client`/`dom-smoke` 不跑 `verify`，不受影响。
`dsh-page` job 已经显式写了 `fetch-depth: 0`——同一文件里已有一个正确样本。

**falsifier**：给 `keyless` 的 checkout 补 `fetch-depth: 0` 后，同一 commit 的两个 gate 应转绿。

## 复现

1. 浅克隆本仓库（`git clone --depth 1`）；
2. 在该树上准备 change 与构建产物；
3. `pnpm verify --strict-warnings`；
4. 观测：`surface` 对归档 design.md 报退役路径，`openspec` 对 `skip_specs` change 报整份 pack 面。

本地差分：同一 commit 在完整历史上 `PASS surface` / `PASS openspec`。

## 本该红的检查

`空间`（space）：没有任何检查面断言「跑 `verify` 的 job 必须具备完整历史」。
`dsh-page` 写了 `fetch-depth: 0` 是偶然正确，不是被守住的不变量。

## 修复编组

- 编组: cluster
- 共同契约: canary 每个 job 必须在正确的树上执行它声明的 gate（前置与树形都对）
- 同组: BUG-714（vendored 构建前置）、BUG-715（安装顺序 / 单份 React）、BUG-716（完整历史）
- 不并组: BUG-717（Windows canary 的 `spawnSync` EFTYPE）——不同平台与不同机制
- 落地顺序: 3/3

## 修好判据

- 永久回归: `tests/checks/release/canary-job-prerequisites.test.ts :: BUG-716: every canary job that runs verify checks out full history`
- boundary：`whole-client`、`dom-smoke`、`dsh-page` 不受影响；本地 `pnpm verify:fast` 保持绿。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts tests/checks/release/canary-job-prerequisites.test.ts` -> `keyless` 无 `fetch-depth: 0` -> `BUG-716` 用例红（AssertionError: `keyless` runs verify on a shallow clone）
- 后绿: 同一命令 -> 3 passed
- 变异: `pnpm backlog:prove-red BUG-716-canary shallow clone gates`（反向补丁见下，即把工作流改回旧接线）

```diff
diff --git b/.github/workflows/release-canary.yml a/.github/workflows/release-canary.yml
index 311758c9..c4e926ee 100644
--- b/.github/workflows/release-canary.yml
+++ a/.github/workflows/release-canary.yml
@@ -11,12 +11,9 @@ jobs:
     runs-on: macos-latest
     timeout-minutes: 30
     steps:
-      # BUG-716: `surface` treats every retired path as tracked on a shallow repo,
-      # and the change-impact resolution looks its baseline up with `git log`.
       - uses: actions/checkout@v4
         with:
           submodules: recursive
-          fetch-depth: 0
       - uses: actions/setup-node@v4
         with:
           node-version: 24
```

## 修复关联

fix change `ci-canary-determinism`；系统路径 `.github/workflows/release-canary.yml`（`keyless` 的 checkout）
与 `tests/checks/release/canary-job-prerequisites.test.ts`。扫过其余 job：`dsh-page` 已有 `fetch-depth: 0`，
`whole-client`/`dom-smoke` 不跑 `verify`，无需历史。
