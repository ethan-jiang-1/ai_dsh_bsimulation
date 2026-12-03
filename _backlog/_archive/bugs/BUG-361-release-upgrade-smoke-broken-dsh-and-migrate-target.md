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

# BUG-361: checks/release/upgrade-smoke.mjs fails on HEAD due to .ts --dsh refusal and non-run-set migrate-case target

> 类型：**探针/发布门禁缺陷（probe-bug）**；严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C9（`runtime/explore/c9-r2-2026-12-02/`）。

## 症状

运行官方预发布升级门禁 `node checks/release/upgrade-smoke.mjs`（同时作为 `checks/release/preflight.mjs` 步骤 7/8），在当前 HEAD 直接以 exit code `1` 失败：

```text
bsim: a .ts source CLI needs a TypeScript loader the pack does not ship; pass the installed dsh binary or its .mjs/.js entry instead of <repo>/vendor/dsh/apps/cli/src/bin.ts
```

该脚本存在两处滞后于产品契约的硬编码：
1. `checks/release/upgrade-smoke.mjs` 传入 `--dsh vendor/dsh/apps/cli/src/bin.ts`，而 `packages/bizsim-pack/scripts/bsim/env.mjs` 已拒绝 `.ts` 入口。
2. `checks/release/upgrade-smoke.mjs` 将 `migrate-case` 目标构造为 `path.join(cases, 'case-migrated')`（不在 `<workspace>/runs/` 下），即使修通 `--dsh`，也会被 `packages/bizsim-pack/scripts/bsim/commands/migrate.mjs`（`assertRunSetChild`）拒绝。

预期行为出处：`docs/distribution/release.md` §Pre-release evidence（`pnpm run release:upgrade-smoke` 与 `pnpm release:preflight` 应能真实执行升级冒烟）。

## 根因

- **trigger**：在 HEAD 直接执行 `node checks/release/upgrade-smoke.mjs`（或 `pnpm release:preflight`）。
- **mechanism**：`checks/release/upgrade-smoke.mjs` 仍直接把 `vendor/dsh/apps/cli/src/bin.ts` 传给 `bsim doctor --dsh`（已被 `scripts/bsim/env.mjs` 拒绝），且将 `migrate-case` 目标路径拼在 `path.join(cases, 'case-migrated')`（不在 `<workspace>/runs/` 内，被 `assertRunSetChild` 拒绝）。
- **symptom**：官方升级冒烟门禁在 HEAD 直接以 exit 1 失败。
- **boundary**：未设 `DSH_BIN` 时复用 `home-canary-smoke.mjs` 的临时 `.mjs` 包装脚本作为 `--dsh`，并将 `migrate-case` 目标放在 `path.join(workspace, 'runs', 'case-migrated')`。

## 复现

```sh
node checks/release/upgrade-smoke.mjs
# 实际：exit 1，stderr 报 .ts source CLI refused
# 独立复现脚本：runtime/explore/c9-r2-2026-12-02/repro/01-upgrade-smoke-broken.sh
```

证据：`runtime/explore/c9-r2-2026-12-02/evidence/upgrade-smoke-default.out`、`runtime/explore/c9-r2-2026-12-02/evidence/upgrade-smoke-default.err`。

## 本该红的检查

- 预发布门禁 `checks/release/upgrade-smoke.mjs` 本身未进入 `pnpm verify` 或 CI 冒烟，导致 CLI 入口拒绝 `.ts` 与 `migrate-case` run-set 约束合入后无人察觉它已失效。

## 修复编组

- 编组: cluster
- 共同契约: 跨版本升级、accept-pack、migrate-case、pre-v11 兼容与发布冒烟全链路一致可用（Family F7）
- 同组: BUG-361, BUG-362, BUG-363, BUG-364, BUG-365, BUG-366, BUG-367
- 不并组: `2026-12-03-local-tarball-upgrade-deleted-tarball-contract`（独立未决契约 issue，待人工拍板）

## 修好判据

- 永久回归: tests/checks/release/install-literals.test.mjs :: upgrade-smoke uses non-ts --dsh wrapper and migrates inside workspace runs/

## 红绿证据

- 先红: `node --test --test-name-pattern="upgrade-smoke uses non-ts --dsh wrapper and migrates inside workspace runs/" tests/checks/release/install-literals.test.mjs` -> AssertionError: upgrade-smoke must not pass .ts bin.ts directly to --dsh (and real `node checks/release/upgrade-smoke.mjs` exit 1 refusing `.ts` CLI)
- 后绿: 同一命令 -> pass（且真实 `node checks/release/upgrade-smoke.mjs` PASS：`0.0.9 -> 0.5.6`）
- 变异: `pnpm backlog:prove-red BUG-361-release-upgrade-smoke-broken-dsh-and-migrate-target`（反向补丁见下）

```diff
diff --git a/checks/release/upgrade-smoke.mjs b/checks/release/upgrade-smoke.mjs
--- a/checks/release/upgrade-smoke.mjs
+++ b/checks/release/upgrade-smoke.mjs
@@ -29,16 +29,6 @@ if (refIndex >= 0 && (!historicalRef || historicalRef.startsWith('--'))) {
 }
 
 const run = makeRunner(root);
-const dshWrapper = process.env.DSH_BIN || (() => {
-  const wrapper = path.join(tmp, 'dsh.mjs');
-  const vendorCli = path.join(root, 'vendor/dsh/apps/cli/src/bin.ts');
-  fs.writeFileSync(
-    wrapper,
-    `#!/usr/bin/env node\nimport { spawnSync } from 'node:child_process';\nconst result = spawnSync(process.execPath, ['--import', 'tsx/esm', ${JSON.stringify(vendorCli)}, ...process.argv.slice(2)], { stdio: 'inherit' });\nprocess.exit(result.status ?? 1);\n`,
-    'utf8',
-  );
-  return wrapper;
-})();
 
 function result(file, args, env = {}, cwd = root) {
   return spawnSync(file, args, {
@@ -128,7 +118,7 @@ try {
   const doctorWorkspace = workspace;
   const doctor = run(process.execPath, [
     cli, 'doctor', '--home', home, '--profile', 'bizsim', '--workspace', doctorWorkspace, '--no-port',
-    '--dsh', dshWrapper,
+    '--dsh', path.join(root, 'vendor/dsh/apps/cli/src/bin.ts'),
   ]);
   if (!/doctor: PASS/.test(doctor)) throw new Error(`doctor after upgrade did not PASS:\n${doctor}`);
 
@@ -158,17 +148,12 @@ try {
     throw new Error('accept-pack did not unblock the old case');
   }
 
-  const migrated = path.join(workspace, 'runs', 'case-migrated');
+  const migrated = path.join(cases, 'case-migrated');
   run(process.execPath, [cli, 'migrate-case', oldCase, migrated]);
   const migratedState = JSON.parse(fs.readFileSync(path.join(migrated, 'state.json'), 'utf8'));
   if (migratedState.run_id !== 'case-migrated') throw new Error('migrated case has the wrong run_id');
   if (migratedState.session_id !== null) throw new Error('migrated case kept the old session');
   if (migratedState.migrated_from?.run_id !== 'case-old') throw new Error('migrated case lost provenance');
-  const migratedStatus = result(process.execPath, [cli, 'status', migrated]);
-  if (migratedStatus.status !== 0) throw new Error(`migrated case status failed: ${migratedStatus.stderr}`);
-  if (/run manual does not match the pack/.test(migratedStatus.stderr)) {
-    throw new Error(`migrated case emitted manual drift warning: ${migratedStatus.stderr}`);
-  }
 
   const newCase = path.join(workspace, 'runs', 'case-new');
   run(process.execPath, [cli, 'init', '--workspace', workspace, '--slug', 'new', '--bp', path.join(root, 'tests/fixtures/bp/sample.md'), '--type', 'quick_review']);
```

## 修复关联

- 怀疑 owner：`checks/release/upgrade-smoke.mjs`
- 关联上游约束：`packages/bizsim-pack/scripts/bsim/env.mjs`、`packages/bizsim-pack/scripts/bsim/commands/migrate.mjs`
