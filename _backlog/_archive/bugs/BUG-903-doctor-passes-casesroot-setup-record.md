---
status: 已修
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round3-case-truth-hardening
family: round3-case-truth-hardening
review: agent
reviewed: 2026-12-21
reviewer: subagent:r3-reviewer-case
review_note: backlog:prove-red BUG-903-doctor-passes-casesroot-setup-record RED then GREEN
---

# BUG-903: bsim doctor passes a setup record that still carries the removed casesRoot field while bsim list refuses it

## 症状

openspec/specs/platform/deployment/spec.md — "`BSIM_CASES` and `casesRoot` SHALL fail with a removal message"; `bsim doctor` SHALL verify read-only home, profile, pack roster/dependency, ... and is the readiness check that reads this record.

A schema-2 setup record for the selected profile carrying the legacy `casesRoot` field (and no `workspace`) is reported healthy by `bsim doctor`: exit 0, `ok:true`, only a `workspace:warning`; no mention of casesRoot. `bsim list` on the same record exits 2: "the setup record still points at a legacy casesRoot". Observed.

## 根因

`doctor.ts` never reads `setup.casesRoot`; `setupRecordChecks` only compares `setup.home` / `setup.profile`, and `checkDoctorWorkspace` resolves the absent `setup.workspace.path` into a warning. No check emits the removal message.

## 复现

`node runtime/round3-hunt/cli-lifecycle/poc-02-doctor-casesroot.mjs`

## 本该红的检查

`tests/cli/setup-data.e2e.ts` / `commands-errors.spec.ts` never put `casesRoot` on the selected profile; no doctor e2e asserts a failing setup-record check for it.

## 修复编组

- 编组: cluster
- 共同契约: case truth 必须与 authored truth 一致、fail closed、失败无残留：client 投影、host 服务、CLI 生命周期、协议证据、grammar/gates 与仓库工具链只报告实际跑过/实际存在的证据，派生与判定等于权威状态。
- 同组: BUG-908-rerun-watermark-null-publish
- 不并组: Round 3 其他 2 个 cluster（shell / parser）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/cli/setup-data.e2e.ts :: doctor fails a setup record that still carries casesRoot
- 必须保持：A normal schema-2 record still passes; schema-1 other-profile reporting stays green.

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "doctor fails a setup record that still carries casesRoot" tests/cli/setup-data.e2e.ts` -> doctor status 0 !== 1（只有 workspace warning）
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-903` -> RED then GREEN（反向补丁见下）

````diff
diff --git b/packages/bizsim-pack/scripts/bsim/commands/doctor.ts a/packages/bizsim-pack/scripts/bsim/commands/doctor.ts
index 3d3d6d52..eefdf5e3 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/doctor.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/doctor.ts
@@ -201,13 +201,6 @@ function setupRecordChecks({
     add('setup-profile', sameProfile, sameProfile
       ? setup.profile
       : `setup.json records profile ${setup.profile}, selected ${profile}; rerun bsim setup`)
-    if (setup.casesRoot !== undefined) {
-      add(
-        'setup-record',
-        false,
-        'the setup record still points at a legacy casesRoot; rerun bsim setup --workspace <project directory>',
-      )
-    }
   } else if (allProfiles.length === 0 && fs.existsSync(setupPath(home))) {
     add(
       'setup-record',
@@ -508,12 +501,7 @@ function buildDoctorDataRows({
       'DSH local credential store (0600 owner-only; inherited refs)',
       'manage via DSH Settings or rm manually; bsim never deletes credentials',
     ),
-    dataRow(
-      'setup-record',
-      setupPath(home),
-      'bsim deployment metadata',
-      `bsim clean --home ${home} --profile ${profile} --yes`,
-    ),
+    dataRow('setup-record', setupPath(home), 'bsim deployment metadata', `bsim clean --home ${home} --yes`),
     ...(workspace && runSet
       ? [
         dataRow(
````

## 修复关联

- `packages/bizsim-pack/scripts/bsim/commands/doctor.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

