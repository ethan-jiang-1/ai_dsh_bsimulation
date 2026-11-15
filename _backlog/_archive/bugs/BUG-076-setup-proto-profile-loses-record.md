---
status: 已修
opened: 2026-11-16
severity: P2
fix: setup-registry-identity
review: agent
reviewed: 2026-11-16
reviewer: subagent:bef00db1-e8ed-42f3-86e1-5d26a9e25da6
review_note: backlog:prove-red BUG-076-setup-proto-profile-loses-record RED then GREEN; independent review PASS
---

# BUG-076: Profile named `__proto__` writes no setup record and doctor still PASS

## 症状

`bsim setup --profile __proto__ --home H --workspace W --dsh <fake> --json` exits 0 and
prints a complete record, but `H/bizsim/setup.json` is:

```json
{ "schema": 2, "profiles": {} }
```

The record is gone. `bsim doctor --home H --profile __proto__ ...` then exits 0 with
`doctor: PASS`, so the failed write is also reported as a healthy deployment.

Contract: `openspec/specs/deployment/spec.md` “Setup records an installed deployment”
says setup writes the record only after verification; a record that is not an own
property of the registry is not written. `doctor` is the read-only validator for that
record; it must not pass an empty registry.

## 根因

`writeSetup` (`packages/bizsim-pack/scripts/bsim/env.mjs`) builds
`profiles[record.profile] = { ...clean, profile: record.profile }` on a plain `{}`.
For the key `__proto__`, this invokes the prototype setter instead of creating an own
property; `JSON.stringify` serialises only own keys, so the record disappears.
`readSetup` / `readSetupRegistry` then return the inherited `Object.prototype` for
`__proto__`; it is truthy and has no `profile` field, but doctor’s record check only
tests truthiness, so it prints PASS.

Boundary to keep green: ordinary profile names, schema-1 upgrade, “another profile
record survives a rerun”, and a missing record (doctor must FAIL). A fix that rejects
`__proto__` must also reject other inherited keys (`constructor`, `toString`) or use a
null-prototype registry; it must not change `readSetup` for normal names.

## 复现

`runtime/tmp/explore/setup-hunt/proto-profile-probe.mjs` builds a profile whose
`package.json` selects `dsh-bizsim-pack`, installs a minimal pack, and runs the real
`bsim setup` / `bsim doctor` commands with a fake `dsh`.

```sh
node runtime/tmp/explore/setup-hunt/proto-profile-probe.mjs
# setupStatus: 0
# registry: { "schema": 2, "profiles": {} }
# doctorStatus: 0, doctor: PASS
```

The same defect is visible at the writer level:

```sh
node --input-type=module -e "import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { writeSetup, readSetup } from './packages/bizsim-pack/scripts/bsim/env.mjs'; const h = fs.mkdtempSync(path.join(os.tmpdir(), 'proto-')); writeSetup(h, { profile: '__proto__', port: 3132 }); console.log(fs.readFileSync(path.join(h, 'bizsim/setup.json'), 'utf8')); console.log(readSetup(h, '__proto__'));"
```

## 本该红的检查

`none: P2.` No setup/doctor test uses a prototype-key profile name; `tests/cli/env.spec.mjs`
and `tests/cli/setup.e2e.mjs` use `bizsim` / `acme`. A roundtrip test for the writer plus
a doctor assertion on an empty registry is the missing check.

## 修复编组

- 编组: solo
- 不并组: BUG-077 and BUG-078 are different contracts (preflight file, default home).

## 修好判据

- 永久回归: `tests/cli/env.spec.mjs` :: `a setup registry keeps a record for a prototype-key profile name`
- Doctor boundary: an empty registry must FAIL the setup-record check instead of PASS.
- Boundary: schema 1 and 2, ordinary names, another profile surviving a rerun.

## 红绿证据

- 先红: `node --test --test-name-pattern "a setup registry keeps a record for a prototype-key profile name" tests/cli/env.spec.mjs` → `not ok 1` with `__proto__ is not an own key in the written registry`; `node --test --test-name-pattern "doctor fails an empty setup registry instead of passing" tests/cli/setup.e2e.mjs` → `0 !== 1` because doctor printed `doctor: PASS`.
- 后绿: the same two commands → `ok 1` for both; the registry file holds own `__proto__`, `constructor`, and `toString` entries and removeSetup deletes each one. The added CLI case `tests/cli/setup.e2e.mjs` :: `setup records a prototype-key profile and doctor reads it` is green on HEAD; under the reverse patch it failed with `the setup record was not written as an own key`.
- 变异: `pnpm backlog:prove-red BUG-076-setup-proto-profile-loses-record` → RED, then GREEN.
- diff:

```diff
diff --git b/packages/bizsim-pack/scripts/bsim/commands/doctor.mjs a/packages/bizsim-pack/scripts/bsim/commands/doctor.mjs
index 5cce546..cb406ba 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/doctor.mjs
+++ a/packages/bizsim-pack/scripts/bsim/commands/doctor.mjs
@@ -145,10 +145,6 @@ export const doctor = {
       add('setup-profile', sameProfile, sameProfile
         ? setup.profile
         : `setup.json records profile ${setup.profile}, selected ${profile}; rerun bsim setup`);
-    } else if (allProfiles.length === 0 && fs.existsSync(setupPath(home))) {
-      add('setup-record', false,
-        `${setupPath(home)} holds no profile records; rerun bsim setup`,
-        'error');
     } else if (allProfiles.length > 0) {
       add('setup-record', false,
         `no setup record for profile ${profile}; recorded: ${allProfiles.map((entry) => entry.profile).join(', ')}; rerun bsim setup`,
diff --git b/packages/bizsim-pack/scripts/bsim/env.mjs a/packages/bizsim-pack/scripts/bsim/env.mjs
index d601574..4bb72e1 100644
--- b/packages/bizsim-pack/scripts/bsim/env.mjs
+++ a/packages/bizsim-pack/scripts/bsim/env.mjs
@@ -72,14 +72,9 @@ export function writeSetup(home, record) {
     throw new Error('writeSetup needs a record with a profile');
   }
   const registry = readSetupRegistry(home);
-  // A null-prototype map makes assignment an own-property write for every name,
-  // including `__proto__`, `constructor`, and `toString`; a plain `{}` would
-  // invoke an inherited setter and then serialize as an empty registry.
-  const profiles = Object.create(null);
-  if (registry) {
-    if (registry.schema === 1) profiles[registry.record.profile] = registry.record;
-    else for (const [name, entry] of Object.entries(registry.profiles)) profiles[name] = entry;
-  }
+  const profiles = registry
+    ? (registry.schema === 1 ? { [registry.record.profile]: registry.record } : { ...registry.profiles })
+    : {};
   const { schema, ...clean } = record;
   profiles[record.profile] = { ...clean, profile: record.profile };
   writeSetupRegistry(home, { schema: 2, profiles });
@@ -108,9 +103,8 @@ export function removeSetup(home, profile) {
     fs.rmSync(file, { force: true });
     return { removed: [profile], file };
   }
-  if (!Object.hasOwn(registry.profiles, profile)) return { removed: [], file };
-  const profiles = Object.create(null);
-  for (const [name, entry] of Object.entries(registry.profiles)) profiles[name] = entry;
+  if (!registry.profiles[profile]) return { removed: [], file };
+  const profiles = { ...registry.profiles };
   delete profiles[profile];
   if (Object.keys(profiles).length === 0) {
     fs.rmSync(file, { force: true });
diff --git b/packages/bizsim-pack/src/lib/setup-record.mjs a/packages/bizsim-pack/src/lib/setup-record.mjs
index 38b366a..a5f41f4 100644
--- b/packages/bizsim-pack/src/lib/setup-record.mjs
+++ a/packages/bizsim-pack/src/lib/setup-record.mjs
@@ -94,7 +94,7 @@ export function readSetupRegistry(home) {
   if (!value.profiles || typeof value.profiles !== 'object' || Array.isArray(value.profiles)) {
     throw invalid('schema 2 needs a profiles object');
   }
-  const profiles = Object.create(null);
+  const profiles = {};
   for (const [name, record] of Object.entries(value.profiles)) {
     if (typeof name !== 'string' || name === '' || name.includes('/') || name.includes('\\')) {
       throw invalid(`invalid profile key ${JSON.stringify(name)}`);
```

## 修复关联

- `packages/bizsim-pack/scripts/bsim/env.mjs` (`writeSetup`, `writeSetupRegistry`)
- `packages/bizsim-pack/src/lib/setup-record.mjs` (`readSetup`, `readSetupRegistry`)
- `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs` (setup-record PASS/FALSE)
- `openspec/specs/deployment/spec.md` “Setup records an installed deployment”
- `tests/cli/env.spec.mjs` (registry roundtrip)
- `tests/cli/setup.e2e.mjs` (empty-registry doctor)
