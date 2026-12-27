---
status: 已结
opened: 2026-12-27
type: Task
review: agent
reviewed: 2026-12-27
reviewer: subagent:a59181de-423e-4848-bea6-ffed21f02b74
review_note: AC1: packages/bizsim-pack/specimens/cafe-payback/{state.json,RUN_RECORD.md,CURRENT.md} + tests/lib/cockpit/specimen.spec.ts; AC2: checks/gates/pack.ts + tests/checks/gates/round8-pack-gate-truth.test.ts; AC3: docs/architecture/{run-state,data-and-storage}.md + tests/contracts/doc-contract.spec.ts; AC4: R-028 boundary preserved for legacy fixtures and runtime/ cases (specimen-schema-parity-and-version-governance)
---

# Issue: 随包标杆样本追平 v14、pack 门禁防漂移与格式版本治理

> 来源研究：[2026-12-26-case-format-version-and-example-upgrade](../research/2026-12-26-case-format-version-and-example-upgrade/README.md)

## 问题与期望结果

当前运行契约已升级至 `RUN_SCHEMA_VERSION = 14`（`SUPPORTED_SCHEMA_MIN = 7`），但随包只读标杆样本 `packages/bizsim-pack/specimens/cafe-payback` 仍停留在 `v12`，架构文档 `docs/architecture/run-state.md` 与 `docs/architecture/data-and-storage.md` 仍写着 `v12` / `v7..v12`，且发布/校验门禁缺少随包标杆样本版本与 `RUN_SCHEMA_VERSION` 同步约束。

期望结果：
1. 随包标杆样本 `cafe-payback` 追平 `v14`（`state.json`、`RUN_RECORD.md`、派生 `CURRENT.md`），通过全部 14 项 `SPECIMEN_GATES` 与 `v14` `crossCheckBrief`。
2. 在既有 `checks/gates/pack.ts`（零新增门禁，`GATE_LIST` 保持 32）中复用 `RUN_SCHEMA_VERSION` 与 `resolveBundledSpecimen` 校验随包标杆样本版本与门禁有效性。
3. 将四类资产分级策略、三层版本治理与 `bsim migrate-case` 诚实边界写入 `docs/architecture/run-state.md` 和 `docs/architecture/data-and-storage.md`，并加文档一致性断言防止再次倒挂。
4. 严格遵循 `R-028`：仓库旧版兼容夹具（`v7`/`v11`）及本地 gitignored `runtime/` 运行例子保持原样，不静默原地自动迁移。

## 当前情况

- `cafe-payback` 内容已包含完整的 `v13`（`gaps[].basis_ref`、`change[].metric_id`）与 `v14`（`basis_refs`、`bp_only`）字段；临时副本将 `run_schema_version` 升至 `14` 并重算 `CURRENT.md` 后实测 14 项门禁与 `crossCheckBrief` 全绿。
- `tests/lib/cockpit/specimen.spec.ts` 此前用人工覆盖 `{ ...readState(), run_schema_version: 13 }` 验证 `crossCheckBrief`，而非直接用样本自身状态验证。
- `docs/architecture/run-state.md` 与 `docs/architecture/data-and-storage.md` 存在多处 `v12` / `v7..v12` 滞后表述。

## 未决问题

- none（Q1–Q4 已在来源研究中定性）

## 下一步

移至 `待落地` 后创建单个 OpenSpec change `specimen-schema-parity-and-version-governance`（`platform/distribution`），按 RED（`pack` 门禁对当前 `v12` 样本报红）→ GREEN（升级样本 + 补测试 + 对齐文档）→ 独立评审 → `verify:closeout` → 归档 change/issue/research。

## 方案与取舍

- 已核对 `openspec/rejected/run.md`（`R-028`）与 `openspec/triggers.md`（`T-028`）：严禁静默原地迁移或伪造历史案件语义证据，`bsim migrate-case` 保持诚实 copy-forward；旧版兼容夹具与本地 `runtime/` 例子保持不变。
- `GATE_LIST <= 32`：不新增第 33 道门禁，防漂移逻辑直接并入既有 `checks/gates/pack.ts`（`checkPackStatic`），复用 `RUN_SCHEMA_VERSION` 和 `resolveBundledSpecimen`，不造影子校验器。

## OpenSpec 落点

- capability: `platform/distribution`
- 入口: `pnpm verify`（`pack` 门禁）、`GET /bizsim/projection?specimen=cafe-payback`、`docs/architecture/run-state.md`、`docs/architecture/data-and-storage.md`
- 看到: `cafe-payback` 为 `v14` 且通过全部 14 项门禁与 `crossCheckBrief`；`pack` 门禁拒绝任何版本落后于 `RUN_SCHEMA_VERSION` 或校验失败的随包标杆；架构文档一致表述 `v7..v14` 与四类资产/三层版本治理规则。
- 反例: 将 `specimens/cafe-payback/state.json` 退回 `v12`、写入非空 `session_id` 或删去 `specimens/`，`checkPack` 必须变红；架构文档出现 `RUN_SCHEMA_VERSION is now 12` 或 `supports v7..v12`，`doc-contract.spec.ts` 必须变红。
- 证据面: `tests/checks/gates/round8-pack-gate-truth.test.ts`, `tests/lib/cockpit/specimen.spec.ts`, `tests/contracts/doc-contract.spec.ts`, `tests/contracts/cockpit-charts-whatif.spec.ts`
- 明确不做: 不修改 `vendor/dsh/`；不新增第 33 道门禁；不改 `bsim migrate-case` 语义；不触碰 `tests/fixtures/legacy-homes/v7-case`、`tests/fixtures/consistency-known-bad` 或本地 `runtime/` 运行例子。

## 验收标准

- AC1: `packages/bizsim-pack/specimens/cafe-payback/{state.json,RUN_RECORD.md,CURRENT.md}` 追平 `RUN_SCHEMA_VERSION`（`14`），`tests/lib/cockpit/specimen.spec.ts` 直接断言版本相等并直接验证 `crossCheckBrief`。
- AC2: `checks/gates/pack.ts` 复用 `RUN_SCHEMA_VERSION` 与 `resolveBundledSpecimen` 强制校验随包标杆（零新增门禁），`round8-pack-gate-truth.test.ts` 含版本回退、`session_id` 泄漏、`specimens/` 缺失故障注入测试。
- AC3: `docs/architecture/run-state.md` 与 `docs/architecture/data-and-storage.md` 更新至 `v7..v14` 并记录四类资产分级策略、三层版本治理与 `migrate-case` 诚实边界，`tests/contracts/doc-contract.spec.ts` 断言版本范围同步。
- AC4: 仓库旧版兼容夹具与本地 `runtime/` 运行例子按 `R-028` 保持原样未修改。

## Change map

- change_count: 1
- changes: specimen-schema-parity-and-version-governance
- why_this_many: 单一契约面（`platform/distribution` 随包标杆样本版本一致性与防漂移门禁），相关文档与单测服务同一防漂移契约。
- not_split_because: 样本升级、门禁断言与架构文档必须原子同步，否则 `pack` 门禁或 `doc-contract` 会红灯。
- landing_order: specimen-schema-parity-and-version-governance

## 落地关联

- change: `specimen-schema-parity-and-version-governance` (archived 2026-12-27)
