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
review_note: backlog:prove-red BUG-904-doctor-data-hint-missing-profile RED then GREEN
---

# BUG-904: bsim doctor --data setup-record delete hint omits --profile and following it deletes every profile's record

## 症状

docs/architecture/data-and-storage.md data card "deployment record": delete path `bsim clean --home <dir> --profile <p> --yes`; openspec/specs/platform/deployment/spec.md: "`bsim setup` and `bsim clean --profile` SHALL mutate only the selected profile ..."; "`doctor --data` SHALL print complete inventory rows."

With two setup records (`bizsim`, `analyst`), `bsim doctor --profile analyst --data --json` prints the setup-record delete hint as `bsim clean --home <home> --yes` (no `--profile`). Following the hint deletes the whole `setup.json` for both profiles. Observed `hint names --profile: false`; after following it `setup.json-exists=false` (profiles before: ["bizsim","analyst"]).

## 根因

`buildDoctorDataRows` (`commands/doctor.ts` L504) builds the setup-record row as `bsim clean --home ${home} --yes` without `--profile ${profile}`, unlike the profile/pack rows in the same inventory. `clean` without `--profile` calls `removeSetup(home, undefined)` → `fs.rmSync(setupPath(home))`.

## 复现

`node runtime/round3-hunt/cli-lifecycle/poc-03-doctor-data-hint.mjs`

## 本该红的检查

`tests/cli/setup-data.e2e.ts:333` is named "doctor --data delete hints include --profile <name> for default and custom profiles" but only asserts the profile and pack rows; no test takes the setup-record hint verbatim.

## 修复编组

- 编组: cluster
- 共同契约: case truth 必须与 authored truth 一致、fail closed、失败无残留：client 投影、host 服务、CLI 生命周期、协议证据、grammar/gates 与仓库工具链只报告实际跑过/实际存在的证据，派生与判定等于权威状态。
- 同组: BUG-908-rerun-watermark-null-publish
- 不并组: Round 3 其他 2 个 cluster（shell / parser）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/cli/setup-data.e2e.ts :: the doctor --data setup-record delete hint is profile-scoped
- 必须保持：clean --profile only mutates that profile; other inventory rows unchanged.

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "the doctor --data setup-record delete hint is profile-scoped" tests/cli/setup-data.e2e.ts` -> hint "bsim clean --home <home> --yes" lacks --profile analyst
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-904` -> RED then GREEN（反向补丁见下）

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
- `packages/bizsim-pack/scripts/bsim/commands/clean.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

