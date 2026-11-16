---
status: 已修
opened: 2026-11-16
severity: P2
fix: dsh-home-boundaries
review: agent
reviewed: 2026-11-16
reviewer: subagent:1ec7890b-9f1d-43e7-9bda-e6848132955e
review_note: backlog:prove-red BUG-093-nested-home-inside-global RED then GREEN; independent review PASS
---

# BUG-093: A home nested inside `~/.dsh` is accepted without `--allow-global`

## 症状

With `HOME` pointing at a temporary OS home and no `DSH_HOME`:

```sh
bsim setup --home "$HOME/.dsh/nested" --workspace ... --dsh <fake> --json
# exit 0, writes $HOME/.dsh/nested/bizsim/setup.json
```

`isGlobalHome` compares canonical paths for equality with `~/.dsh`; a
descendant is “not the global home”. The command writes a DSH home inside the
global DSH home without `--allow-global`, mixing a second profile/setup tree
into the directory that sessions and profiles own.

Contract: `openspec/specs/deployment/spec.md` “Global home” refuses the
user's `~/.dsh` unless `--allow-global` is present; the repository rule is
“never write `~/.dsh`”. A nested home is inside that root.

## 根因

`isGlobalHome` (`packages/bizsim-pack/scripts/bsim/env.mjs`) is
`canonicalPath(home) === canonicalPath(path.join(os.homedir(), '.dsh'))`. It
does not use containment. `setup` calls it on the `--home` value, then
`ensureDirectory`/`ensureWebProfile`/`writeSetup` write the nested tree.

Boundary to keep green: `--home ~/.dsh` exact still refuses without
`--allow-global`; `--allow-global` exact still allows; a normal home under the
OS home but outside `.dsh` still works; a path under a *different* DSH home
(custom `DSH_HOME`) follows BUG-084's rule.

## 复现

`runtime/tmp/explore/setup-hunt/nested-global-home.mjs` pre-creates a profile
inside `$HOME/.dsh/nested` and runs the real setup:

```sh
node runtime/tmp/explore/setup-hunt/nested-global-home.mjs
# status: 0
# setupFile: true
# record: .../fakehome/.dsh/nested
```

Evidence: `runtime/tmp/explore/hunt10/nested-global-home.log`.

## 本该红的检查

`none: P2.` `tests/cli/setup.e2e.mjs` tests the exact global home and a
symlink to the pack; no test covers a descendant of `~/.dsh`. `isGlobalHome`’s
unit tests (if any) compare equality only.

## 修复编组

- 编组: cluster
- 共同契约: see BUG-084-configured-home-leaves-global-unprotected
- 同组: BUG-084-configured-home-leaves-global-unprotected
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/cli/setup.e2e.mjs` :: `setup refuses a home nested inside the global DSH home`
- `--home` equal to or inside `~/.dsh` refuses without `--allow-global`; the
  message names the global root; `--allow-global` exact still allows.
- Boundary: exact global home, symlinked global home, custom home, OS-home project.

## 红绿证据

- 先红: `node --test --test-name-pattern "setup refuses a home nested inside the global DSH home" tests/cli/setup.e2e.mjs` → `not ok 1` with `expected: 2, actual: 0`; setup wrote `$HOME/.dsh/nested/bizsim/setup.json`. With the reverse patch (`isGlobalHome` uses equality) the same test fails at the same assertion.
- 后绿: the same command → `ok 1`; `bsim setup --home "$HOME/.dsh" --allow-global` still writes the exact global home; the affected batch passes 114/114; `pnpm test:spec`, `pnpm test:checks`, `pnpm test:e2e`, and `pnpm openspec:check` pass.
- 变异: `pnpm backlog:prove-red BUG-093-nested-home-inside-global` → RED, then GREEN.
- diff:

```diff
diff --git a/packages/bizsim-pack/scripts/bsim/env.mjs b/packages/bizsim-pack/scripts/bsim/env.mjs
index c01d8c0..525ffd2 100644
--- a/packages/bizsim-pack/scripts/bsim/env.mjs
+++ b/packages/bizsim-pack/scripts/bsim/env.mjs
@@ -34,9 +34,7 @@ export function globalHomeRoot() {
 }
 
 export function isGlobalHome(home) {
-  // The exact global home and every descendant are global; a sibling `~/.dsh2`
-  // is not. `insidePath` canonicalizes both sides.
-  return insidePath(globalHomeRoot(), home);
+  return canonicalPath(home) === canonicalPath(globalHomeRoot());
 }
 
 export function profileDir(home, profile = DEFAULT_PROFILE) {
```

## 修复关联

- `packages/bizsim-pack/scripts/bsim/env.mjs` (`isGlobalHome`)
- `packages/bizsim-pack/scripts/bsim/commands/setup.mjs`
- `packages/bizsim-pack/scripts/bsim/commands/clean.mjs`, `uninstall.mjs` (same predicate)
- `tests/cli/setup.e2e.mjs`
