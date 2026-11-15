---
status: 已修
opened: 2026-11-16
severity: P2
fix: setup-cli-preflight
review: agent
reviewed: 2026-11-16
reviewer: subagent:2fcb4f48-2d89-4b01-a2c0-c31cf8c74c02
review_note: backlog:prove-red BUG-077-setup-records-missing-cli RED then GREEN; independent review PASS
---

# BUG-077: `bsim setup` records a CLI path that does not exist

## 症状

A profile can select `dsh-bizsim-pack` and contain
`node_modules/dsh-bizsim-pack/package.json` while the pack layer has no
`scripts/bsim/cli.mjs`. `bsim setup` exits 0, writes the record, and prints
`bsim: <home>/profiles/bizsim/node_modules/dsh-bizsim-pack/scripts/bsim/cli.mjs`.
That path does not exist; `bsim doctor` then reports `FAIL pack-cli`.

Contract: `openspec/specs/deployment/spec.md` “Setup records an installed deployment”
requires setup to verify the pack “in `dsh.profile.bundles` and on disk” before it
writes the record (workspace, port, pack identity, CLI path, start command). A CLI
path that is missing is not an installed deployment.

## 根因

The setup preflight (`packages/bizsim-pack/scripts/bsim/commands/setup.mjs`) checks
`installedManifest`, `packIdentity`, and the profile bundle list, then constructs
`cli = path.join(installedRoot, 'scripts', 'bsim', 'cli.mjs')` without a stat. A
`cli.mjs` directory passes the same way because only the path string is recorded.
Doctor has a separate `pack-cli` check, so the two commands disagree: setup says
success, doctor says failure.

Boundary to keep green: a normal layer with a file `cli.mjs`; a pack whose manifest is
missing (still refuses earlier); doctor’s `pack-cli` check and its message.

## 复现

`runtime/tmp/explore/setup-hunt/missing-cli-probe.mjs` creates a minimal profile with
`dependencies: { "dsh-bizsim-pack": "file:x" }` and no `scripts/bsim/cli.mjs`, then runs
the real CLI:

```sh
node runtime/tmp/explore/setup-hunt/missing-cli-probe.mjs
# setupStatus: 0
# cli: .../scripts/bsim/cli.mjs, cliExists: false
# doctorStatus: 1, FAIL pack-cli
```

## 本该红的检查

`none: P2.` `tests/cli/setup.e2e.mjs`’s `makeProfile` always writes a CLI; no test
covers a selected pack layer with a missing or non-file CLI. The setup preflight has no
“the recorded start surface exists” assertion.

## 修复编组

- 编组: solo
- 不并组: BUG-076 is registry identity; BUG-078 is the default DSH home boundary.

## 修好判据

- 永久回归: `tests/cli/setup.e2e.mjs` :: `setup refuses a pack layer without scripts/bsim/cli.mjs`
- Setup exit non-zero before writing the record; the message names the missing CLI path.
- Boundary: normal install still writes; `doctor` remains the read-only check and still
  reports `FAIL pack-cli` for an already-recorded broken deployment.

## 红绿证据

- 先红: `node --test --test-name-pattern "setup refuses a pack layer without scripts/bsim/cli.mjs" tests/cli/setup.e2e.mjs` → `not ok 1` with `0 !== 2`; setup printed a complete deployment and wrote `setup.json` for a layer with no CLI.
- 后绿: the same command → `ok 1` for a missing CLI and for a directory at the CLI path; the record file does not exist after each refusal, and doctor still prints `FAIL pack-cli` for a deployment broken after setup.
- 变异: `pnpm backlog:prove-red BUG-077-setup-records-missing-cli` → RED, then GREEN.
- diff:

```diff
diff --git b/packages/bizsim-pack/scripts/bsim/commands/setup.mjs a/packages/bizsim-pack/scripts/bsim/commands/setup.mjs
index 4c40e52..baed52b 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/setup.mjs
+++ a/packages/bizsim-pack/scripts/bsim/commands/setup.mjs
@@ -164,15 +164,6 @@ export const setup = {
       throw new Error(`${PACK_NAME} is not in dsh.profile.bundles; rerun dsh plugin add`);
     }
     const cli = path.join(installedRoot, 'scripts', 'bsim', 'cli.mjs');
-    let cliStat = null;
-    try {
-      cliStat = fs.statSync(cli);
-    } catch {
-      cliStat = null;
-    }
-    if (!cliStat?.isFile()) {
-      throw new Error(`installed pack has no scripts/bsim/cli.mjs at ${cli}; reinstall dsh-bizsim-pack in the profile`);
-    }
 
     const record = {
       home,
```

## 修复关联

- `packages/bizsim-pack/scripts/bsim/commands/setup.mjs` (preflight)
- `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs` (`pack-cli`)
- `tests/cli/setup.e2e.mjs` (missing CLI and directory-at-CLI cases)
- `openspec/specs/deployment/spec.md` “Setup records an installed deployment”
