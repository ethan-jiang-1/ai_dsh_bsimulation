---
status: 已修
opened: 2026-11-16
severity: P2
fix: default-home-containment
review: agent
reviewed: 2026-11-16
reviewer: subagent:c64fba12-c589-4c4a-b8e8-178d703ca203
review_note: backlog:prove-red BUG-078-init-writes-default-global-home RED then GREEN; independent review PASS
---

# BUG-078: `bsim init` writes a case under the default global DSH home

## 症状

With `HOME` pointing at a temporary OS home, `~/.dsh` present, and `DSH_HOME` unset:

```sh
bsim init --workspace "$HOME/.dsh" --bp ... --slug global-unset --type quick_review
# exit 0, creates $HOME/.dsh/runs/case-global-unset and .bizsim.json
```

With the same path passed as `DSH_HOME`, the same command exits 2:
`workspace ... is inside the DSH home`. The default home is therefore not protected,
while the explicit one is.

Contract: `openspec/specs/deployment/spec.md` resolves the host home as “explicit home,
`BSIM_HOME`, `DSH_HOME`, then `~/.dsh`”, and “A run bundle SHALL live inside a user-owned
workspace, outside the pack root and outside `$DSH_HOME`.” `bsim setup --workspace
"$HOME/.dsh"` also accepts the global home before the init step.

## 根因

`dshHome()` in `packages/bizsim-pack/src/lib/paths.mjs` returns `null` when neither
`BSIM_HOME` nor `DSH_HOME` is set. `assertCaseRoot` / `protectedCaseRoots` only add the
home roots when `dshHome()` is non-null, so the default `~/.dsh` is never in the
containment set. `setup` passes only its resolved local home to `assertWorkspace`, so it
also accepts the global home as a workspace. The two resolvers disagree: deployment says
the fallback is `~/.dsh`; the case-root guard treats it as absent.

Boundary to keep green: an explicit `DSH_HOME`/`BSIM_HOME` still refuses its own home;
a workspace under the OS home but outside `.dsh` is allowed (the deployment scenario
“A workspace outside the app home”); tests that run with `DSH_HOME` unset and temp
workspaces must keep working.

## 复现

`runtime/tmp/explore/setup-hunt/global-init-probe.mjs` sets `HOME` to a temp dir, creates
`$HOME/.dsh`, and runs the real CLI twice:

```sh
node runtime/tmp/explore/setup-hunt/global-init-probe.mjs
# unset:    status 0, runs=[".bizsim.json",".gitignore","case-global-unset"]
# explicit: status 2, "inside the DSH home"
```

`runtime/tmp/explore/setup-hunt/global-home-probe.mjs` shows setup recording the same
global home as `workspace.path`; init then follows.

## 本该红的检查

`none: P2.` The workspace boundary tests call `init` with an explicit `home` or an
explicit `DSH_HOME`; none exercises the default fallback with an OS-home fake. The
`setup --workspace` tests likewise cover pack/home/profile roots but not `~/.dsh`.

## 修复编组

- 编组: solo
- 不并组: BUG-076/077 are setup write/preflight defects; this is home resolution.

## 修好判据

- 永久回归: `tests/cli/init-workspace.e2e.mjs` :: `init refuses the default global DSH home when DSH_HOME is unset`
- With `DSH_HOME`/`BSIM_HOME` unset, `$HOME/.dsh` and its descendants are refused before
  the run set is written; the message names the resolved default home.
- Boundary: explicit home behavior unchanged; a workspace under the OS home but outside
  `.dsh` still succeeds; `portableCaseText`/trace lookups keep their current semantics.

## 红绿证据

- 先红: `node --test --test-name-pattern "init refuses the default global DSH home when DSH_HOME is unset" tests/cli/init-workspace.e2e.mjs` → `not ok 1`; init exited 0 and created `$HOME/.dsh/runs`. `node --test --test-name-pattern "setup refuses the default global DSH home as a workspace" tests/cli/setup.e2e.mjs` → `not ok 1` with `0 !== 2`; setup wrote a record naming the global home.
- 后绿: the same two commands → `ok 1`; each refusal names the resolved default home and leaves the run set / setup record unwritten, while a sibling project under the fake OS home initializes.
- 变异: `pnpm backlog:prove-red BUG-078-init-writes-default-global-home` → RED, then GREEN.
- diff:

```diff
diff --git b/packages/bizsim-pack/src/lib/paths.mjs a/packages/bizsim-pack/src/lib/paths.mjs
index c5f017d..3256fe7 100644
--- b/packages/bizsim-pack/src/lib/paths.mjs
+++ a/packages/bizsim-pack/src/lib/paths.mjs
@@ -147,24 +147,15 @@ function dshHome() {
   return raw === '' ? null : path.resolve(raw);
 }
 
-/**
- * The homes that can hold DSH-owned data: the explicitly configured home, or
- * the spec's default `~/.dsh` fallback. `portableCaseText` keeps using
- * `dshHome()` so trace output only rewrites a home the environment named.
- */
-export function dshHomeRoots() {
-  const configured = dshHome();
-  return [configured ?? path.resolve(os.homedir(), '.dsh')];
-}
-
 /**
  * Roots that never hold a case: the pack, the profile tree, session state,
  * deployment metadata, the first-use workspace, and the home itself. A case
  * under the OS home is allowed; only a DSH-owned root is not.
  */
 function protectedCaseRoots() {
+  const home = dshHome();
   const roots = [{ label: 'pack', path: packRoot() }];
-  for (const home of dshHomeRoots()) {
+  if (home) {
     roots.push(
       { label: 'profiles tree', path: path.join(home, 'profiles') },
       { label: 'session state', path: path.join(home, 'sessions') },
@@ -199,15 +190,14 @@ export function assertCaseTarget(dir) {
 /** Refuse a case root inside a DSH-owned root before the first write. */
 export function assertCaseRoot(dir) {
   const target = path.resolve(dir);
+  const home = dshHome();
   for (const root of protectedCaseRoots()) {
     if (insidePath(root.path, target)) {
       throw new GrammarError(RULE.CONTAINMENT, `case root ${target} is inside the ${root.label} (${root.path}); choose a directory outside it`);
     }
   }
-  for (const home of dshHomeRoots()) {
-    if (insidePath(home, target)) {
-      throw new GrammarError(RULE.CONTAINMENT, `case root ${target} is inside the DSH home (${home}); choose a directory outside it`);
-    }
+  if (home && insidePath(home, target)) {
+    throw new GrammarError(RULE.CONTAINMENT, `case root ${target} is inside the DSH home (${home}); choose a directory outside it`);
   }
   return target;
 }
diff --git b/packages/bizsim-pack/src/lib/workspace.mjs a/packages/bizsim-pack/src/lib/workspace.mjs
index e4c18a2..f4ece31 100644
--- b/packages/bizsim-pack/src/lib/workspace.mjs
+++ a/packages/bizsim-pack/src/lib/workspace.mjs
@@ -1,6 +1,6 @@
 import fs from 'node:fs';
 import path from 'node:path';
-import { canonicalPath, dshHomeRoots, insidePath } from './paths.mjs';
+import { canonicalPath, insidePath } from './paths.mjs';
 
 /** A run set is `<something>/runs`-shaped content: a marker or a real run child. */
 export function qualifiesAsRunSet(dir) {
@@ -113,20 +113,15 @@ function refuseProtected(target, { packRoot, home }) {
   if (packRoot && insidePath(packRoot, target)) {
     throw new Error(`workspace ${target} is inside the pack (${packRoot}); choose a project directory outside it`);
   }
-  const homes = [];
-  if (home) homes.push(path.resolve(home));
-  for (const root of dshHomeRoots()) {
-    if (!homes.includes(root)) homes.push(root);
-  }
-  for (const homeRoot of homes) {
-    if (insidePath(homeRoot, target)) {
-      throw new Error(`workspace ${target} is inside the DSH home (${homeRoot}); choose a project directory outside it`);
+  if (home) {
+    if (insidePath(home, target)) {
+      throw new Error(`workspace ${target} is inside the DSH home (${home}); choose a project directory outside it`);
     }
     for (const [label, guarded] of [
-      ['profiles tree', path.join(homeRoot, 'profiles')],
-      ['session state', path.join(homeRoot, 'sessions')],
-      ['deployment metadata', path.join(homeRoot, 'bizsim')],
-      ['workspace documents', path.join(homeRoot, 'workspace-documents')],
+      ['profiles tree', path.join(home, 'profiles')],
+      ['session state', path.join(home, 'sessions')],
+      ['deployment metadata', path.join(home, 'bizsim')],
+      ['workspace documents', path.join(home, 'workspace-documents')],
     ]) {
       if (insidePath(guarded, target)) {
         throw new Error(`workspace ${target} is inside the ${label} (${guarded}); choose a project directory outside it`);
```

## 修复关联

- `packages/bizsim-pack/src/lib/paths.mjs` (`dshHome`, `assertCaseRoot`, `protectedCaseRoots`)
- `packages/bizsim-pack/src/lib/init.mjs` (case-root call)
- `packages/bizsim-pack/scripts/bsim/commands/setup.mjs` (workspace boundary call)
- `openspec/specs/deployment/spec.md` “Setup resolves the host home and validates data roots”
- `tests/cli/init-workspace.e2e.mjs` (default-home refusal)
- `tests/cli/setup.e2e.mjs` (setup workspace refusal)
