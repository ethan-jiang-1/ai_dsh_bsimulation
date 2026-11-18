---
status: 已修
opened: 2026-11-18
severity: P2
fix: setup-doctor-hygiene
review: agent
reviewed: 2026-11-18
reviewer: subagent:f5469483-630b-4cb0-a8fe-ed6cd365c2e7
review_note: backlog:prove-red BUG-147 RED then GREEN (not ok 1 - a version-changing upgrade is a doctor warning, not a failure); independent review PASS WITH FINDINGS (node-script host path, valueless --dsh, comment overclaim) — all fixed; deltas keep every existing scenario; verify:fast PASS
---

# BUG-147: doctor hard-fails a normal version-changing pack upgrade

## 症状

已经装有 0.5.6 的 profile 按 README 的 Upgrade 流程换成 0.5.7（版本和字节都变，
即 `dsh plugin add file:<new-tarball>`）后，`bsim doctor --no-port` 输出
`WARN pack-version`、`WARN setup-pack`，随后
`FAIL setup-pack-digest: setup.json records <old>, installed <new>; rerun bsim setup or reinstall the recorded pack`
并以 1 退出。重跑 `bsim setup` 后 doctor 才 PASS。一个健康的版本升级被报成失败，
用户会以为安装坏了。

## 根因

[doctor.mjs](../../packages/bizsim-pack/scripts/bsim/commands/doctor.mjs) 的
`setup-pack-digest` 用 `add(id, ok, detail)` 的默认 `level='error'`；相邻的
`pack-version` / `setup-pack` 都是 warning。`sameVersion` 已经是 false 时，
digest 必然不同，却仍按 error 处理。owner：
`packages/bizsim-pack/scripts/bsim/commands/doctor.mjs`。boundary：同版本的
字节篡改仍要 FAIL（deployment spec 的 “Tampered same-version pack”）；版本变化
应是 WARN + `rerun bsim setup`。证伪：0.5.6→0.5.7 的 doctor 退出 0 或只 WARN，
这个观察就不成立。

## 复现

一次性 harness 在 `runtime/tmp/explore/contract-first/install/probe3.mjs` 的
case K：setup → 把已安装的 `node_modules/dsh-bizsim-pack/package.json` 改成
0.5.7、改 `cli.mjs` 字节 → `bsim doctor --no-port`。Observed：
`doctor: FAIL (2 warning(s))`，`FAIL setup-pack-digest`；rerun setup 后
`doctor: PASS (1 warning(s))`。日志在 `.../install/probe3.log`。

## 本该红的检查

deployment 的 upgrade 路径与 “Tampered same-version pack” 的区分。现有
[setup.e2e.mjs](../../tests/cli/setup.e2e.mjs) 的 "doctor warns when setup.json
records a different pack version" 只改 record 的 version、digest 保持相同；
[setup-doctor-boundaries.e2e.mjs](../../tests/installation/setup-doctor-boundaries.e2e.mjs)
的 tamper 只在同版本改字节。没有测试同时移动版本和字节。

## 修复编组

- 编组: cluster
- 共同契约: setup and doctor treat the recorded deployment as the truth — a valueless flag is a usage error, a failed preflight leaves no residue, a version upgrade is a warning, the printed verification command works for the deployment it describes, the recorded dsh is used, and the same home through a symlink is the same home.
- 同组: BUG-149-setup-valueless-port-records-one, BUG-150-setup-create-residue, BUG-157-setup-prints-failing-doctor-without-workspace, BUG-158-doctor-ignores-recorded-dsh, BUG-159-doctor-symlink-home-false-fail
- 不并组: 其余族是 client/gate（已归档）；本组是 setup/doctor 命令与其打印的验证命令。

## 修好判据

- 永久回归: `tests/cli/setup.e2e.mjs` :: `a version-changing upgrade is a doctor warning, not a failure`
  同时保持同版本 digest 篡改 FAIL、真正不同 home/profile FAIL、clean setup PASS。

## 红绿证据

- 先红: `node --test --test-name-pattern="a version-changing upgrade is a doctor warning, not a failure" tests/cli/setup.e2e.mjs` -> 版本升级后 digest 检查 FAIL，doctor 退出 1
- 后绿: 同一命令 -> pass；`pnpm test:e2e` 47 files pass
- 变异: `pnpm backlog:prove-red BUG-147-doctor-fails-normal-version-upgrade`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/scripts/bsim/commands/doctor.mjs a/packages/bizsim-pack/scripts/bsim/commands/doctor.mjs
index 9d40773..3299139 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/doctor.mjs
+++ a/packages/bizsim-pack/scripts/bsim/commands/doctor.mjs
@@ -187,12 +170,9 @@ export const doctor = {
             ? `setup.json records ${recorded}`
             : `setup.json records ${recorded}, installed ${installedVersion}; rerun bsim setup`, 'warning');
           const sameDigest = setup.pack.digest === installedIdentity.digest;
-          // A version-changing upgrade is normal: the record is stale, not broken.
-          // A same-version digest change is a tampered or mixed install.
           add('setup-pack-digest', sameDigest, sameDigest
             ? installedIdentity.digest
-            : `setup.json records ${setup.pack.digest}, installed ${installedIdentity.digest}; rerun bsim setup or reinstall the recorded pack`,
-            sameVersion ? 'error' : 'warning');
+            : `setup.json records ${setup.pack.digest}, installed ${installedIdentity.digest}; rerun bsim setup or reinstall the recorded pack`);
         }
       } catch (error) {
         add('pack-installed', false, `${installedManifest} is unreadable: ${error.message}`);
```

## 修复关联

fixed by `setup-doctor-hygiene`；owner `packages/bizsim-pack/scripts/bsim/commands/{setup,doctor}.mjs`，回归在 `tests/cli/setup.e2e.mjs`。本卡的补丁只含 reintroduce 自己症状的最小 hunk（157/158 共享 setup 的打印 hunk；158/159 共享 doctor 的 `setupRecordChecks` hunk，因为两处修复相邻）。
