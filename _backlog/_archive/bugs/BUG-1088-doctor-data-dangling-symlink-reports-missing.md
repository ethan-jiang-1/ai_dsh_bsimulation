---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round7-gates-cli-and-unit-truth
family: round7-doctor-and-setup-parity
review: agent
reviewed: 2026-12-23
reviewer: subagent:3434cba0-db99-4c49-9e42-1dea8af9bf6e
review_note: pnpm backlog:prove-red BUG-1088-doctor-data-dangling-symlink-reports-missing -> RED (reverse patch) -> GREEN (clean HEAD at 88186969)
---

# BUG-1088: doctor --data uses fs.existsSync and reports dangling symlinks as exists: false

## 症状

Within the same `doctor --data --json` output for a dangling `.credentials.yaml` symlink, `checks` reports `FAIL: found symlink` while `data` reports `exists: false, mode: null`.

## 根因

`packages/bizsim-pack/scripts/bsim/commands/doctor.ts` (`dataRow`, `statOf`) follows symlinks via `fs.existsSync`/`statSync`, unlike `checkCredentialsStore` which uses `lstatOf`. Boundary: truly absent paths remain `exists: false`.

## 复现

Create dangling symlink `<home>/.credentials.yaml -> /nonexistent/creds` and run `doctor --data --json`:
- `checks`: `credentials ok: false ("found symlink")`
- `data`: `credentials exists: false, mode: null`

## 本该红的检查

`doctor --data` 测试未注入悬空软链验证与 `checks` 的口径一致。

## 修复编组

- 编组: cluster
- 共同契约: `doctor`, `start`, and `setup-record` must agree with `profileDir` and `vendor/dsh` on `dshArgs`, profile keys, `dsh.bundle.patch`, and `lstat` symlink reporting.
- 同组: BUG-1080, BUG-1081, BUG-1087, BUG-1088

## 修好判据

- 永久回归: `tests/cli/round7-cli-truth.e2e.ts` :: `reports dangling symlink as exists: true in doctor --data --json`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "reports dangling symlink as exists: true in doctor --data --json" tests/cli/round7-cli-truth.e2e.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1088-doctor-data-dangling-symlink-reports-missing` -> RED (reverse patch) -> GREEN (clean HEAD at 88186969)

```diff
diff --git b/packages/bizsim-pack/scripts/bsim/commands/doctor.ts a/packages/bizsim-pack/scripts/bsim/commands/doctor.ts
index a0412dc2..3d3d6d52 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/doctor.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/doctor.ts
@@ -13,7 +13,6 @@ import {
   DEFAULT_PROFILE,
   currentPack,
   dshInvocation,
-  recordedDshOf,
   dshVersion,
   inside,
   installedPackDir,
@@ -127,10 +126,13 @@ function isFile(file: string): boolean {
   return Boolean(stat?.isFile())
 }
 
+function modeOf(file: string): string | null {
+  const stat = statOf(file)
+  return stat ? `0o${(stat.mode & 0o777).toString(8)}` : null
+}
+
 function dataRow(id: string, file: string, owner: string, deletion: string): DoctorDataRow {
-  const lstat = lstatOf(file)
-  const mode = lstat ? `0o${(lstat.mode & 0o777).toString(8)}` : null
-  return { id, path: file, exists: lstat !== null, mode, owner, delete: deletion }
+  return { id, path: file, exists: fs.existsSync(file), mode: modeOf(file), owner, delete: deletion }
 }
 
 function isWritableDir(dir: string): boolean {
@@ -335,9 +337,7 @@ function checkProfileSurface({
  */
 export function bundlePatchProblems(installed: string, manifest: PackageManifestJson): string[] {
   const raw = manifest.dsh?.bundle?.patch
-  const patches = typeof raw === 'string'
-    ? [raw]
-    : Array.isArray(raw) ? raw.filter((entry): entry is string => typeof entry === 'string') : []
+  const patches = Array.isArray(raw) ? raw.filter((entry): entry is string => typeof entry === 'string') : []
   if (patches.length === 0) {
     return ['installed pack declares no dsh.bundle.patch; its presets and host row will not compose']
   }
@@ -650,7 +650,9 @@ export const doctor = {
     // keeps a custom (non-PATH) host diagnosable. A node-run host is rebuilt from
     // its script (an `--dsh` naming `node` would probe Node itself).
     const givenDsh = typeof flags.dsh === 'string' && flags.dsh !== '' ? flags.dsh : undefined
-    const invocation = dshInvocation({ ...flags, dsh: givenDsh ?? recordedDshOf(setup) })
+    const recordedArg = setup?.dshArgs?.find((entry): entry is string => typeof entry === 'string')
+    const recordedDsh = recordedArg ?? (typeof setup?.dsh === 'string' && setup.dsh !== '' ? setup.dsh : undefined)
+    const invocation = dshInvocation({ ...flags, dsh: givenDsh ?? recordedDsh })
     const version = dshVersion(invocation)
     add('dsh', Boolean(version), version ?? `${invocation.file} --version failed; install DSH or pass --dsh`)
 
```

## 修复关联

- `packages/bizsim-pack/scripts/bsim/commands/doctor.ts` (`dataRow`, `statOf`)
- 来源：Round 7 Hunter #2。
