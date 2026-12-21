---
status: 已修
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round2-case-truth-hardening
family: round2-case-truth-hardening
review: agent
reviewed: 2026-12-21
reviewer: subagent:r2-reviewer
review_note: independent review subagent:r2-reviewer APPROVED; backlog:prove-red BUG-883-projection-v8-brief-gate RED then GREEN
---

# BUG-883: projection.process.gates ignores run_schema_version and advertises the v9-only brief gate to v8 runs

## 症状

reviewed 的 quick_review v8 case：

```text
v8 projection.process.gates=["authorize","structure","brief","assessment","scenario"]
   expected=phaseGates('quick_review','reviewed',8)=["authorize","structure","assessment","scenario"]  equal=false
v9..v12 equal=true
```

v8 的投影列出它并不适用的 `brief` gate。`phase-gates.ts` 说「a gate above the version is filtered out; it is not silently passed」，`state-sequence-invariants.spec.ts` 也断言 `projection.process.gates === phaseGates(state.run_type, state.phase, state.run_schema_version)`。

## 根因

cockpit/projection.ts 的 `gates: phaseGates(state.run_type, state.phase)` 省略了第三个参数，默认取 `RUN_SCHEMA_VERSION`（12），而不是 `state.run_schema_version`。这是与 BUG-856 相邻的第二 owner：当时只修了 navigation/structure 的 v8 列表，投影没走同一版本表。

## 复现

`pnpm exec tsx runtime/round2-hunt/owner-pair-roundtrip/poc-projection-gates-version.ts`

（seed reviewed quick_review → setState run_schema_version:8 → writeCurrent → buildProjection）

## 本该红的检查

state-sequence invariant 的投影断言只在 v12 的真实 seed 上跑；seeded phase-graph walk 覆盖 v8 却从不调用 `buildProjection`。

## 修复编组

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/cockpit/round2-projection-truth.spec.ts :: `v8 projection.process.gates uses the versioned phase-gate table`
- 必须保持：v9..v12 投影 gate 列表。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "v8 projection.process.gates uses the versioned phase-gate table" tests/lib/cockpit/round2-projection-truth.spec.ts` -> v8 projection.process.gates included brief (expected phaseGates(...8) without brief)
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-883-projection-v8-brief-gate` -> RED then GREEN（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/cockpit/projection.ts a/packages/bizsim-pack/src/cockpit/projection.ts
index 2bb86257..b31afc49 100644
--- b/packages/bizsim-pack/src/cockpit/projection.ts
+++ a/packages/bizsim-pack/src/cockpit/projection.ts
@@ -746,7 +746,7 @@ export function buildProjection(runDir: string): RunProjection {
       level: processLevel(state.run_type),
       steps: processEvidence(runDir, state, panel, readErrors),
       refusals,
-      gates: phaseGates(state.run_type, state.phase, state.run_schema_version),
+      gates: phaseGates(state.run_type, state.phase),
       conditions: brief?.instrument?.validation?.conditions ?? [],
     },
     ask: {
```

## 修复关联

- `packages/bizsim-pack/src/cockpit/projection.ts`（`phaseGates(state.run_type, state.phase)` 调用点）
- `packages/bizsim-pack/src/lib/gates/phase-gates.ts`
- 契约：`openspec/specs/cockpit/projection/spec.md` · phase-gates 版本过滤
