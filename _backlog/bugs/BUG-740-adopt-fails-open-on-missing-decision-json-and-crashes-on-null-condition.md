---
status: 修就绪
opened: 2026-12-13
severity: P0
fix: adopt-guard-fail-closed
family: none
---

# BUG-740: H2 bsim decide adopt 在 v12 缺失 assessment/DECISION.json 时 fail-open 放行，且 conditions 含 null 时抛出未捕获 TypeError

## 症状

在 v12 `decision_review` 案件（`reviewed` 阶段，已选 `review_route finalize`）上执行 `bsim decide <run> --type candidate_disposition --option adopt --owner human`：
1. 当 `assessment/DECISION.json` 为正常 `conditional_go` 且含未满足 `critical` 条件 `C-1` 时，命令正确阻断（`bsim: critical guard unsatisfied; adoption requires verified guard evidence (C-1)`）；
2. 当 `instrument.validation.conditions` 数组包含 `[null]` 时，命令抛出未捕获的原生 JS `TypeError` 崩溃退出：`bsim: Cannot read properties of null (reading 'severity')`；
3. 当删除 `assessment/DECISION.json` 后再次执行，命令**返回退出码 0** 并输出 `DEC-004`，直接完成 H2 `adopt` 入账。

违反 `openspec/specs/run/gates/spec.md`（"H2 `adopt` SHALL check `conditional_go` critical guards in `DECISION.json` and fail closed... A case at the current schema SHALL require `assessment/DECISION.json` at `simulated` and later phases"）与 `openspec/specs/run/lifecycle/spec.md`（禁止对非对象 JSON 元素抛出裸 `TypeError`）。

## 根因

1. `packages/bizsim-pack/src/lib/ledger.ts` 中的 `appendDecision` 在检查 H2 `adopt` 护栏时调用 `readJsonObject(runDir, 'assessment/DECISION.json')`，一旦遇到 `status === 'absent'` 即直接忽略护栏检验放行 `adopt`，未区分当前 schema（v9–v12）下 `simulated` 及之后阶段 `assessment/DECISION.json` 的强制存在性；
2. `packages/bizsim-pack/src/lib/brief-core.ts` 中的 `adoptionGuardsOpen` 直接读取 `conditions.filter(condition => condition.severity === 'critical' ...)`，缺少 `isRecord(condition)` 类型守卫，在数组元素为 `null` 或非对象时直接解引用抛出 `TypeError`。

- 边界（boundary）：无 `DECISION.json` 契约的早期 legacy 案件仍须允许按旧口径完成 `adopt`；携带合法已满足 `critical` 条件或显式 `--override-guards --note <非空理由>` 的 `adopt` 仍须成功。
- 证伪观察：在 v9+ 案件 `simulated` 及以上阶段缺失 `assessment/DECISION.json` 或 `conditions` 含非对象元素时，`bsim decide ... --option adopt` 应具名报错退出而非放行或抛出裸 `TypeError`。
- 已查 `openspec/rejected/run.md`：契约明确要求 current schema 的 `adopt` 对 `DECISION.json` 缺失与畸形条件 fail-closed。

## 复现

在 v12 `reviewed` 阶段 `decision_review` 案件先记录 `bsim decide <run> --type review_route --option finalize --owner human`，随后分别执行 `bsim decide <run> --type candidate_disposition --option adopt --owner human`：
1. 对照（`conditional_go` + 未满足 critical guard `C-1`）-> exit 2：`bsim: critical guard unsatisfied; adoption requires verified guard evidence (C-1)`；
2. 将 `instrument.validation.conditions` 改为 `[null]` -> exit 2：`bsim: Cannot read properties of null (reading 'severity')`；
3. 删除 `assessment/DECISION.json` -> **exit 0**，输出 `DEC-004`。

## 本该红的检查

`tests/lib/case/adopt.spec.ts` 仅测试了合法或语法损坏的 `DECISION.json` 与未满足 `critical` 条件，未覆盖“current-schema 案件缺失 `DECISION.json`”与“`conditions` 数组内含 `null` 元素”两条边界。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/cli/commands.spec.ts` :: `bsim decide adopt fails closed on missing DECISION.json at v12 and rejects non-object conditions without TypeError`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

- 代码: `packages/bizsim-pack/src/lib/ledger.ts`, `packages/bizsim-pack/src/lib/brief-core.ts`
- 夹具: `tests/lib/gates/artifact-gates.spec.ts`, `tests/contracts/defensive-coverage.spec.ts`（原先无简报就 adopt 的夹具补成真实简报）
- 测试: `tests/lib/case/adopt.spec.ts`
- 契约: `openspec/specs/run/gates/spec.md`, `openspec/specs/run/lifecycle/spec.md`
