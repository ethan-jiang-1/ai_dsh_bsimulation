---
status: 已结
opened: 2026-12-25
type: Task
review: agent
reviewed: 2026-12-25
reviewer: subagent:reviewer-r9
review_note: 独立复核 APPROVED; AC1: tests/hitl/round9-harness-audit.spec.ts (gzip/output/panel); AC2: tests/checks/gates/baseline-guard.test.ts (CI push 15/15); AC3: tests/lib/run/navigation.e2e.ts + tests/lib/gates/did-settlement.e2e.ts + checks/quality/complexity-budget.json; AC4: tests/checks/eval/eval-runner.test.ts + eval-stats.test.ts; AC5: tests/checks/analyze/defect-class.test.ts + tests/checks/backlog/backlog-move.test.ts; AC6: verify 32 gates PASS, test:spec 1871/1871, test:e2e 664/664, test:checks 1021/1021, mutation 80/80.
---

# Issue: Round 9 harness audit truth: fail-closed shell fence, durable baseline ratchet, legal lifecycle, eval hygiene

## 问题与期望结果

只读体检确认了几类“门禁看起来很硬、实际仍可被短视 Agent 绕过或误读”的缺口：

1. **Lead shell role fence 不是 fail-closed**：`gzip`/`bzip2`/`zip` 不在 `shell.ts` 的 writer 枚举里，`evaluateHostToolGuard` 对 `gzip .../panel/verdicts/cfo.json` 返回允许；同类未知 writer 仍可删改 worker 独占产物。`host-grammar-parsegap` 已第 4 轮仍复发。
2. **baseline ratchet 在 push CI 自比 HEAD**：无 `GITHUB_BASE_REF` 时 `resolveBaselineBase` 回退到 `HEAD`；push 事件没有 PR base，CI 的 `verify` 会拿工作树与同一 commit 比较，提交后的基线放松不会被 CI 抓到。
3. **state 生命周期与 repair 契约**：`validateState` 接受 `phase:'closed'` + `status:'draft_by_agent'`；后续 `did-settlement.e2e` 证明这是 e2e 明确覆盖的 legacy repair state（re-advance closed repairs derived status），不能一刀切拒绝。真正的缺口是 `navigation` 对 closed 非 `accepted_working_view` 都给 `deliver`，让 legacy state 看起来可交付；另外 allowlist 缺显式 approver。
4. **eval hygiene 禁词 predicate 有盲区**：`EXAM_LEAK_RE` 漏 `test`/`judge`/`score`/`candidate`；合成 prompt 实测 `checkEvalHygiene` 返回 `{ok:true}`。LLM judge 目前只禁同厂商，未要求跨厂商盲评或 A/B 顺序互换。
5. **defect-class 统计口径与前提熔断不完整**：同一 `host-grammar-parsegap`，`escape-rate` 近 30 天报 26，`defect-class` 报 5；class gate 只验轮次/升格资产存在，不验“前提已证伪”。

期望：以上缺口都落成可复跑的红→绿测试；未知 shell writer 在 worker-owned 路径上 fail closed；基线棘轮在 PR 与 push 都读 durable base；保留 closed legacy repair 路径但 `navigation` 不再把它当 deliver；allowlist 有显式 approver；eval hygiene 对禁词和 judge 约束可证伪；class 复发计数只有一个可审计出口，第二轮起要求前提证伪。最终跑通相关测试与 `pnpm verify`（32 gates PASS；仅 1 条 pre-existing archive warning，`--strict-warnings` 会退出 1）。

## 当前情况

- `evaluateHostToolGuard` 对 `gzip`/`bzip2`/`zip` 写 `panel/verdicts/cfo.json` 返回 `undefined`；`scanShellWriteTargets` 返回 `{targets:[],unresolved:[]}`。
- `checks/quality/baseline-guard.ts:518-535` 无 PR base 时返回 `HEAD`；`.github/workflows/release-canary.yml:152-154` 只在 PR 事件 fetch base。
- `validateState({...realState, phase:'closed', status:'draft_by_agent'})` 返回 true；`tests/lib/gates/did-settlement.e2e.ts` 明确要求 `bsim advance --to closed` 修复它；`packages/bizsim-pack/src/lib/navigation.ts:104` 却对 closed 非 `accepted_working_view` 都给 `deliver`。
- `probes/eval/fixtures.ts:140-145` 的禁词正则没有 `test/judge/score/candidate`；26 个现有 eval case 目前干净、3 个 negative_control 存在。
- `defect-class` 账面 41 个 recurring class、30 个仍 `seeded`、25 个 ≥3 轮；`host-grammar-parsegap` 第 4 轮后仍有 B1 绕过。

## 未决问题

- none。L4 真实模型/人类走查仍属外部条件，不在本次代码修复范围；不伪造 live eval 结果。

## 下一步

创建单一 OpenSpec 维护变更 `round9-harness-audit-truth`，按“先红→修→绿→快照/文档同步→独立复核→归档”推进。

<!-- 需要预研/调研/实验时先在 _backlog/research/ 开题；结论清楚后，把要做的事显式立成这张 issue，并双向链接。 -->

## 方案与取舍

- 已查 `openspec/rejected/run.md` 的 R-060：不继续扩展开放式静态 Bash 模拟器；用 fail-closed 的受保护路径 mention 判定，而不是继续往 `WRITER_HEADS` 加单命令。
- 已查 `openspec/rejected/repo.md` 的 R-053/R-054：不放松 baseline、不用 `n=1`/未校准 judge 做 ship gate。
- 已查 `openspec/rejected/agent.md` 的 R-014/R-015：不改 worker preset 的工具面，不把完整流程塞进常驻 prompt。
- 单一维护 change 覆盖同一次 harness 体检发现的 gate truth 缺口；产品行为变化用 `x-conforms-to` 对齐现有 `platform/host-boundary` 与 `run/protocol` 要求，不新造 capability。

<!-- 立卡/定性前先查相关域禁区与挂起条件：`pnpm openspec:rejected --domain <domain>` 与 `openspec/triggers.md`；记录命中/排查过的 `R-NNN` 或说明为何未命中。 -->

## OpenSpec 落点

<!-- 待落地前填：直接变成 OpenSpec proposal 的输入；细节留给 change 的 design/tasks。 -->
- capability: `platform/host-boundary`（shell role fence）；`run/protocol`（state 生命周期）；其余 repo tooling/eval 走 `skip_specs: true` + 既有 requirement 的 `x-conforms-to`
- 入口: `evaluateHostToolGuard` / `bsim advance` / `pnpm verify` / `pnpm probe:eval -- --self-check` / `pnpm probe:defect-class`
- 看到: 未知 shell writer 对 worker-owned 路径 deny；push CI 基线放松变红；closed legacy state 仍可 repair 但 navigation 不再给 deliver；allowlist 有 approver；eval hygiene 禁词与 judge 约束可证伪；class 计数口径一致且前提证伪可审计
- 反例: 新测试先对旧树报红；把 `gzip`、closed legacy deliver 假象、合成禁词 prompt、baseline 放松 fixture 作为红样本
- 证据面: `tests/hitl/round9-harness-audit.spec.ts`、`tests/checks/gates/baseline-guard.test.ts`、`tests/lib/run/state-sequence-invariants.spec.ts`、`tests/checks/eval/eval-runner.test.ts`、`tests/checks/analyze/defect-class.test.ts`、`pnpm verify`
- 明确不做: 不改 `vendor/dsh/`；不加 worker 工具面；不新增 Bash 语法分支堆叠；不伪造 live eval/L4；不放松任何 baseline

## 验收标准

- AC1: `evaluateHostToolGuard` 对 `gzip`/`bzip2`/`zip` 写 `panel/verdicts/*.json` 以及 `git clean`/`git restore` 等未知 writer 的 worker-owned 路径全部 fail closed；`cat`/`head` 等只读命令仍允许；`host-grammar-parsegap` 的第 4 轮缺口有永久回归。
- AC2: `resolveBaselineBase` 在无 PR base 的 CI/push 路径不再回退 `HEAD`；解析不到 durable base 时 error；基线放松的 push 复现 fixture 先红后绿。
- AC3: 保留 `closed` + `draft_by_agent` 的 legacy repair 路径（`did-settlement.e2e` 仍绿），但 `phaseSkill` 不再对 closed 非 `closed_unpublished` 状态给出 `deliver`；allowlist 条目含并校验显式 `approver`（可与 owner 为同一人，审批独立性不是字段约束）。
- AC4: `checkEvalHygiene` 拒绝含 `test`/`judge`/`score`/`candidate` 的模型可见 prompt；当前 26 case 仍绿、3 个 negative_control 保留；启用 LLM judge 时校验跨厂商盲评与 A/B 顺序互换。
- AC5: `escape-rate` 与 `defect-class` 使用同一 class 计数口径（至少显式区分 `onDisk`/`sealed`/`allTime`）；class gate 从第 2 轮起要求前提证伪，不能只拿任意存在文件当升格资产。
- AC6: `pnpm verify`（32 gates PASS，1 条 pre-existing archive warning）、相关 `pnpm test:*`、`pnpm probe:eval -- --self-check`、`pnpm probe:defect-class --slug host-grammar-parsegap` 通过；无 `vendor/dsh/` 改动；变更可独立复核后归档。

## Change map

- change_count: 1
- changes: `round9-harness-audit-truth`
- carried_by: none
- why_this_many: 同一次 harness 体检发现的 gate truth 缺口，按一个维护变更闭环，避免多份 change 互相重叠。
- not_split_because: shell/state 是产品侧既有契约的修复，baseline/eval/class 是 repo judge 的 truth 修复；共享同一套“fail closed、可证伪、单一出口”的验收逻辑。
- landing_order: `round9-harness-audit-truth`

## 落地关联

- change: `round9-harness-audit-truth` (archived 2026-12-25)
