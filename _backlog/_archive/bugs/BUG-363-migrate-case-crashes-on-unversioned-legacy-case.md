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

# BUG-363: bsim migrate-case crashes with run_schema_version must be a positive integer on unversioned legacy cases

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C9（`runtime/explore/c9-r2-2026-12-02/`）。

## 症状

对无 `run_schema_version` / `created_with` / `agent_pack` / `RUN_RECORD.md` 的手写 unversioned legacy 案件（`src/lib/state.mjs` 与 `src/lib/compat.mjs` 均明文声明支持）：
- `bsim check <case> --gate pack` 返回 exit 0（`LEGACY pack (unpinned...)`）。
- 执行 `bsim migrate-case <unversioned-case> <target>` 直接以 **exit 2** 崩溃：

```text
bsim: run_schema_version must be a positive integer
```

`transferCaseIdentity`（`packages/bizsim-pack/src/lib/case-ops.mjs`）在 `bumpMeta: true` 时显式写入 `run_schema_version: state.run_schema_version`（值为 `undefined`），导致 `'run_schema_version' in next === true`，触发 `state.mjs` 校验抛错；此外 `writeRunRecord`（`packages/bizsim-pack/src/lib/init.mjs`）也会将 `String(undefined)` 写入 `RUN_RECORD.md`。

预期行为出处：`packages/bizsim-pack/src/lib/compat.mjs`（`if (!Number.isInteger(version)) return true; // an unversioned legacy case`）、`packages/bizsim-pack/scripts/bsim/commands/migrate.mjs`（`schema=${state.run_schema_version ?? 'legacy'}`）、`openspec/specs/run/lifecycle/spec.md`。

## 根因

- **trigger**：对不含 `run_schema_version` 的 unversioned legacy 案件执行 `bsim migrate-case <src> <dst>`。
- **mechanism**：`packages/bizsim-pack/src/lib/case-ops.mjs::transferCaseIdentity` 在 `bumpMeta: true` 时显式赋值 `run_schema_version: state.run_schema_version`（值为 `undefined`），导致 `'run_schema_version' in next === true` 触发 `state.mjs::validateState` 报错；且 `packages/bizsim-pack/src/lib/init.mjs::writeRunRecord` 将 `String(undefined)` 写入 `RUN_RECORD.md`。
- **symptom**：`bsim migrate-case` 对合法的 unversioned legacy 案件以 exit 2 崩溃。
- **boundary**：有 `run_schema_version` 的版本化案件保留其版本号；无 `run_schema_version` 的旧案件省略该键并在 `RUN_RECORD.md` 写入 `legacy`（`checkRecord` 返回 `legacy: true`）。

## 复现

```sh
# 复现脚本构造手写 unversioned legacy 案件（已标明“手写”），执行 bsim migrate-case
bash runtime/explore/c9-r2-2026-12-02/repro/03-migrate-unversioned-crash.sh
# 实际：exit 2，stderr: bsim: run_schema_version must be a positive integer
```

证据：`runtime/explore/c9-r2-2026-12-02/evidence/repro-03-migrate-unversioned-crash.sh.log`、`runtime/explore/c9-r2-2026-12-02/evidence/part2-results.json`。

## 本该红的检查

- `migrate-case` 回归未覆盖缺失 `run_schema_version` 的 unversioned legacy 案件夹具。

## 修复编组

- 编组: cluster
- 共同契约: 跨版本升级、accept-pack、migrate-case、pre-v11 兼容与发布冒烟全链路一致可用（Family F7）
- 同组: BUG-361, BUG-362, BUG-363, BUG-364, BUG-365, BUG-366, BUG-367
- 不并组: `2026-12-03-local-tarball-upgrade-deleted-tarball-contract`（独立未决契约 issue，待人工拍板）

## 修好判据

- 永久回归: tests/lib/case/compat.e2e.mjs :: migrate-case migrates an unversioned legacy case cleanly and records legacy schema in RUN_RECORD.md

## 红绿证据

- 先红: `node --test --test-name-pattern="migrate-case migrates an unversioned legacy case cleanly and records legacy schema in RUN_RECORD.md" tests/lib/case/compat.e2e.mjs` -> AssertionError: status 2 (`run_schema_version must be a positive integer`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-363-migrate-case-crashes-on-unversioned-legacy-case`（反向补丁见下）

```diff
diff --git a/packages/bizsim-pack/src/lib/case-ops.mjs b/packages/bizsim-pack/src/lib/case-ops.mjs
--- a/packages/bizsim-pack/src/lib/case-ops.mjs
+++ b/packages/bizsim-pack/src/lib/case-ops.mjs
@@ -447,9 +447,10 @@ export function transferCaseIdentity(
     session_id: null,
   };
   if (!bumpMeta) return transferred;
-  const next = {
+  return {
     ...transferred,
     run_id: runId,
+    run_schema_version: state.run_schema_version,
     created_with: `${currentPack.name}@${currentPack.version}`,
     agent_pack: currentPack,
     pack_accept: null,
@@ -457,7 +458,4 @@ export function transferCaseIdentity(
     updated_at: at,
     revision: state.revision + 1,
   };
-  if (state.run_schema_version !== undefined) next.run_schema_version = state.run_schema_version;
-  else delete next.run_schema_version;
-  return next;
 }
diff --git a/packages/bizsim-pack/src/lib/init.mjs b/packages/bizsim-pack/src/lib/init.mjs
--- a/packages/bizsim-pack/src/lib/init.mjs
+++ b/packages/bizsim-pack/src/lib/init.mjs
@@ -233,7 +233,7 @@ export function writeRunRecord(runDir, state) {
   const template = fs.readFileSync(file, 'utf8');
   const text = template
     .replaceAll('{{RUN_ID}}', state.run_id)
-    .replaceAll('{{RUN_SCHEMA_VERSION}}', Number.isInteger(state.run_schema_version) ? String(state.run_schema_version) : 'legacy')
+    .replaceAll('{{RUN_SCHEMA_VERSION}}', String(state.run_schema_version))
     .replaceAll('{{CREATED_WITH}}', state.created_with)
     .replaceAll('{{AGENT_PACK_NAME}}', state.agent_pack.name)
     .replaceAll('{{AGENT_PACK_VERSION}}', state.agent_pack.version)
```

## 修复关联

- 怀疑 owner：`packages/bizsim-pack/src/lib/case-ops.mjs`、`packages/bizsim-pack/scripts/bsim/commands/migrate.mjs`、`packages/bizsim-pack/src/lib/init.mjs`
