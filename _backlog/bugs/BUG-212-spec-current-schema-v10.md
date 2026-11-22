---
status: 修就绪
opened: 2026-11-22
severity: P2
fix: derived-fact-guards
---

# BUG-212: the brief requirement calls v10 the current schema while the pack writes v11

## 症状

`openspec/specs/run-gates/spec.md:278`（“A current-schema case requires the decision brief”）
写：**“New runs SHALL use the current `run_schema_version` (v10).”**
但产品实际写入 **v11**：`packages/bizsim-pack/src/lib/state.mjs:50` 的
`RUN_SCHEMA_VERSION = 11`，`bsim init` 生成的 `state.json` 是 `run_schema_version: 11`
（`bsim list --json` 同样显示 11）。同一份规格里 `run-protocol` 已有 v11 要求
（“A v11 run declares a run posture”，`docs/spec-trace.md:201` 有对应证明行）。

于是“当前 schema 是几”这个事实有两个互相矛盾的消费者：run-gates 说 v10，产品与 run-protocol 说 v11。

## 根因

v11（run posture）落地时，run-protocol 增加了 v11 要求并把 `RUN_SCHEMA_VERSION` 提到 11，
但 run-gates 里那句“current = v10”没有跟着改。没有任何 guard 把“规格里的 current 版本号”与
`RUN_SCHEMA_VERSION` 对照，所以漂移不会红。

boundary：v10/v11 都是受支持版本（`lib/compat.mjs` 的 `isSupportedSchema` 派生自
`RUN_SCHEMA_VERSION`，范围 v7..v11），因此**不应**改产品；要改的是那句规格文本，并加一条机械
guard 让“current 版本号”只能等于 `RUN_SCHEMA_VERSION`。v10 的场景（如“a v10 decision_review
reaches simulated”）作为“受支持版本之一”的用例保留。

## 复现

1. `node scripts/bsim/cli.mjs init …` → `state.json` 的 `run_schema_version` 是 11；
2. `grep -n "current .run_schema_version." openspec/specs/run-gates/spec.md` → `(v10)`。

## 本该红的检查

`tests/contracts/spec-trace.spec.mjs` 只校验“每条要求一行证明、标题存在”，不校验规格文本里的
常量与代码常量一致；`checks/gates/openspec.mjs` 也不做这件事。

## 修复编组

- 编组: solo
- 共同契约: —
- 同组: —
- 不并组: BUG-210（README 的手抄数量；同类“手抄事实”，但契约面不同：那条是 docs 计数，
  这条是规格常量 ↔ 代码常量）

## 修好判据

- 永久回归: `tests/contracts/spec-trace.spec.mjs` :: `the specs name the current run schema the pack writes`
- boundary: v10/v11 都仍受支持；run-gates 的 v10 场景保留；`RUN_SCHEMA_VERSION` 不变。

## 红绿证据

（待修；本卡只登记。）

## 修复关联

- owner: `openspec/specs/run-gates/spec.md`（那句 current 版本）
- guard: `tests/contracts/spec-trace.spec.mjs`（新增：规格里的 `current run_schema_version (vN)`
  必须等于 `RUN_SCHEMA_VERSION`）
- 对照: `packages/bizsim-pack/src/lib/state.mjs`、`lib/compat.mjs`、`docs/spec-trace.md:201`
- change: 待编组（solo）

