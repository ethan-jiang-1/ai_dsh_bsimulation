---
status: 已结
opened: 2026-12-21
type: Task
review: agent
reviewed: 2026-12-21
reviewer: subagent:ab2d2569-6c79-4f9d-b270-6eacabe95d7f
review_note: Independent reviewer APPROVE after blocking-fix re-audit. AC1: tests/contracts/dsh-client-contracts.spec.ts; AC2: tests/lib/run/state-sequence-invariants.spec.ts; AC3: tests/helpers/guard-contract.ts + tests/hitl/guard-contract.spec.ts + tests/lib/README.md + tests/helpers/README.md; AC4: package.json + tests/checks/verify/verify-entry.test.ts + docs/engineering/{testing,dev-loop}.md + openspec/schemas/bizsim/templates/tasks.md + openspec/methods/bug-fix.md + probes/analyze/defect-families.json; AC5: pnpm verify:closeout (32 gates, 170 spec/1653, 68 e2e/644, 106 checks/878) + pnpm test:client:whole (6/46) + pnpm probe:escape-rate -- --families (all 3 round3-* covered)
---

# Issue: Submit-time verification hardening and closeout hygiene

## 问题与期望结果

Round 3 复盘（`_backlog/research/2026-12-21-round3-prevention-retro/`）识别出三类在提交期仍可能漏过缺陷的验证盲区与收口卫生缺口：
1. `tests/contracts/dsh-client-contracts.spec.ts` 只检 `dshIcon`/`PRIMITIVES`/成员调用参数个数与 `SlotMap`，不从真实 `vendor/dsh` 源码自动发现全部客户端服务以校验 `ctx.get('<svc>')`、`export const inject` 及 whole-client 测试中的假服务提供方（`BUG-893` 逃逸面）。
2. `tests/lib/run/state-sequence-invariants.spec.ts` 虽覆盖正常序列与部分点查，但缺乏含故障动作（不可读 `DSH_HOME`、坏失效标记、pack mismatch、拒绝命令与研究审批切换）的确定性 `fast-check` 状态序列 PBT。
3. Guard 六格决策表仍依赖人工 Markdown 填表与口头评审，缺少可执行代码级夹具（`tests/helpers/guard-contract.ts` + `tests/hitl/guard-contract.spec.ts`）直接对生产守卫运行对抗矩阵。
4. `package.json` 的 `verify:closeout` 未包含 `test:checks`（`BUG-923..927` 工具链盲区）；`openspec/methods/bug-fix.md` 缺少构造期三问与耦合 cluster 最小共享 reverse patch 说明；`probes/analyze/defect-families.json` 缺少 3 个 `round3-*` 家族元数据导致 `probe:escape-rate -- --families` 展示裸 `live` 行。

期望通过一个 `--no-spec` 的 OpenSpec 变更（不改对外产品行为）一次性补齐以上提交期验证底座与收口卫生。

## 当前情况

- `tests/contracts/dsh-client-contracts.spec.ts` 未扫描 `vendor/dsh/packages/{client,api}/` 的 `provide` / `super(ctx, ...)` / `declare module '@deepseek-ai/cordis'` / `TypertRemoteNamespaceMap`，也未校验 `src/client/` 的 `ctx.get('<svc>')`、`inject` 或 whole-client 测试中的 fake `.provide` / `makeMinimalPluginCtx({ get })`。
- `vendor/dsh` 已内置 `fast-check`（`tests/helpers/whole-client-harness.ts` 已通过 `createRequire` 复用），零新依赖即可接入 `state-sequence-invariants.spec.ts`。
- `package.json` 中 `"verify:closeout": "pnpm verify && pnpm test:spec && pnpm test:e2e"`，漏掉 `pnpm test:checks`。
- `probes/analyze/defect-families.json` 仅登记至 `BUG-857/858`，3 个 `round3-*` slug（共 46 张归档 bug：`round3-case-truth-hardening` 29、`round3-untrusted-parser-bounds` 10、`round3-shell-guard-bash-semantics` 7）尚未登记元数据。

## 未决问题

无（repo owner 已拍板作为 Track 3 自主落地）。

## 下一步

移至 `待落地` 并创建 `--no-spec` OpenSpec change `submit-time-verification-hardening`。

## 方案与取舍

- 已核查 `openspec/rejected/`（`R-018` 禁止测试中维护影子 allowlist，`R-050` 反对脆弱 prose-regex 检查）与 `openspec/triggers.md`：不使用 `openspec:check` 正则检 Guard Decision Table Markdown，而是落可执行代码夹具 `tests/helpers/guard-contract.ts` + `tests/hitl/guard-contract.spec.ts`。
- 不在 `pre-push` 堆手工逐 guard mutant 或新建常设 owner-pair 登记表门禁；不改 `vendor/dsh` 与产品生产代码。
- 服务发现直接读真实 `vendor/dsh` 源码与生成的 `typert.remote-client.d.ts`，零影子 allowlist。
- `fast-check` 直接经 `createRequire(path.join(ROOT, 'vendor/dsh/package.json'))('fast-check')` 复用，固定 `seed: 20261221`，零新依赖且确定可重放。

## 验收标准

- AC1: `tests/contracts/dsh-client-contracts.spec.ts` 从真实 `vendor/dsh` AST 自动发现客户端与 `remote.*` 服务集合（含断言 `inputActions` 不在集合中），校验 `packages/bizsim-pack/src/client/` 的 `ctx.get('<svc>')` 与 `export const inject`，校验 `tests/contracts/dsh-whole-client-*.vitest.ts` 与 `tests/helpers/whole-client-harness.ts` 中的 fake `.provide` / `makeMinimalPluginCtx` / `makePluginCtx` `get` 映射，并附负向对照测试（捕获 `ctx.get('inputActions')`、`provide('inputActions')`、`reflect.provide('inputActions')` 与 fake `get` 分支）。
- AC2: `tests/lib/run/state-sequence-invariants.spec.ts` 引入固定种子 `seed: 20261221` 的 `fast-check` 故障注入状态序列 PBT（覆盖 `present_fresh`、`rerun_normal`、`rerun_unreadable_home`、`corrupt_invalidation_marker`、`pack_mismatch_refusal`、`attempt_publish`、`research_cycle`），每步断言 `assertDerivedViewsAgree`、拒绝不落盘与陈旧证据不可发布。
- AC3: 新增可执行 Guard Contract Harness（`tests/helpers/guard-contract.ts`）与 `tests/hitl/guard-contract.spec.ts`（覆盖 6 个标准格 + `symlink` + `unreadable`，接入 `answersWriteDecision`、`webEgressDecision`、`checkAgentPack`、`presentEvidenceInvalidation`，并附 fail-open 负向对照测试），同步更新 `tests/lib/README.md` 与 `tests/helpers/README.md`。
- AC4: `package.json` 的 `verify:closeout` 并入 `pnpm test:checks`，同步更新 `tests/checks/verify/verify-entry.test.ts`、`docs/engineering/testing.md`、`docs/engineering/dev-loop.md`、`openspec/schemas/bizsim/templates/tasks.md`；更新 `openspec/methods/bug-fix.md`（Step 5 构造期三问、Step 6 耦合 cluster 共享最小 reverse patch 与 guard harness 交叉链接）；补齐 `probes/analyze/defect-families.json` 中 3 个 `round3-*` 家族元数据（`probe:escape-rate -- --families` 均为 `status=covered`）。
- AC5: 通过 `pnpm verify:closeout`（含 `verify` + `test:spec` + `test:e2e` + `test:checks`）、`pnpm test:client:whole` 与独立 subagent reviewer 复核。

## Change map

- change_count: 1
- changes: submit-time-verification-hardening
- why_this_many: 全部为测试底座、验证入口与治理文档加固（无对外产品契约变化，`--no-spec`），共享一次 `verify:closeout` 与独立复审。
- not_split_because: 同一预防目标（Track 3 提交期验证强化与收口卫生），范围清晰且零生产行为改动。
- landing_order: 1/1

## 落地关联

- change: `submit-time-verification-hardening` (archived 2026-12-21)
