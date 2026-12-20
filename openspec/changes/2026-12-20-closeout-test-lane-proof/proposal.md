# Proposal: 2026-12-20-closeout-test-lane-proof

## Why

Round 1 的收尾中，`pnpm verify` 的 32 个结构/静态 gates 已 PASS，`pnpm test:spec` 仍有 3 个失败，随后 `pnpm test:e2e` 又在 5 个文件暴露 8 个失败。verify 不是测试运行器，但现有 closeout 形状允许在 `未执行的检查` 中留空测试声明；`unrunEvidenceErrors` 只防止「勾了任务却写未执行」，不能发现这一缺口。

## 可观察断言

- 入口: `pnpm verify:closeout` 和 `pnpm openspec:check` / `openspec:archive` 的 Delivery Record 检查。
- 看到: 触及 `packages/bizsim-pack/src/` 或 `packages/bizsim-pack/scripts/` 的已完成 change 若只写 `pnpm verify`，closeout gate 给出明确错误；写齐 `test:spec` + `test:e2e`（或 `pnpm test` / `pnpm verify:closeout`）则通过；docs/tools-only 改动不要求。
- 反例: 删除新增检查或删掉 `test:e2e` 声明，`tests/checks/openspec/archive-change.test.ts` 的对应用例变红；恢复则绿。

## What Changes

- 根 `package.json` 增加单一入口 `pnpm verify:closeout`（verify → test:spec → test:e2e），不改 default `verify`/pre-push 路由或 coverage/mutants 基线。
- `checks/gates/openspec.ts` 的 `checkChangeShape` 新增 `closeoutLaneEvidenceErrors`：对影响面包含核心包源码/脚本且所有任务已勾选的 change，要求 `实际跑了什么` 提及两条 lane（或其组合命令）。
- 文档与 tasks 模板说明「verify 是结构门禁、不是测试」以及豁免范围。
- 明确不做：不把 e2e 塞进默认 verify/pre-push（之前 `2026-12-13-prepush-lane-scope` 的覆盖分档保持）；不新增运行日志或第二状态账本；不处理测试超时/历史旧期望本身。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `package.json`, `checks/gates/openspec.ts`, `tests/checks/openspec/archive-change.test.ts`, `docs/engineering/dev-loop.md`, `docs/engineering/testing.md`, `openspec/schemas/bizsim/templates/tasks.md`
- Compatibility: docs/tools-only 与未勾完任务的 change 不触发；既有 `verify` 行为不变；新增命令只读地运行既有 suites。
- Acceptance: `tests/checks/openspec/archive-change.test.ts` 的新增正反例；`pnpm verify:closeout` 实测成功；`pnpm verify` / `pnpm openspec:check` 保持 PASS。

## Decomposition

- source_issue: `2026-12-20-closeout-test-lane-proof`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: 一个 closeout 证据规则与它唯一的手动入口。
- not_split_because: 命令没有 archive gate 约束不会被调用；gate 没有单一入口会继续靠人工拼三条命令。
- landing_order: 1/1

## Change Focus

- primary owner: `checks/gates/openspec.ts`
- seam: gate
- bounded question: 一个已勾完的 shipped-code change 能否在只有结构 verify 证据时进入归档？
- adjacent contracts: `run/gates`, `platform/deployment`（closed)
- evidence seam: `tests/checks/openspec/archive-change.test.ts` + `pnpm verify:closeout`
- not in scope: 测试超时、历史断言的语义；pre-push 档位/CI coverage 基线
- triggered policies: `openspec/rejected/repo.md` R-052, R-053 (checked; no new rejected route)

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `checks/gates/openspec.ts`
- discovery entry: `docs/engineering/dev-loop.md` / `docs/engineering/testing.md`
- earliest capture layer: `tests/checks/openspec/archive-change.test.ts`
