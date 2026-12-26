---
topic: shape-issue-consolidation-audit
intent: shape-runtime-contracts spine 的完整 change 设计：4 个 change 的边界、决定、验收、兼容与落地顺序；本轮只设计，不写代码
---

# Shape runtime contracts — 设计（4 个 change）

> 对应 issue：[2026-12-27-shape-runtime-contracts](../../_archive/issues/2026-12-27-shape-runtime-contracts.md)。
> 本设计合并了旧 `w1a`、`w1b` 与 `shell seam` 的内容（原卡在 `_backlog/_archive/issues/`）。
> **状态：设计完成，未开 change、未写代码。** 下一步由 owner 点头后 `待落地` → `openspec:new`，一次一个 active change。
> 2026-12-26 复查已撤掉三个旧断言：`<v7` 不是死分支（移出范围）、`isSupportedSchemaVersion('abc')` 不可达（不修）、`.json() as` 是 12 处（不是 14）。

## 目标 / 非目标

把「运行态事实有多份形状」逐个收成一份，且**不改 `v7..v14` 的读取行为**。

非目标：不删 `<v7` 旧行为、不迁旧案、不引外部 schema 库、不加第 33 道门禁、不做全仓 no-circular/layering。

## Change map

| 顺序 | change | class | capability（delta） | 吸收的旧内容 |
|---|---|---|---|---|
| 1 | `cockpit-contract-truth` | contract | `cockpit/projection`, `artifacts/decision-brief` | w1a 1–4 |
| 2 | `state-truthful-types` | contract（skip_specs / conforms-to） | —（refactor） | w1b 1–3 |
| 3 | `write-path-atomicity` | contract | `run/lifecycle`, `run/protocol` | w1b 4 |
| 4 | `shell-touch-seam` | contract（skip_specs / conforms-to） | —（refactor，`platform/host-runtime`） | shell seam |

- `change_count: 4`；`landing_order` 就是这个顺序。
- 为什么不并成 1 个 change：`cockpit-contract-truth` 的 2 个 capability + 4 个 requirements 已吃满 envelope；state types 是另一组 capability；write-path 要动 lifecycle；shell 是 host-runtime 的独立契约面。**按 capability/landing 边界拆，不按文件拆**。

---

## 1 · `cockpit-contract-truth`（w1a 全量）

### 范围

Host↔Client DTO 单源 + 客户端 `.json()` 运行期窄化 + `?detail` 校验 + `_run-settings` 单源/锁 + `DECISION.json` 的 `ValidatedBrief`。

### 已定决策

1. **唯一 DTO 家 = `src/shared/contracts.ts`**。它已经是 host/client 共用的 zero-node 层；host 的 `RunProjection`/`ProjectionData`/`ProjectionBrief` 改为从这里的共享声明派生，client 从同一处 import。**不新增 converter 文件**；`buildProjection()` 的返回必须结构满足共享 `ProjectionData`。
2. **把 `breaker` 归 producer**：`cockpit/routes.ts:424-425` 的临时 spread 移入 `buildProjection()` 的产出（或 `RunProjection` 的新字段）。`ProjectionData` → `RunProjection` 的「可赋值」由编译期断言锁定。`ProjectionBrief` 与 `DecisionBrief` 的关系同样结构要求：wire 用共享 `ProjectionBrief`，内部 gate 可保留 `DecisionBrief`。
3. **不引入可辨识联合** `NoRunProjection | ActiveRunProjection`（本轮不预付）：保留现有可选字段，收口为共享声明。需要联合时不在这一个 change 里做。
4. **运行期窄化**：12 处 `response.json() as T` 改为同一零依赖 helper（内部实现，可放 `client/contract/`）；只校验 wire 所需必填字段，失败走现有 error 路径（不吞错）。**不引 Zod（R-003）**。数量按当前 12 处，不写死旧 14。
5. **`?detail=bogus` → 400**（稳定 code，如 `invalid-detail`）。`routes.ts:612` 的 `isRecord(payload) ? payload : {}` 在已证明是 object 后去掉兜底。`readPostJsonObject` 的 BUG-1208 修复不动。
6. **`_run-settings` 单源 + workspace-level 锁**：`RunSettings` 一份（存活 `src/shared/contracts.ts` 或 `lib/run-settings.ts`，另一处 type 删/别名）；`writeRunSettings()` 在锁内「read → merge → normalize → tmp → rename」。锁挂在 workspace/run-set 级（如 next to `_run-settings.json` 的 lock 文件），**不能**复用 run 级 `withLock(runDir)`。本轮不引入 async 退避路径；沿用现有同步锁原语，2s 上限有无阻塞风险在 change design 的 risk 里记录。
7. **`ValidatedBrief` 单一解析器**：返回强类型对象；`readBrief`/`validateBrief` 的旧入口改调它。`v7..v12` 的 `dissent`/`criterion`/`ask.recommended` alias 在该单一路径做**只读归一化**（不写回）；`v13+` 严格。必须以 v7..v14 现有样本回放为验收（R-028）。
8. **不触碰 `readBrief`/`validateBrief` 的外部语义之外的部分**：既有 `missing`/`errors` 文案、gate 报错保持可读；不改变 brief schema 版本。

### 验收（change 级）

- AC1: 一份共享 DTO 同时被 host producer / client consumer import；`ProjectionData` 可由 `buildProjection()` 直接赋值（编译期），`cockpit-surface-parity.spec.ts` 的 4 个手写 mapper 删掉且改喂真实 payload。
- AC2: 12 处 `.json()` 均经运行期窄化；非法 JSON/shape 走 fail-closed；`?detail=bogus`→400。
- AC3: `_run-settings` 单一 `RunSettings` 类型 + workspace 锁；两个并发 writer 测试不丢更新；`RunSettingsDto` 消失。
- AC4: `ValidatedBrief` 单一路径；`brief-*` 的重复 `Record<string, unknown>` 过滤清零；`v7..v14` 样本回放全绿。
- 负面：不得改变合法请求的响应 JSON 字段/HTTP 状态（仅新增对非法 `detail` 的 400）。

### 风险 / 兼容

- **wire JSON 不变**是硬条件：先 snapshot 当前合法响应，再改 producer。
- 客户端 12 处分布 8 个文件，逐处需要最小 validator；缺字段的旧数据可能要允许 optional（由 `ProjectionData` 的 existing optional 决定）。
- 不改 `state.json` schema 版本；不改 `vendor/dsh`。

---

## 2 · `state-truthful-types`（w1b 1–3）

### 范围

`ArtifactSink` expando、`Number.MAX_SAFE_INTEGER` 哨兵、布尔/可选大杂烩、重复 `assertNever`、硬编码 `BIZSIM_WEB_*` 错误码、`getHostService()`、零调用死 API（`deriveCurrent`/`NEXT_ACTION`、`invalidatePresentEvidence`、`RunSettingsDto` 之外的类型等）。
**不含** `<v7` 分支（见「移出范围」）也**不含**并发（下一个 change）。

### 已定决策

- `ArtifactSink`（只活在 `cockpit/projection.ts`，3 处）改用 `{ readErrors: string[]; gateErrors: string[] }`；`projection.ts` 内部接线随改。
- `Number.MAX_SAFE_INTEGER` 哨兵（`ask-receipt.ts` 3 文件）改为**可辨识联合**（有值 / 永不）；保语义不变。
- 布尔/可选大杂烩逐个按实际元组改：`WorkspaceCasesRow`、`ProjectionPublishState`、`CashflowPeriodInput`、`CashflowStrategySummary`、`ResolveRunResult`、`EnterSessionResult`、`CliCommand`、`RunGateResult.legacy`。
- `assertNever` 归一到 `src/shared/contracts.ts` 一处；补到 `value.ts:46`、`cockpit/process.ts:501`、`client/contract/stage-spine.ts:37`。
- `egress.ts` 14 个 `BIZSIM_WEB_*` 收入 `BIZSIM_ERROR_CODES`；`getHostService()` 一次校验，替换 `host/workspace.ts`+`cockpit/routes.ts` 约 40 处 `as`。
- **死 API 删除**：`deriveCurrent`/`NEXT_ACTION`（4 个测试文件 + `module-surface.spec.ts:15` pin 一起改）、`invalidatePresentEvidence`（0 调用）、`CaseRootPath`/`WorkspaceRootPath`/`IngestFileStatus` 等未用类型、幽灵 `state.parent_run`。`isSupportedSchemaVersion` 的 `unknown` 签名不改（不可达、而且 `true` 是 intended）。
- **class**: contract；`skip_specs: true` + `x-conforms-to`（内部等价重构）；如果评审认为某些行为面需要 spec，再在 change 里补最小 delta。

### 验收

- `pnpm verify`、`pnpm test`、`pnpm test:mutants`（含 M 位点同步）全绿。
- 被删 API 的引用清零（`rg` 无生产/测试引用）；surface pin 与 4 个测试文件同步。
- 构造式联合有穷尽检查；`ArtifactSink` expando 不存在。

### 风险

- 死 API 删除的测试面已点明（`deriveCurrent` 4 文件 + surface pin）；逐项删、不批量。
- **不要**动 `<v7` 分支：9 个测试/10 处 fixture 仍断言旧行为（含 M11 变异体杀手）。若删：另开 `run/legacy` 问题、要改 spec + 测试 + 决定 drop 旧行为。

---

## 3 · `write-path-atomicity`（w1b 4）

### 范围与已定决策

- `settings` 的 workspace 锁在 `cockpit-contract-truth` 已落 → 本 change 不再重复。
- `setup.json`：no-lock read-modify-write → 在 registry 目录/文件级锁内写（跨平台用同目录 lock），写临时文件 + rename。
- `assertContainedInbox()` 调 `validateIngestManifestShape()`（当前缺口）；`_inbox-*` 的 4 处写入改 `writeTransaction`/原子写；`view-sessions`/`reset-sessions` 原子化。
- `rerun` 与 `present`/`ask` 追加竞态：统一在同一个 case lock 内完成「截断+追加」；锁顺序无死锁。
- `retry-breaker` 指纹移除 `mtimeMs`（用 inode/内容 hash）。
- **class**: contract；delta 归属 `run/lifecycle` + `run/protocol`。

### 验收

- 每个竞争用一个可复现 fault-injection 测试证明；故障条件下 state/inbox 文件不变或可恢复。
- `assertContainedInbox` 的畸形 manifest 测试先红后绿。
- 无锁/原子写已有门禁（`document-only` radix）不退化。

### 风险

- 锁要在同一个 case/workspace 级；不要新造第二套 lock 原语，复用现有 `withLock`/lockfile 模式。
- 跨平台（Windows）测试：用 `node:path`/portable path，不要 OS hardcode。
- 不与 `cockpit-contract-truth` 的 settings 锁混为同一个 change；两者同一 land 顺序但是不同契约面。

---

## 4 · `shell-touch-seam`（02 的 Strong 候选）

### 已定设计

- 把 `shellCommandTouchesProtected`（`egress.ts:1229-1321`）的整段 traversal 归 `lib/shell.ts`。**对外只留一个查询**：
  `shellTouchesPath(command, { cwd, cases, matches: (statement, cwd) => boolean }): boolean`
  （名字/参数可在 `openspec:new` 时微调，边界不变）。
- egress 传「受保护路径」谓词 + 保留 protected 清单与拒绝文案；role-guard 传 worker path predicate；trace-log/tamper-audit 的 `shellWriteTargets` 作用保持不变，但收进 shell module。
- **界面收小**：`shell.ts` 29 个 export 里 18 个被 egress 用的语法原语改为内部（尤其是 `shellStatements`、`shellHeredocParts`、`shellPipelines`、`shellScriptFilesOfStatement`、`shellStageOutputText`、`sedWriteTargets` …）。测试改穿公开决策（`shellEgressDecision`、`answersWriteDecision`、新 query）。
- **行为必须是等价**：对 `tests/hitl/*`、`egress.spec.ts`、`bash-differential.e2e.ts` 的 allow/deny 逐条不变；先拿现 oracle 差异测试；`fail-closed` 不降级。
- **不做**：不扩静态 Bash 语法（R-060）；不做全仓 no-circular/layering。
- **class**: contract；`skip_specs: true` + `x-conforms-to: platform/host-runtime::<existing requirement>`（refactor，行为不变）。

### 验收

- `shell.ts` 的公开 export 明显减少（按最终名单）；`hitl/egress.ts` 不再 import tokenizer 原语。
- `tests/hitl/shell-parser-edge-cases.spec.ts` 的 9 个内部 helper 断言迁到 `shellEgressDecision`/query；`round8-shell-guard.spec.ts` 的 `shellHeredocParts` 直测迁移。
- `bash-differential.e2e.ts` 全绿。

### 风险

- 26 个 commit 的高热区：landing 前必须重放全部 shell tests；不要和别的 change 同一个 commit。
- interface 选择是 owner 的：本设计给的是建议 shape，**等 owner 点头**（或者 owner 要求 Design It Twice）。

---

## 落地顺序与门

`cockpit-contract-truth` → `state-truthful-types` → `write-path-atomicity` → `shell-touch-seam`。一次一个 active change；前一个 closeout 后下一个才 `openspec:new`。

- 每个 change 先写 characterization 测试（固定既有行为）再改。
- 不改 `vendor/dsh`；不改 `v7..v14` 读路径；不动 `<v7` 分支。
- 每一步跑：目标测试 lane + `pnpm verify:fast`。
