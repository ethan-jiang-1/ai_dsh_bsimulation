---
topic: shape-issue-consolidation-audit
intent: 记录 2026-12-26 对 7 张推敲中 issue 的覆盖矩阵与兼容重查：<v7 分支、isSupportedSchemaVersion、response.json 计数、死 API 与 settings 锁的实锤
---

# 2026-12-26 兼容重查台账

> 基线 `810e8ca3`（2026-12-26）。只读；`pnpm test` 未跑（只跑文档 gate，见 §8）。
> 命令在仓库根执行。本文的数字均来自 2026-12-26 当前树。

## 1. 当前 7 张 `推敲中` 卡

`ls _backlog/issues/2026-12-26-*.md` 7 张（另有 README）：

- shape 6：`shape-w1a-http-dto-settings-and-brief-parser`、`shape-w1b-constructive-types-dead-api-and-locks`、`shape-w2-organic-eval-explain-and-blind-ab`、`shape-w3a-bsim-levers-cli-hints-and-surface-split`、`shape-w3b-subagent-receipts-journal-and-h1-freeze`、`shape-w4-test-debt-mutants-and-review-binding`
- 02 的 1：`deepen-shell-touch-seam`

状态：`grep '^status:' _backlog/issues/2026-12-26-*.md` → 全部 `推敲中`。6 张 shape 的 Change map 均 `change_count: pending`、`changes: none`；shell 卡没有 Change map。**没有 `待落地`，没有 active change**。

分组建议（主报告 §2）的「覆盖」按旧卡整张归入：

| 新 spine | 吸收旧卡 |
|---|---|
| `shape-runtime-contracts` | w1a, w1b, deepen-shell-touch-seam |
| `shape-agent-delivery` | w3a, w3b |
| `shape-evidence-harness` | w2, w4 |

## 2. `< v7` 分支：不是「不可达」

### 2.1 测试仍显式设置 v1..v6

```
rg -n "run_schema_version\s*(=|:)\s*['\"]?[1-6]\b|runSchemaVersion\s*[=:]\s*[1-6]\b" tests --glob '*.ts' | grep -v openspec-flow
```

→ **10 行 / 9 个测试文件**：

| 测试文件 | 行 | 值 | 它要什么 |
|---|---|---|---|
| `tests/hitl/egress.spec.ts` | 274 | 1 | web egress 仍在 secret/restricted 源上 deny |
| `tests/contracts/defensive-coverage.spec.ts` | 112 | 4 | `checkBrief` 旧案 `legacy: true` |
| `tests/lib/case/compat.e2e.ts` | 46,130 | 6 | 区间外 fail-closed（`v7..v14` 文案） |
| `tests/lib/run/lock-internals.spec.ts` | 391 | 6 | 区间外仍拒 mutate |
| `tests/lib/run/review-route.spec.ts` | 21 | 2 | `runSchemaVersion: 2` 的 rule 不适用 |
| `tests/lib/gates/iteration-binding.e2e.ts` | 127 | 3 | v3 不适用 v4 的 PEV source binding（注释：**M11 变异体杀手**） |
| `tests/lib/gates/did-settlement.e2e.ts` | 125 | 4 | legacy register 的 claim-only 规则 |
| `tests/lib/cockpit/projection-v9.spec.ts` | 154 | 1 | 不支持 schema → `incompatible` |
| `tests/lib/gates/scenario.spec.ts` | 266 | 5 | legacy 场景 gate 通过 |

另有 `tests/checks/gates/openspec-flow.test.ts:1746`：这是一条文本用例（spec 污染扫描的 `run_schema_version: 5` 示例），不是 state fixture，不计。

### 2.2 代码里的 <7 阈值也不止 9 个

```
rg -n "(?:version|Version)\s*[<>]=?\s*[1-6]\b" packages/bizsim-pack/src packages/bizsim-pack/scripts --glob '*.ts' | grep -v shared/methods
```

→ **14 行 / 10 文件**，含：`hitl/egress.ts:1597`、`lib/decisions.ts:229`、`lib/gates/basis.ts:259`、`scripts/bsim/commands/rerun.ts:28`、`lib/gates/assessment.ts:201,217`、`lib/gates/final.ts:321`、`lib/gates/pev.ts:459`（v4/v7/v14）、`lib/methods/what-if.ts:677`、`lib/digest.ts:57,58,65,68`、`lib/state.ts:438`、`scripts/bsim/commands/lifecycle.ts:240`。
另有 `lib/gates/phase-gates.ts:18-27` 的 `GATE_MIN_SCHEMA` 有 5 个 <7 的值（record 1、sources 2、frame 3、authorize 3、review 3）。
`SUPPORTED_SCHEMA_MIN = 7` 在 `lib/state.ts:49`。

**读法**：`v1..v6` 不在 support 承诺里（`run/legacy` 只写 v7/v8 等），但**测试确实在断言旧行为**；删分支要重写这 9 个文件（含变异体杀手）并决定「不再维护旧行为」的 spec 变更。**不能叫"零风险死代码"**。主报告建议把这条从 W1B 的本轮范围移出、等 owner 单独拍板。

## 3. `isSupportedSchemaVersion('abc') === true` 不可达，且 `true` 是 intended

- `readState`（`lib/state.ts:339`）：`if (!validateState(state)) throw new Error('state.json must be valid')`。
- `validateState`（`lib/state.ts:438`）：`typeof state.run_schema_version !== 'number' || !Number.isInteger(...) || ... < 1` → throw `'run_schema_version must be a positive integer'`。
- `isSupportedSchemaVersion` 的定义（`:151-155`）：非 number/非整数返回 `true`（注释："or unversioned legacy"）。
- 唯一调用点 `assertAgentPackCompat`（`:176`）→ 其 3 条通路是 `withGuardedCaseLock` / `mutateStateWithAudit` / `gates/agent-pack.ts:37`，都先 `readState`。
- `effectiveStateSchemaVersion` 在无 version 时回退 `recordSchemaVersionOf`（可返回 `null`）→ `isSupportedSchemaVersion(null) === true` 是「无版本 legacy」的既有语义。

→ 无「非数字垃圾穿透」的路径；不要作为漏洞修，也不应写进 AC 反例。

## 4. `response.json() as` 现在是 12 处，不是 14

```
rg -n "response\.json\(\)\s*as" packages/bizsim-pack/src | wc -l   # 12
```

文件分布：`client/contract/actions.ts` 3、`settings.ts` 2、`store.ts` 2、`format.ts` 1、`intake-actions.tsx` 1、`settings-sync.ts` 1、`studio-store.ts` 1、`client/decision/brief.tsx` 1。旧文写 14（05 研究当时）；新 issue 的数字要改。

## 5. 死 API / 旧类型的实际引用面

| 断言 | 复查 | 证据 |
|---|---|---|
| `deriveCurrent` 零生产调用 | 是，但 **4 个测试文件**依赖 → 删除会动它们 | `tests/lib/run/state.e2e.ts`、`tests/lib/run/state-sequence-invariants.spec.ts`、`tests/lib/run/phase-graph.spec.ts`、`tests/contracts/module-surface.spec.ts:15`（surface pin） |
| `invalidatePresentEvidence` 0 调用 | 是（只在 `lib/present-receipt.ts:192` 定义；生成 d.ts 外无引用） | `rg -l invalidatePresentEvidence` → 仅 own file |
| `RunSettingsDto` 0 调用 | 是 | 只在 `shared/contracts.ts:453` |
| `ArtifactSink` expando | 只在 `cockpit/projection.ts` (`:190,200,207,829`) | 局部实现，暂无外泄 |
| `Number.MAX_SAFE_INTEGER` 哨兵 | 3 个文件命中 | `ask-receipt.ts` 等 |

`isSupportedSchemaVersion` 的 `unknown` 参数也出现在 surface pin（见 §3）。

## 6. `writeRunSettings` 只有一处 caller，没有锁

```
rg -n "writeRunSettings\(" packages/bizsim-pack/src packages/bizsim-pack/scripts
# cockpit/routes.ts:898  （唯一）
```

`writeRunSettings()` 在 `lib/run-settings.ts:276-340`，流程：`validate → readRunSettingsResult → merge → normalize → write tmp → rename`，中间没有 `withLock` / `withGuardedCaseLock`。`withLock(runDir)` 锁的是单个 run 的锁文件；settings 是 workspace 级（`runs/_run-settings.json`），**不能复用**。这条要在 design 里先定义 workspace-level lock 或等价的并发策略；还要处理 sync `Atomics.wait` 的阻塞问题（最长 2s）。
相关漂移：`RunSettingsDto`（0 caller）、`lib/run-settings.ts` 的 `RunSettings`、`client/contract/types.ts` 的三处声明并存。

## 7. DTO 不是可赋值关系（统一方向要防假绿）

- host `cockpit/process.ts:45`：`last: string | null`；client `client/contract/types.ts:268`：`last: string`。
- `cockpit/projection.ts:95` `RunProjection` **没有** `breaker`；`cockpit/routes.ts:424-425` 在 HTTP payload 里临时 spread `breaker`；`shared/contracts.ts:446` 的 `ProjectionData` 才有这个字段。
- `projection.ts:112` 的 `brief` 是 `DecisionBrief | null`；客户端侧是 `ProjectionBrief | null`（`contracts.ts:248`），二者无类型链接。
- `tests/contracts/cockpit-surface-parity.spec.ts:132,242,299,331` 的四个手写 mapper（`toClientBrief`/`toClientProjection`/`toClientProcess`/`toClientStudio`）存在。
- 以上说明「把类型挪到 shared」只是起点，**必须保证 producer 结构满足、不新增 converter**；否则是假统一。

## 8. 本轮跑了什么、没跑什么

- 跑过：`pnpm openspec:check`（文档形状）、`pnpm verify:fast`（30 gates，skip pack-artifact/pack-install）。
- 没跑：`pnpm test`、`pnpm test:mutants`、live eval。
- 没改：任何 issue 卡（7 张原样）、任何源码、任何 openspec；也没跑 Design It Twice。
- 没做：逐条重审 05 研究 34KB 正文的每一条证据（沿用 05 的台账）；只重点复核要合并/要删会踩到的兼容雷。
