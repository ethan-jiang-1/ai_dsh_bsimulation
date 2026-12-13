---
status: 已修
opened: 2026-12-13
severity: P0
fix: brief-basis-digest-binding
family: none
review: agent
reviewed: 2026-12-14
reviewer: subagent:reviewer5
review_note: reviewer5 VERDICT approve; pnpm backlog:prove-red BUG-739-null-source-basis-digest-bypasses-brief-freshness-gate RED then GREEN
---

# BUG-739: DECISION.json 中 provenance.source_basis_digest 设为 null 可在已冻结案件上完全绕过 basis_digest 一致性校验

## 症状

在已冻结 Basis 的案件（`reviewed` 阶段，`state.basis_digest` 为 64 位 SHA-256 哈希 `82911393...`）中：
- 将 `assessment/DECISION.json` 的 `provenance.source_basis_digest` 改为错误哈希 `'0'.repeat(64)` 时，`bsim check <run> --gate brief` 按预期拦截（`FAIL brief`）；
- 将 `provenance.source_basis_digest` 改为 JSON `null` 时，`bsim check <run> --gate brief` **返回退出码 0（`PASS brief`）**，完全绕过 Basis 指纹一致性检查。

违反 `openspec/specs/artifacts/decision-brief/spec.md` 与 `openspec/specs/run/gates/spec.md`（已冻结案件的简报 provenance 必须绑定当前 `state.basis_digest`）。

## 根因

`packages/bizsim-pack/src/lib/brief-core.ts` 中的 `validateProvenance` 对 `source_basis_digest` 允许 `null` 值，且仅在 `provenance.source_basis_digest !== null && provenance.source_basis_digest !== state.basis_digest` 时报错。当 `state.basis_digest` 已经是字符串（Basis 已冻结）时，将 `provenance.source_basis_digest` 置为 `null` 会跳过与 `state.basis_digest` 的相等性比对，导致 `validateBrief`、`checkBrief`（`packages/bizsim-pack/src/lib/gates/brief.ts`）与阶段推进全部误判通过。

- 边界（boundary）：`state.basis_digest` 尚未生成（`null`）的冻结前阶段或无 `state` 的独立校验调用仍应兼容 `source_basis_digest: null`。
- 证伪观察：只要传入 `state?.basis_digest` 为 64 位 hex 字符串，`provenance.source_basis_digest` 为 `null` 或不匹配值即导致 `validateBrief` 与 `bsim check --gate brief` 失败。
- 已查 `openspec/rejected/`：无允许已冻结简报省略 `source_basis_digest` 的豁免项。

## 复现

在有效的 `reviewed` 阶段 `decision_review` 案件上：
1. 对照组：将 `assessment/DECISION.json` 内 `provenance.source_basis_digest` 改为 `"0000...0000"`，执行 `bsim check <run> --gate brief` -> exit 1（`FAIL brief - provenance.source_basis_digest: 0000... does not match state 8291...`）。
2. 绕过：将 `provenance.source_basis_digest` 改为 `null`，执行 `bsim check <run> --gate brief` -> **exit 0（`PASS brief`）**。

## 本该红的检查

`tests/lib/gates/gates.spec.ts` 与 `tests/lib/gates/adversarial-matrix.spec.ts` 仅将 `source_basis_digest` 测为不匹配的字符串或非字符串类型，未测试在已冻结案件上把它置为 `null` 的场景。

## 修复编组

- 编组: solo
- 共同契约: none: 单一门禁规则
- 同组: none

## 修好判据

- 永久回归: `tests/lib/gates/gates.spec.ts` :: `checkBrief rejects null provenance.source_basis_digest when state.basis_digest is frozen`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts --project node tests/lib/gates/gates.spec.ts -t "source_basis_digest when state.basis_digest is frozen"` -> FAIL（null 下无任何 source_basis_digest 错误）
- 后绿: 同一命令 -> 1 passed（错误 hex 与 null 均按字段拒绝，冻结值通过；未冻结案件仍接受 null）
- 变异: `pnpm backlog:prove-red BUG-739-null-source-basis-digest-bypasses-brief-freshness-gate`（反向补丁见下）

```diff
diff --git a/packages/bizsim-pack/src/lib/brief-core.ts b/packages/bizsim-pack/src/lib/brief-core.ts
index 4202879d..4dd79c22 100644
--- a/packages/bizsim-pack/src/lib/brief-core.ts
+++ b/packages/bizsim-pack/src/lib/brief-core.ts
@@ -409,13 +409,12 @@
   }
   if (provenance.source_basis_digest !== null && !/^[a-f0-9]{64}$/.test(text(provenance.source_basis_digest))) {
     fail('provenance.source_basis_digest', 'must be null or 64 hex')
-  } else if (state && typeof state.basis_digest === 'string' && provenance.source_basis_digest !== state.basis_digest) {
-    // A frozen basis binds the brief: `null` is "no claim", not a match, so it
-    // cannot launder a stale brief past the freshness gate (BUG-739). Before
-    // the freeze `state.basis_digest` is null, and null === null passes.
-    fail(
-      'provenance.source_basis_digest',
-      `${provenance.source_basis_digest === null ? 'null' : text(provenance.source_basis_digest)} does not match state ${state.basis_digest}`,
-    )
+  } else if (
+    state
+    && typeof state.basis_digest === 'string'
+    && provenance.source_basis_digest !== null
+    && provenance.source_basis_digest !== state.basis_digest
+  ) {
+    fail('provenance.source_basis_digest', `${text(provenance.source_basis_digest)} does not match state ${state.basis_digest}`)
   }
 }
```

## 修复关联

- 代码: `packages/bizsim-pack/src/lib/brief-core.ts`, `packages/bizsim-pack/src/lib/gates/brief.ts`
- 测试: `tests/lib/gates/gates.spec.ts`, `tests/lib/gates/adversarial-matrix.spec.ts`
- 契约: `openspec/specs/artifacts/decision-brief/spec.md`, `openspec/specs/run/gates/spec.md`
