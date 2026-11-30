# Proposal: 2026-11-30-dsh-test-doctrine-internalization

## Why

本仓是 DSH 插件开发仓；DSH 的测试策略（`vendor/dsh/docs/testing.md`、`vendor/dsh/packages/AGENTS.md`、15 篇消化专题）是反复敲打后的成熟经验。对照后骨架已对齐（车道文法、HMR-safety、负控、verify-the-world、mutant 基线、可见跳过、hermetic home、test-support 7 包用 6 包），但 DSH 的**决策流**没有机械投影进本仓的交付账本：`docs/engineering/testing.md` 没有五级证据台阶表，Delivery Record 只问"哪条断言会红"不问"失败类是什么、为什么选这一层"，场景树没有 `AGENTS.md`，pack README 没有 Known Limitations。结果是今后加测试资产时仍靠人记得规矩。源卡：`_backlog/issues/2026-11-30-dsh-test-doctrine-internalization.md`（G1–G7）。

## 可观察断言

- 入口: 作者在 `openspec/changes/<id>/tasks.md` 填 Delivery Record；`pnpm verify`（`openspec`、`docs` 门）与 `pnpm test`（`tests/checks/test/lane-ssot.test.mjs`、`tests/checks/gates/` 下的 readme-limitations.test.mjs）。
- 看到: Delivery Record 多了 `失败类`/`选层理由`/`台阶` 三个必填字段，缺一则 `openspec` 门红；`docs/engineering/testing.md` 列全五级台阶（导出形态守卫 / 行为 spec / 注册生命周期 / REAL composition / 组装转录），每级要么指向一个本仓资产路径、要么带显式 `缺口:` 行，缺一则 `lane-ssot.test.mjs` 红；`snapshots/` 根的 AGENTS.md 存在并声明场景树规则；`packages/bizsim-pack/README.md` 含 `## Known Limitations and Deferred Work` 且至少一条 bullet，缺则 `readme-limitations` 门红。
- 反例: 从 `tasks.md` 删掉 `选层理由:` 一行 → `openspec` 门红；从 `testing.md` 删掉"组装转录"一行 → `lane-ssot.test.mjs` 红；删掉 pack README 的 Known Limitations 标题 → `readme-limitations` 门红。恢复后三者皆绿。

## What Changes

- `docs/engineering/testing.md`：新增"Evidence ladder for the pack"（五级台阶 × 失败类 × 资产路径 × 显式缺口）与"Pick the lane by failure class"（失败类 → 最低可见层 → 为什么不是更低一层 → 负控形态）两节；"Visible skip" 规则补"前置条件探针必须与用例同一判据"；"Kill-rate baseline" 旁登记分布自检（lane test time 占比 + 每条 e2e 一句 `unit-blind-spot`）。
- `openspec/schemas/bizsim/templates/tasks.md` Delivery Record 增 `失败类:`、`选层理由:`、`台阶:`；`openspec/schemas/bizsim/schema.yaml` 的 Delivery Record 说明同步；`checks/gates/openspec.mjs` 在 `x-schema-rev >= 3` 时要求三字段；`tools/openspec/new-change.mjs` 写 `x-schema-rev: 3`。
- `tests/checks/test/lane-ssot.test.mjs` 扩展：testing.md 必须列全五级台阶名；每级要么有一个真实证据资产的路径（套件后缀 `.spec.mjs` / `.e2e.mjs` / `.entry.mjs` / `.test.mjs`，或 `snapshots/` 树）要么有 `缺口:` 行；模板三字段与门禁 `DELIVERY_FIELDS` 一致。
- 新建 `snapshots/` 根的 AGENTS.md（只放 session-driven 场景；`snapshot.yml` 闭集 schema；`session[.vN].jsonl` 世代；sidecar 每 header class 一个 owner；`workspace.final` + `workspace.expected/` 刷新只读；非 session 期望留 owner）；`snapshots/README.md` 改为指向它。
- `packages/bizsim-pack/README.md` 增 `## Known Limitations and Deferred Work`；新门 `checks/gates/` 下的 readme-limitations.mjs（标题逐字存在 + ≥1 顶层 bullet）注册进 `pnpm verify`；负控在 `tests/checks/gates/` 下的 readme-limitations.test.mjs。
- `docs/engineering/dev-loop.md` "Local gate tiers" 记一句：pre-push 全量是仓小的有意取舍，DSH 原则是"不重复已通过的检查；CI 拥有全量"。
- `docs/reference/decisions.md` 增一条 D-*（DSH 测试教义内化：五级台阶 SSOT + 失败类账本）；`checks/test/run.mjs` 结尾按 lane 打印test time 占比（只打印不设门）。
- 明确不做：不改 `packages/bizsim-pack/src/**`（host 契约在 `2026-11-30-host-plugin-contract-and-loader-composition`）；不新增录制场景（在 `2026-11-30-recorded-tool-call-scenario`）；不引入 vitest 车道；不采用 per-file 100% 覆盖；不改 pre-push hook 范围。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none: docs/tooling/tests only; `skip_specs: true`.

## Impact

- Owner files: `docs/engineering/testing.md`, `docs/engineering/dev-loop.md`, `openspec/schemas/bizsim/templates/tasks.md`, `openspec/schemas/bizsim/schema.yaml`, `checks/gates/openspec.mjs`, `checks/gates/` 下的 readme-limitations.mjs, `checks/gates/index.mjs`, `tools/openspec/new-change.mjs`, `tests/checks/test/lane-ssot.test.mjs`, `tests/checks/gates/`（新 readme-limitations 测试）, `checks/test/run.mjs`, `snapshots/README.md`, `packages/bizsim-pack/README.md`, `docs/reference/decisions.md`, `checks/test/suite-census.json`
- Compatibility: 现有 live 变更（仅本卡三变更）须补三字段；归档变更不受影响（门禁只校验 live）。`x-schema-rev` 2→3，旧 rev 变更不要求新字段。
- Acceptance: 三个负控（删字段 / 删台阶行 / 删 Known Limitations 标题）各自红、恢复绿；`pnpm verify` + `pnpm test` + `pnpm openspec:check` 全绿。

## Decomposition

- source_issue: `2026-11-30-dsh-test-doctrine-internalization`
- change_count: 3
- this_change: 1/3
- carried_issues: none
- why_this_many: three independent landing boundaries — A is docs/contract only and makes the doctrine mechanical; B changes host-boundary product behavior and needs its own delta; C is a test asset + driver that follows A's `snapshots/` 根的 AGENTS.md
- not_split_because: A's guards exist only to project A's SSOT (testing.md ↔ tasks.md ↔ schema.yaml ↔ openspec.mjs ↔ lane-ssot), so they are one contract
- landing_order: A → B → C

## Change Focus

- primary owner: `docs/engineering/testing.md`
- seam: gate
- bounded question: 如何让"选哪一层证据、为什么、哪条断言会红"成为每个 OpenSpec 变更必须写下并被门禁校验的事实，而不是靠人记得 DSH 的规矩？
- adjacent contracts: `openspec/schemas/bizsim/schema.yaml`（Delivery Record 投影）、`checks/gates/openspec.mjs`（`LADDER_FIELDS`，rev 3 校验）、`tests/checks/test/lane-ssot.test.mjs`（SSOT 投影守卫）、`snapshots/README.md`（场景树入口，AGENTS.md 由其指向）、`packages/bizsim-pack/README.md`（Known Limitations）
- evidence seam: `tests/checks/test/lane-ssot.test.mjs`、`tests/checks/gates/`（readme-limitations 测试）、`tests/checks/openspec/`（Delivery Record 字段负控）
- not in scope: host 插件导出契约（B）；录制场景与驱动（C）；vitest 车道；覆盖率策略；pre-push 范围
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/agent-eval-and-harness.md`

## Approval

- none: not a protected surface
- approver:
- date:
- decision: approved
- conditions:
- decision_id:

## Routing

- class: contract
- single home: `docs/engineering/testing.md`
- discovery entry: `AGENTS.md` → "editing code, choosing tests" → `docs/engineering/testing.md`；`openspec/schemas/bizsim/templates/tasks.md` 的 Delivery Record 模板
- earliest capture layer: `pnpm openspec:new` 渲染模板时（字段已存在）；`pnpm verify` 的 `openspec` 门在 `openspec:archive` 前拒绝缺字段
