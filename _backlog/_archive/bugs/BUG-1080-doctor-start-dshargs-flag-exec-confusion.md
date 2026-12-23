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
review_note: pnpm backlog:prove-red BUG-1080-doctor-start-dshargs-flag-exec-confusion -> RED (reverse patch) -> GREEN (clean HEAD at 88186969)
---

# BUG-1080: doctor and start execute first dshArgs flag string instead of setup.dsh

## 症状

When `setup.json` records any flag in `dshArgs` (e.g. `["--fake-flag"]`), both `bsim doctor` and `bsim start --dry-run` pick `"--fake-flag"` as the executable instead of `setup.dsh` and drop remaining args.

## 根因

`packages/bizsim-pack/scripts/bsim/commands/doctor.ts` (`doctor.run`) and `packages/bizsim-pack/scripts/bsim/commands/start.ts` (`start.run`) blindly select `setup?.dshArgs?.find(entry => typeof entry === "string")` as executable without checking whether `setup.dsh` is Node and `dshArgs[0]` is a `.mjs`/`.js` script. Boundary: valid `node <script.mjs>` invocations stay supported.

## 复现

`setup.json` with `dsh: "/bin/echo"`, `dshArgs: ["--fake-flag"]`:
- `doctor.run` → `dsh: ok: false, "--fake-flag --version failed"`
- `start.run({ "dry-run": true })` → `{"file":"--fake-flag","args":["--profile","bizsim",...]}`

## 本该红的检查

`doctor`/`start` 单元测试未覆盖含 flag 的 `setup.dshArgs`。

## 修复编组

- 编组: cluster
- 共同契约: `doctor`, `start`, and `setup-record` must agree with `profileDir` and `vendor/dsh` on `dshArgs`, profile keys, `dsh.bundle.patch`, and `lstat` symlink reporting.
- 同组: BUG-1080, BUG-1081, BUG-1087, BUG-1088

## 修好判据

- 永久回归: `tests/cli/round7-cli-truth.e2e.ts` :: `does not execute first dshArgs flag string as binary in doctor or start`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "does not execute first dshArgs flag string as binary in doctor or start" tests/cli/round7-cli-truth.e2e.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1080-doctor-start-dshargs-flag-exec-confusion` -> RED (reverse patch) -> GREEN (clean HEAD at 88186969)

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
 
diff --git b/packages/bizsim-pack/scripts/bsim/commands/start.ts a/packages/bizsim-pack/scripts/bsim/commands/start.ts
index 25fc03ee..f5713ac8 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/start.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/start.ts
@@ -6,7 +6,6 @@ import {
   agentTeamOwnerConflict,
   currentPack,
   dshInvocation,
-  recordedDshOf,
   expandHome,
   profileBundles,
   readSetup,
@@ -96,7 +95,9 @@ export const start = {
       )
     }
     const givenDsh = typeof flags.dsh === 'string' && flags.dsh !== '' ? flags.dsh : undefined
-    const invocation = dshInvocation({ ...flags, dsh: givenDsh ?? recordedDshOf(setup) })
+    const recordedArg = setup?.dshArgs?.find((entry): entry is string => typeof entry === 'string')
+    const recordedDsh = recordedArg ?? (typeof setup?.dsh === 'string' && setup.dsh !== '' ? setup.dsh : undefined)
+    const invocation = dshInvocation({ ...flags, dsh: givenDsh ?? recordedDsh })
     const args = [...invocation.args, '--profile', profile, '--port', String(port), '--no-open']
     // The selected home must reach the child; otherwise dsh falls back to the
     // ambient/global home and boots a profile that the user did not select.
diff --git b/packages/bizsim-pack/scripts/bsim/env.ts a/packages/bizsim-pack/scripts/bsim/env.ts
index baf2f974..8326deeb 100644
--- b/packages/bizsim-pack/scripts/bsim/env.ts
+++ a/packages/bizsim-pack/scripts/bsim/env.ts
@@ -45,7 +45,7 @@ export interface PackageManifestJson {
   readonly dependencies?: Readonly<Record<string, unknown>> | undefined
   readonly dsh?: {
     readonly profile?: { readonly bundles?: readonly unknown[] | undefined } | undefined
-    readonly bundle?: { readonly patch?: string | readonly unknown[] | undefined } | undefined
+    readonly bundle?: { readonly patch?: readonly unknown[] | undefined } | undefined
   } | undefined
   readonly [key: string]: unknown
 }
@@ -295,16 +295,6 @@ export function currentPack(): { readonly root: string; readonly identity: PackI
   return { root: packRoot(), identity: packIdentity() }
 }
 
-/** Resolve the `dsh` executable from a setup record without treating flag strings as binaries. */
-export function recordedDshOf(
-  setup: { readonly dsh?: unknown; readonly dshArgs?: readonly unknown[] | undefined } | null | undefined,
-): string | undefined {
-  const firstArg = setup?.dshArgs?.[0]
-  const setupIsNode = typeof setup?.dsh === 'string' && /(?:^|[\\/])node(?:\.exe)?$/i.test(setup.dsh)
-  if (setupIsNode && typeof firstArg === 'string' && /\.(?:mjs|cjs|js)$/i.test(firstArg)) return firstArg
-  return typeof setup?.dsh === 'string' && setup.dsh !== '' ? setup.dsh : undefined
-}
-
 /** One executable + fixed args; a source CLI runs through Node. */
 export function dshInvocation(flags: Readonly<Record<string, unknown>> = {}): DshInvocation {
   const raw = asText(flags.dsh ?? process.env.DSH_BIN ?? 'dsh', 'dsh')
```

## 修复关联

- `packages/bizsim-pack/scripts/bsim/commands/doctor.ts` (`doctor.run`)
- `packages/bizsim-pack/scripts/bsim/commands/start.ts` (`start.run`)
- 来源：Round 7 Hunter #2。
