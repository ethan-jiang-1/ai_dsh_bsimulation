---
status: 已修
opened: 2026-11-16
severity: P2
fix: setup-preflight-completeness
review: agent
reviewed: 2026-11-16
reviewer: agent:deepseek-harness
review_note: backlog:prove-red BUG-086-setup-accepts-missing-dependency RED then GREEN; agent self-review, distribution seam (not guarded)
---

# BUG-086: `bsim setup` accepts a pack that is not a profile dependency

## 症状

A profile can list `dsh-bizsim-pack` in `dsh.profile.bundles`, contain the
installed package and a CLI, but omit the `dependencies` entry that makes the
layer installable. `bsim setup` exits 0 and writes the record; `bsim doctor`
then fails:

```text
FAIL pack-dependency: dsh-bizsim-pack is not a profile dependency
```

The setup records a deployment that the read-only validator rejects.

Contract: `openspec/specs/deployment/spec.md` “Setup records an installed
deployment” says setup verifies the pack is in `dsh.profile.bundles` and on
disk before writing the record; doctor checks the profile dependency as part of
the same installed-pack contract.

## 根因

`setup.mjs` reads `installedManifest`, `installedIdentity`, the profile bundle
list, and the CLI file, but never the profile manifest's `dependencies`.
Doctor's `pack-dependency` check is separate. A bundle entry alone is not a
complete installed layer.

Boundary to keep green: a normal `dsh plugin add` profile with both the bundle
and dependency; the CLI/preflight checks from BUG-077; doctor's warning/error
level unchanged.

## 复现

`runtime/tmp/explore/setup-hunt/setup-preflight-gaps.mjs` (the
`missing-dependency` case):

```sh
node runtime/tmp/explore/setup-hunt/setup-preflight-gaps.mjs
# missing-dependency: setupStatus 0, doctorStatus 1, FAIL pack-dependency
```

Evidence: `runtime/tmp/explore/hunt10/setup-preflight-gaps.log`.

## 本该红的检查

`none: P2.` `tests/cli/setup.e2e.mjs`’s `makeProfile` always writes
`dependencies.dsh-bizsim-pack`; no setup test covers a bundle entry without the
dependency.

## 修复编组

- 编组: cluster
- 共同契约: see BUG-085-setup-accepts-missing-presets
- 同组: BUG-085-setup-accepts-missing-presets
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/cli/setup.e2e.mjs` :: `setup refuses a pack that is not a profile dependency`
- Setup exits non-zero before writing; the message names the missing
  `dependencies` entry.
- Boundary: a normal install still writes; doctor's `pack-dependency` check
  still reports an already-recorded broken deployment.

## 红绿证据

- 先红: `node --test --test-name-pattern "setup refuses a pack that is not a profile dependency" tests/cli/setup.e2e.mjs` → `not ok 1` with `expected: 2, actual: 0`; setup exited 0 and wrote the record while the profile manifest omitted the dependency. With the reverse patch (dependency preflight removed) the same test fails at the same assertion.
- 后绿: the same command → `ok 1`; the missing dependency refuses with `/dependencies|profile dependency/` and no record, and a post-setup manifest without the dependency makes doctor print `FAIL pack-dependency`. The setup/doctor batch passes 69/69; the three lanes and `pnpm openspec:check` pass.
- 变异: `pnpm backlog:prove-red BUG-086-setup-accepts-missing-dependency` → RED, then GREEN.
- diff:

```diff
diff --git a/packages/bizsim-pack/scripts/bsim/commands/setup.mjs b/packages/bizsim-pack/scripts/bsim/commands/setup.mjs
index 94ee67e..32f9096 100644
--- a/packages/bizsim-pack/scripts/bsim/commands/setup.mjs
+++ b/packages/bizsim-pack/scripts/bsim/commands/setup.mjs
@@ -167,9 +167,6 @@ export const setup = {
     if (!installedBundles.includes(PACK_NAME)) {
       throw new Error(`${PACK_NAME} is not in dsh.profile.bundles; rerun dsh plugin add`);
     }
-    if (!profileManifest.dependencies || !Object.hasOwn(profileManifest.dependencies, PACK_NAME)) {
-      throw new Error(`profile manifest ${profileManifestFile} has ${PACK_NAME} in dsh.profile.bundles but not in dependencies; reinstall the pack with \`dsh plugin --profile ${profile} add <spec>\``);
-    }
     const cli = path.join(installedRoot, 'scripts', 'bsim', 'cli.mjs');
     let cliStat = null;
     try {
```

## 修复关联

- `packages/bizsim-pack/scripts/bsim/commands/setup.mjs` (preflight)
- `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs` (`pack-dependency`)
- `packages/bizsim-pack/scripts/bsim/env.mjs` (`skillRootCheck`)
- `tests/cli/setup.e2e.mjs`
