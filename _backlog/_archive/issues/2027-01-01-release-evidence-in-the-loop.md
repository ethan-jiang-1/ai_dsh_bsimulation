---
status: 已结
opened: 2027-01-01
type: Task
review: agent
reviewed: 2027-01-01
reviewer: subagent:review-release-flow
review_note: Re-reviewed spec+standards: 0.7.6 tag CI red (keyless export-dist --check) -> 0.7.7 tag CI 53036946015 green; preflight is release-facts-only (7 steps incl. export-dist --check), release-status derives from package.json, page-replay waits for the persisted new session, reconnect waits for idle; no gate lowered.
---

# Issue: 发布流程：把证据放回循环里

## 问题与期望结果

0.7.4 是一个版本号 bump，却跑了 5 轮本地 `release:preflight`（约 1.5 小时），
推送后 tag 的 CI 仍在 `export-dist -- --check` 判红。复盘证据在
[`_backlog/research/2027-01-01-release-flow-evidence-in-the-loop/`](../research/2027-01-01-release-flow-evidence-in-the-loop/README.md)：

1. **证据在发布时现造，不在循环里。** 109 个提交没 push，CI 没看过；release
   用本地 preflight 把全套 verify/test/coverage 再跑一遍，跑完就丢。
2. **只在终点出现的门禁。** `test:coverage` 按 R-053 在 CI/日常都被关掉，却是
   `release:preflight` 的默认步骤；ledger 自 12-27 失修 → 39 条 host 超标 →
   棘轮只收紧不放宽 → 发布时修不回来 → 只能 `--skip-coverage`。
3. **检查依赖动作之后的结果。** `release-status` 测试读「最新 git tag」算期望
   → 必须先 tag 再预检；`verify --strict-release` 的 cut-lag 又要求 export-dist
   先于预检。文档的顺序是反的。
4. **重复劳动。** `openspec:check` 与 verify 的 openspec gate 是同一个函数；
   `release:smoke` 再跑一遍 99 个变异体；pre-push hook 又跑 verify+spec+
   checks+whole-client+page。同一棵树被证明多次。
5. **没有确定性 / 没人管门禁总成本。** 60s 超时在 load 高时随机红、超时留下
   33 个孤儿 dsh host；npm cache 权限也能拦发布；每次事故加一个 gate。

期望：**发布是机械动作**——一棵树的证据由 CI 产生一次；tag → 出 artifact →
验 artifact 事实 → 推。发布时不再跑全量测试；门禁只在循环里存在。

## 当前情况

- 0.7.5 已修掉 tsc 增量声明生成导致的不可复现（`tsc -b --force`），并重切
  artifact；0.7.4 的 tag 不可动（R-012）。
- 复盘与实验记录在 research thread 的两份材料里。
- 本卡只改「发布流程」：`checks/release/preflight.ts`、`docs/distribution/release.md`、
  `tests/checks/release/release-status.test.ts` 及其测试。

## 未决问题

- **CI 何时算数**：先 push branch 等 CI 绿再 tag，还是 tag 之后由 tag 的 CI
  判红再切新 patch（0.7.4 刚发生过）？倾向「push branch → 等 release-canary
  绿 → tag → 只跑 release facts」。
- **coverage ledger**：进 CI，还是撤掉？R-053 已说它不是门禁；不能再留着
  「只在 release 跑」的棘轮。
- **pre-push hook**：保留完整本地矩阵，还是降为 cheap（CI 是 full proof）？

## 下一步

1. 开 `release-evidence-in-the-loop` change（本卡即 proposal 输入）。
2. 落 preflight 瘦身 + 顺序修正 + `release-status` 测试从版本推期望。
3. 文档改写 `docs/distribution/release.md` 的 Cutting a release 顺序。

## 方案与取舍

- 命中 R-053（coverage 在 CI/本地被人工关掉）：所以 `test:coverage` 不能是
  release gate；要么进循环，要么删。
- 命中 R-012（tagged artifact 不可重切）：0.7.4 的坏 artifact 只能由 0.7.5 替代。
- 未命中 R-054（L4 human 是 release acceptance）：本卡不改人审口径。
- 取舍：不做「保留完整预检但加速」的路线（缓存/并行/续跑）；路线是
  **删掉重复**，让 CI 成为同一棵树的唯一全量判据。
- 取舍：不引入新门禁；这是减门禁的变更。

## OpenSpec 落点

- capability: `platform/distribution`
- 入口: `pnpm release:preflight` 与 `docs/distribution/release.md#cutting-a-release`
- 看到: 发布预检只跑发布事实（page-evidence、verify --strict-release、
  export-dist --check、tag-manifest、tag-smoke、upgrade-smoke），不再重复
  CI 的全量 test/mutants；预检能在 tag 之前判定；文档顺序可直接执行。
- 反例: `release-status` 测试要最新 tag 才过；preflight 默认 `test:coverage`；
  `openspec:check` 与 verify 的 openspec gate 重复；`export-dist -- --check`
  不在 preflight 里。
- 证据面: `tests/checks/release/release-status.test.ts`、
  `tests/checks/release/page-evidence.test.ts` 的 preflight 顺序断言，
  以及 preflight 的 step 列表测试。
- 明确不做: 不改产品运行时代码；不改 CI 的 full matrix；不放宽 coverage/
  mutants 的基线；不重切 0.7.4。

## 验收标准

- AC1: `release:preflight` 不再运行 CI 已覆盖的全量 lane（test / test:coverage /
  mutants 重跑 / openspec:check 重复），只保留发布事实步骤。
- AC2: `tests/checks/release/release-status.test.ts` 从
  `packages/bizsim-pack/package.json` 的版本推期望，不再读最新 git tag；
  未打 tag 的版本也能通过预检。
- AC3: `docs/distribution/release.md` 的 Cutting a release 步骤按可执行顺序
  重写（bump → export-dist → mutant baseline → tag → preflight → push），
  每一步只依赖已经发生的步骤。
- AC4: `export-dist -- --check` 进入 `release:preflight`（0.7.4 的 CI 红正是
  这个检查；本地 preflight 没有它）。
- AC5: coverage ledger 不再作为 release gate（与 R-053 一致）；不得留下
  「只在 release 跑」的棘轮。
- AC6: 全量 test/mutants 的判据是 CI 对同一 commit 的结论，文档写明如何读。

## Change map

- change_count: 1
- changes: `release-flow-and-ci-green`
- why_this_many: 一个 seam（release 流程）的一次性重写：preflight 步骤、
  release-status 测试、release 文档顺序必须一起改才自洽。
- not_split_because: 拆开会留下「文档顺序对了但测试仍要 tag」这类半自洽状态。
- landing_order: 1

## 落地关联

- change: `release-flow-and-ci-green` (archived 2027-01-01)
- AC1: `checks/release/preflight.ts` 7 步（page-evidence、verify --strict-release、export-dist --check、openspec:audit、home-canary、upgrade-smoke ×2）；runtime/logs/release-preflight-0.7.7-r3.log
- AC2: `tests/checks/release/release-status.test.ts` 从 `packages/bizsim-pack/package.json` 的 version 推期望
- AC3: `docs/distribution/release.md` Cutting a release 步骤重写（bump → export-dist → baseline → tag → preflight → push）
- AC4: `checks/release/preflight.ts` 的 `export-dist --check` 步；runtime/logs/release-preflight-0.7.7-r3.log
- AC5: `checks/release/preflight.ts` 删掉 test:coverage；docs/engineering/{evaluation,repo-hygiene}.md 改口（R-053）
- AC6: `docs/distribution/release.md` 第 7 步：tag push 的 release-canary CI 是 full proof；0.7.7 tag CI 53036946015 success
