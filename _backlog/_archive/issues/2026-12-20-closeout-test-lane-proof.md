---
status: 已结
opened: 2026-12-20
type: Task
review: agent
reviewed: 2026-12-20
reviewer: subagent:prevention-reviewer
review_note: independent review subagent:prevention-reviewer APPROVED after one REQUEST CHANGES cycle at e9760c51; acceptance evidence itemized in 落地关联
---

# Issue: Closeout 测试证据：verify 绿不能替代 test:spec + test:e2e

## 问题与期望结果

`pnpm verify` 的 32 gates 是结构/静态门禁，不执行 `test:spec` 与 `test:e2e`。Round 1 修复过程中，verify 已经 PASS 时 `pnpm test:spec` 仍有 3 个失败；修完后 `pnpm test:e2e` 又在 5 个文件暴露 8 个失败（其中 2 个是 BUG-853 的旧严重级别断言、1 个是 BUG-829 的旧 sidecar 期望，4 个是重负载下的超时）。直到独立 reviewer 补跑完整 lane 才看到。

期望：对一个改动到 `packages/bizsim-pack/src|scripts` 的 applied change，closeout 不能把 `verify` PASS 当成测试全绿；在归档前，`test:spec` 和 `test:e2e` 的结果必须被实际执行并写入 Delivery Record，且归档门禁会发现缺失。

这是 [Round 1 复盘](../../_archive/research/2026-12-20-round1-retro-early-prevention/README.md) 的最高优先改进：先让“绿”这句话真实。

## 当前情况

- `package.json` 的 `verify` = `tsx checks/verify/verify.ts`；`verify:commit` 只跑结构子集。`test:spec` / `test:e2e` 是分开的命令。
- `tools/dev/pre-push.ts` 的 pack 档为 `verify + test:spec + test:client:whole`，不含 e2e；full CI 的 `test:coverage` 才覆盖全 lane。这不是说 pack 档要加码（此前 `2026-12-13-prepush-lane-scope` 明确按覆盖分档），而是说工作树里没有“closeout 要跑哪些 lane”的单一入口。
- `checks/gates/openspec.ts` 的 `unrunEvidenceErrors` 只防「任务勾了却写未执行」，允许 Delivery Record 的 `未执行的检查` 自由列出 `test:spec`/`test:e2e`；`checkChangeShape` 没有根据改动面检查实际测试陈述。
- 本次实际案例：verify PASS 后 test:spec 3 red；修完后再跑 test:e2e 8 red；最终由 efg-reviewer 重新运行发现。`pnpm test:spec` 与 `pnpm test:e2e` 最终各自 155/1582、65/610 全绿。

## 未决问题

1. 强制 lane 的范围：目前建议只要 `影响面` 触及 `packages/bizsim-pack/src/` 或 `packages/bizsim-pack/scripts/` 就要求 `test:spec` + `test:e2e`；只改 tests/docs/tools 的 change 不强制。若未来的纯类型/常量文件不适用，可在记录里明示原因，而不是静默跳过。
2. 不作成运行日志校验器：证据来自 Delivery Record 的文本承诺加 `pnpm verify:closeout` 命令，不能证明没被伪造；若要绑定 tree hash/运行报告会引入新的可信账本，超出本轮。

## 下一步

1. 根 `package.json` 增加 `verify:closeout`，依次运行 `verify`、`test:spec`、`test:e2e`，任一步失败即失败；这是手动/归档前的单一入口。
2. `checks/gates/openspec.ts` 增加 closeout lane 证据检查：all-checked Delivery Record 且 `影响面` 指明核心包源码/脚本时，`实际跑了什么` 必须给出两条 lane（或等价的 `pnpm test` / `pnpm verify:closeout`）；缺失就红；docs-only 不误报。
3. 同步 `docs/engineering/dev-loop.md` / `docs/engineering/testing.md` 与 tasks 模板说明「verify 不是测试」。
4. 为新 gate 写 `tests/checks` 正反例，跑 `test:checks`、`verify`、`openspec:check`。

## 方案与取舍

已查 `openspec:rejected/repo.md`：R-053 反对把局部证据伪装成全量覆盖/扩张全矩阵，本方案不把 e2e 塞进默认 `verify` 或 pre-push，也不触碰 coverage/mutants baseline；R-052 要求 gate 有真实的证明而不是内部 helper 代签，测试走 `tests/checks` 的 openspec gate 自身。选择一个薄的 `verify:closeout` 入口 + Delivery Record 形状门禁；不新建运行日志/第二状态账本。

## 验收标准

- AC1: `pnpm verify:closeout` 顺序执行 verify、test:spec、test:e2e，任一失败非零退出（实测一次成功入口）。
- AC2: closeout gate 对「改动核心包源码、已勾完任务但实际跑了什么缺 test:spec/test:e2e」的 change 报错；两种 lane 都写或写 `pnpm test` / `verify:closeout` 时通过；只改 docs/tools 的 change 不强制。
- AC3: 文档/模板明确写出 verify 与测试的关系、closeout 命令与豁免范围。
- AC4: 新增正反例测试在 `tests/checks` 通过；`pnpm verify`、`pnpm openspec:check` 保持 PASS；无 vendor 改动。

## Change map

- change_count: 1
- changes: 2026-12-20-closeout-test-lane-proof
- why_this_many: 一个 closeout 证据规则与它唯一的手动入口，不拆成命令和门禁两个 change。
- not_split_because: 命令若没有 archive gate 约束不会被调用；gate 若没有单一入口会继续靠人工拼 `verify + spec + e2e`。
- landing_order: 1/1

## 落地关联

- change: `2026-12-20-closeout-test-lane-proof` (archived 2026-12-20)
- AC1: `package.json` (`verify:closeout`) + `tests/checks/verify/verify-entry.test.ts` script assertions; actual `pnpm verify:closeout` PASS (verify 32 gates + test:spec 155/1582 + test:e2e 65/610).
- AC2: `checks/gates/openspec.ts` `closeoutLaneEvidenceErrors` + `tests/checks/openspec/archive-change.test.ts` helper and `checkChangeShape` wiring cases.
- AC3: `docs/engineering/dev-loop.md`, `docs/engineering/testing.md`, `openspec/schemas/bizsim/templates/tasks.md`; `pnpm verify` PASS.
- AC4: `tests/checks/openspec/archive-change.test.ts` + `tests/checks/verify/verify-entry.test.ts`; `pnpm test:checks` = 104 files / 860 tests passed; independent reviewer APPROVED at `e9760c51`.
