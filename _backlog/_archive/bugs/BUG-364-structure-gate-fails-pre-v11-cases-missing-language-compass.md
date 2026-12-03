---
status: 已修
opened: 2026-12-03
severity: P2
fix: upgrade-migration-and-smoke-integrity
review: agent
reviewed: 2026-12-03
reviewer: subagent:196beb82-2b41-46ac-a275-07fbc17e3f78
review_note: Landed in upgrade-migration-and-smoke-integrity (6f7e610c); backlog:prove-red RED->GREEN PASS; independent review PASS
---

# BUG-364: Pre-v11 (0.5.3 schema 10) cases fail bsim check --gate structure after upgrade (language mismatch)

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C9（`runtime/explore/c9-r2-2026-12-02/`）。

## 症状

用真实历史 tag `0.5.3`（`run_schema_version: 10`，早于 `0.5.4` 引入 `language` 字段）通过产品 CLI 创建案件 `case-framed` 并推进到 `framed`：
- `state.json`：`{ run_schema_version: 10, created_with: "dsh-bizsim-pack@0.5.3", phase: "framed" }`（无 `language` 字段）
- `CURRENT.md`：合法地不含 `- language:` 行

就地升级到 `0.5.6`（或用 `0.5.3` `export` 再由 `0.5.6` `import`）后，直接运行 `bsim check <case> --gate structure`，以 **exit 1** 失败：

```text
FAIL structure
  - CURRENT.md is not derived from state.json (language mismatch)
```

预期行为出处：`packages/bizsim-pack/src/lib/state.mjs`（"A case without a recorded language is Chinese; legacy runs stay readable"）；升级后真实 schema 10 旧案件应对 `structure` 门保持兼容可读。

## 根因

- **trigger**：升级后对真实的 pre-v11（例如 schema 10，无 `state.language` 字段且 `CURRENT.md` 无 `- language:` 行）旧案件执行 `bsim check <case> --gate structure`。
- **mechanism**：`packages/bizsim-pack/src/lib/gates/structure.mjs::compassErrors` 对所有 `Number.isInteger(state.run_schema_version)` 案件强制校验 `CURRENT.md` 必须出现 `- language:` 行，未区分 `language` 字段自 v11 才引入。
- **symptom**：`bsim check --gate structure` 误报 `CURRENT.md is not derived from state.json (language mismatch)`（exit 1）。
- **boundary**：仅当 `state.run_schema_version < 11`、`state.language === undefined` 且 `CURRENT.md` 省略 `- language:` 时放行；若该行已存在或案件为 v11+，仍严格比对值。

## 复现

```sh
# 真实历史 tag 0.5.3 建案 → 升级至当前 0.5.6 → 直接跑 bsim check --gate structure
bash runtime/explore/c9-r2-2026-12-02/repro/04-053-structure-language-mismatch.sh
# 实际：exit 1，FAIL structure: CURRENT.md is not derived from state.json (language mismatch)
```

证据：`runtime/explore/c9-r2-2026-12-02/evidence/repro-04-053-structure-language-mismatch.sh.log`、`runtime/explore/c9-r2-2026-12-02/evidence/part5-results.json`。

## 本该红的检查

- `structure` 门与 legacy fixture 测试未覆盖真实的 schema 10（`0.5.3` 生成、无 `- language:` 行 `CURRENT.md`）案件夹具。

## 修复编组

- 编组: cluster
- 共同契约: 跨版本升级、accept-pack、migrate-case、pre-v11 兼容与发布冒烟全链路一致可用（Family F7）
- 同组: BUG-361, BUG-362, BUG-363, BUG-364, BUG-365, BUG-366, BUG-367
- 不并组: `2026-12-03-local-tarball-upgrade-deleted-tarball-contract`（独立未决契约 issue，待人工拍板）

## 修好判据

- 永久回归: tests/lib/gates/gates.spec.mjs :: structure gate allows pre-v11 schema-10 compass without language line while enforcing v11 language

## 红绿证据

- 先红: `node --test --test-name-pattern="structure gate allows pre-v11 schema-10 compass without language line while enforcing v11 language" tests/lib/gates/gates.spec.mjs` -> AssertionError: `CURRENT.md is not derived from state.json (language mismatch)`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-364-structure-gate-fails-pre-v11-cases-missing-language-compass`（反向补丁见下）

```diff
diff --git a/packages/bizsim-pack/src/lib/gates/structure.mjs b/packages/bizsim-pack/src/lib/gates/structure.mjs
--- a/packages/bizsim-pack/src/lib/gates/structure.mjs
+++ b/packages/bizsim-pack/src/lib/gates/structure.mjs
@@ -101,9 +101,6 @@ function compassErrors(compass, state, runDir) {
   for (const [field, value] of expected) {
     const actual = compassValue(compass, field);
     if (actual === null && !versioned) continue;
-    // Delivery language was introduced in run schema v11; pre-v11 cases without
-    // a recorded language legitimately omit `- language:` in CURRENT.md.
-    if (actual === null && field === 'language' && state.run_schema_version < 11 && state.language === undefined) continue;
     if (actual !== String(value)) {
       errors.push(`CURRENT.md is not derived from state.json (${field} mismatch)`);
     }
```

## 修复关联

- 怀疑 owner：`packages/bizsim-pack/src/lib/gates/structure.mjs`
- 关联文件：`packages/bizsim-pack/src/lib/state.mjs`
