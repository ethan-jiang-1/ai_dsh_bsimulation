---
status: 已修
opened: 2026-11-22
severity: P1
fix: workspace-runset-containment
review: agent
reviewed: 2026-11-22
reviewer: subagent:e4b5d808-c414-43c4-a72f-7af4469b69bc
review_note: backlog:prove-red BUG-193-workspace-runs-symlink-escape RED then GREEN; REVIEW PASS (subagent e4b5d808): init/adopt/new-case/settings/cases read all refuse a symlinked or non-directory runs; sweep leaves only the owner, the predicate, and doctor's diagnostic fallback; spec delta additive, no test bent. Nits: ancestor-walk fail-closed and the doctor fallback spelling recorded in design Risks; design Decision 5 payload and the card route repro aligned.
---

# BUG-193: A workspace with a symlinked runs directory escapes the project for init, settings, cases, and adopt

## 症状

一个 workspace 的 `runs/` 是指向 workspace 外目录的符号链接时，产品把“产品状态在
`<workspace>/runs/`”当成字面路径，实际写/读都落到链接目标：

```text
$ mkdir ws outside && ln -s "$PWD/outside" ws/runs
$ bsim init --workspace ws --slug cli-symlink-write --bp bp.md --type quick_review
exit 0
$ ls outside
case-cli-symlink-write

POST /bizsim/cases/new {workspace: ws, slug: "symlink-write-probe", ...}
201 { "casePath": ".../ws/runs/case-symlink-write-probe", ... }
$ ls outside
case-symlink-write-probe

POST /bizsim/run-settings {workspace: ws, settings: {pace: "slow", ...}}
200
$ ls outside
_run-settings.json
```

读侧同样：`POST /bizsim/cases {paths:[".../leak-ws"]}` 在 `leak-ws/runs` 指向另一个
workspace 的 `runs` 时，返回 9 个案例，路径前缀是 `leak-ws/runs/...`，实际文件在另一个
workspace。`bsim adopt` 走同一个 `ensureRunsDir`/`copyCaseInto` 路径（本轮未单独执行，
代码路径相同）。

这违反本仓的单写者/单布局不变式（AGENTS：产品状态是
`<workspace>/runs/case-<slug>`），并让 `bsim archive`/`export`/备份工具看到的是
workspace 内的链接，而真实数据在别处。

## 根因

触发：workspace 的 `runs` 子目录是一个 symlink（用户为了共享卷/迁移而建，或误建）。
机制：`assertWorkspace` 只 canonicalize 并检查 **workspace 根**，没有检查 `runs` 子路径；
所有消费者随后直接用 `path.join(workspace, 'runs')`，跟随 symlink：

- `packages/bizsim-pack/src/lib/case-create.mjs` 的 `ensureRunsDir`（`bsim init`、
  `POST /bizsim/cases/new`、`bsim adopt`）；
- `packages/bizsim-pack/src/lib/run-settings.mjs` 的 `writeRunSettings`（`POST /bizsim/run-settings`）；
- `packages/bizsim-pack/src/cockpit/cases.mjs` 的 `readWorkspace`（`POST /bizsim/cases` 读侧）。

`paths.mjs` 有 `assertContainedPath`/`insidePath`，但这条写入/读取链没有调用它；route 的
`workspaceOfRequest` 只调用 `assertWorkspace`，看不到 `runs` 链接。若链接目标是 DSH home
或 pack root，`refuseProtected`/`assertCaseRoot` 只看到 workspace 根，写入会绕过本仓的
global-home/pack 保护（本轮没有实际写全局 home；这是代码路径推出的机制，不是执行证据）。
owner：`packages/bizsim-pack/src/lib/workspace.mjs`（`assertWorkspace`，首个应该拒绝/规范化
`runs` 链接的地方）+ `packages/bizsim-pack/src/lib/case-create.mjs`（`ensureRunsDir`）。
boundary：普通 workspace 仍正常创建/读取；`runs` 是普通目录或不存在时行为不变；
`runs` 是 symlink 时应拒绝（或明确 canonicalize 到用户可见的目标并让 UI 显示真实路径），
不能静默写到 workspace 外；`assertWorkspace` 对 run/run-set/pack/home 的拒绝不变。
证伪：若 `ensureRunsDir`/`writeRunSettings`/`readWorkspace` 对 symlink 的 `runs` 返回拒绝，
且 workspace 外没有新文件，本判断不成立。

## 复现

```sh
mkdir -p /tmp/ws /tmp/outside
ln -s /tmp/outside /tmp/ws/runs
printf '# bp\n' > /tmp/bp.md
node packages/bizsim-pack/scripts/bsim/cli.mjs init \
  --workspace /tmp/ws --slug symlink-write --bp /tmp/bp.md --type quick_review
ls /tmp/outside        # case-symlink-write
```

路由复现（dev GUI 已启动；用独立的 `/tmp` workspace，不依赖本机 `runtime/`）：

```sh
mkdir -p /tmp/ws2 /tmp/outside2
ln -s /tmp/outside2 /tmp/ws2/runs
curl -s -X POST "$GUI_URL/bizsim/cases" -H 'content-type: application/json' \
  -d '{"paths":["/tmp/ws2"]}'
# -> 200 + 链接目标里的案件（修复后 400 {"code":"symlink-runs"}）
curl -s -X POST "$GUI_URL/bizsim/run-settings" -H 'content-type: application/json' \
  -d '{"workspace":"/tmp/ws2","settings":{"pace":"slow"}}'
# -> 200 并写进 outside2（修复后 400）
```

## 本该红的检查

`tests/cli/init-workspace.e2e.mjs`、`tests/lib/cockpit/new-case.e2e.mjs`、
`tests/lib/run/run-settings.spec.mjs` 都用普通目录，没有一条“workspace 的 `runs` 是 symlink”
的夹具；`assertWorkspace` 的 containment 测试只覆盖 run/run-set/pack/home，不覆盖
workspace 内部的 `runs` 子路径。`cockpit-cases.e2e.mjs` 测了 posted path 的 run/非 run，
没测 workspace 的 `runs` 链接。检查面停在“workspace 根合法”，没覆盖“状态子目录仍在
workspace 内”。

## 修复编组

- 编组: solo
- 共同契约: the run set is a real directory inside the workspace; no consumer may follow a symlinked `runs` to write or read outside it.
- 同组: —
- 不并组: —

## 修好判据

- 永久回归: `tests/cli/init-workspace.e2e.mjs` :: `a symlinked runs directory is refused before the first write`
- 附加判据: `tests/lib/cockpit/new-case.e2e.mjs` :: `cases/new does not write through a symlinked runs`
- 必须覆盖：`bsim init`、`POST /bizsim/cases/new`、`POST /bizsim/run-settings`、`POST /bizsim/cases`
  对 symlink `runs` 的拒绝（或真实目标被显式记录），且 workspace 外无新文件。
- boundary: 普通 workspace 的 init/new-case/settings/cases 全部不变；缺失 `runs` 仍自动创建；
  `runs` 是文件仍报错；pack/home/run-set 的拒绝不变。

## 红绿证据

- 先红: `43ef396` 的 `node --test --test-name-pattern="a symlinked runs directory is refused before the first write" tests/cli/init-workspace.e2e.mjs`：
  `a symlinked runs must be refused`（`expected 0`, `actual 0`）——`bsim init` 退出 0，案件写进了 workspace 外。
- 后绿: 同一用例 PASS；四入口 suite 60/60（`init-workspace`、`new-case`、`cockpit-cases`、`run-settings`）；
  `workspace-resolve.spec.mjs` 13/13（含新增的 resolver/write-guard 用例）；`adopt`/`doctor`/`runs` 回归 104/104 定向；
  `pnpm verify` 21 gates PASS；`pnpm test` 全 lane PASS。
- 变异: `pnpm backlog:prove-red BUG-193-workspace-runs-symlink-escape` 在 `06bf66a` 的反向补丁上 RED
  （`not ok 1 - a symlinked runs directory is refused before the first write`），HEAD 上 GREEN。
  同一反向补丁下 `tests/cli/workspace-resolve.spec.mjs :: a symlinked run set is refused by the resolver and the write guard`
  也 RED，因此 fix 阶段新增的用例同样咬得住。
- 反向补丁（`git diff -R 06bf66a^..06bf66a -- packages/bizsim-pack/src packages/bizsim-pack/scripts`）：

```diff
diff --git b/packages/bizsim-pack/scripts/bsim/commands/adopt.mjs a/packages/bizsim-pack/scripts/bsim/commands/adopt.mjs
index 56c4fe6..8b2d589 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/adopt.mjs
+++ a/packages/bizsim-pack/scripts/bsim/commands/adopt.mjs
@@ -1,7 +1,7 @@
 import fs from 'node:fs';
 import path from 'node:path';
 import { optionalText, validateFlags } from '../args.mjs';
-import { assertWorkspace, runSetDir } from '../workspace.mjs';
+import { assertWorkspace } from '../workspace.mjs';
 import { assertCaseSlug, ensureRunsDir } from '../../../src/lib/case-create.mjs';
 import { copyCaseInto } from '../../../src/lib/case-adopt.mjs';
 import { packRoot } from '../../../src/lib/paths.mjs';
@@ -34,14 +34,15 @@ export const adopt = {
     const slug = optionalText(flags, 'slug', null);
     const finalSlug = slug === null ? null : assertCaseSlug(slug);
     const name = finalSlug === null ? path.basename(source) : `case-${finalSlug}`;
-    const runs = runSetDir(workspace);
+    const runs = path.join(workspace, 'runs');
     const target = path.join(runs, name);
     // Reject an occupied target before creating the run set: a refused adopt
     // must not add `.gitignore` (or anything else) to the workspace. A source
     // that is already the target is occupied by the source itself.
     if (fs.existsSync(target)) throw new Error(`target already exists: ${target}`);
 
-    const runsExisted = fs.existsSync(runs);
+    const runsDir = path.join(workspace, 'runs');
+    const runsExisted = fs.existsSync(runsDir);
     ensureRunsDir(workspace);
     try {
       copyCaseInto(source, target);
@@ -53,12 +54,12 @@ export const adopt = {
       if (!runsExisted) {
         let entries = null;
         try {
-          entries = fs.readdirSync(runs);
+          entries = fs.readdirSync(runsDir);
         } catch {
           entries = null;
         }
         if (entries && entries.every((name) => name === '.gitignore' || name.startsWith('.adopt-'))) {
-          fs.rmSync(runs, { recursive: true, force: true });
+          fs.rmSync(runsDir, { recursive: true, force: true });
         }
       }
       throw error;
diff --git b/packages/bizsim-pack/scripts/bsim/commands/doctor.mjs a/packages/bizsim-pack/scripts/bsim/commands/doctor.mjs
index a949608..3667ae1 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/doctor.mjs
+++ a/packages/bizsim-pack/scripts/bsim/commands/doctor.mjs
@@ -42,41 +42,6 @@ function statOf(file) {
   }
 }
 
-/** The directory entry, not what it resolves to: a symlinked run set is broken. */
-function lstatOf(file) {
-  try {
-    return fs.lstatSync(file);
-  } catch {
-    return null;
-  }
-}
-
-/**
- * Resolve the doctor's workspace without collapsing a broken run set into a
- * workspace failure: the root can be fine while `runs` is a file or a symlink,
- * and the run-set check is what should report that.
- */
-function resolveDoctorWorkspace(requestedWorkspace) {
-  if (!requestedWorkspace) return { workspace: null, casesRoot: null, error: null };
-  try {
-    const resolved = workspaceOfInput(requestedWorkspace, 'argument');
-    return { workspace: resolved.workspace, casesRoot: resolved.runSet, error: null };
-  } catch (error) {
-    if (error.code !== 'runs-not-directory' && error.code !== 'symlink-runs') {
-      return { workspace: null, casesRoot: null, error: error.message };
-    }
-    try {
-      const root = path.resolve(requestedWorkspace);
-      if (fs.statSync(root).isDirectory()) {
-        return { workspace: root, casesRoot: path.join(root, 'runs'), error: null };
-      }
-    } catch {
-      /* fall through to the refusal */
-    }
-    return { workspace: null, casesRoot: null, error: error.message };
-  }
-}
-
 function isDirectory(file) {
   const stat = statOf(file);
   return Boolean(stat?.isDirectory());
@@ -255,10 +220,16 @@ export const doctor = {
       : (envWorkspace !== '' ? envWorkspace : (setup?.workspace?.path ?? null));
     // One resolver decides what a workspace input is: a run set passed here used
     // to read as `<input>/runs` and pass as a directory that does not exist.
-    const resolvedWorkspace = resolveDoctorWorkspace(requestedWorkspace);
-    const workspace = resolvedWorkspace.workspace;
-    const casesRoot = resolvedWorkspace.casesRoot;
-    const workspaceError = resolvedWorkspace.error;
+    let workspace = null;
+    let workspaceError = null;
+    if (requestedWorkspace) {
+      try {
+        workspace = workspaceOfInput(requestedWorkspace, 'argument').workspace;
+      } catch (error) {
+        workspaceError = error.message;
+      }
+    }
+    const casesRoot = workspace ? path.join(workspace, 'runs') : null;
     if ((process.env.BSIM_CASES || '').trim() !== '') {
       add('BSIM_CASES', false, 'BSIM_CASES was removed in 0.3.0; pass --workspace <project directory>');
     }
@@ -274,11 +245,9 @@ export const doctor = {
       }
     } else {
       add('workspace', isDirectory(workspace), workspace);
-      const runsStat = lstatOf(casesRoot);
+      const runsStat = statOf(casesRoot);
       if (runsStat && !runsStat.isDirectory()) {
-        add('run-set', false, runsStat.isSymbolicLink()
-          ? `${casesRoot} is a symlink; the run set must be a real directory inside the workspace`
-          : `${casesRoot} is a file; bsim init cannot create the run set there; move it or choose another workspace`);
+        add('run-set', false, `${casesRoot} is a file; bsim init cannot create the run set there; move it or choose another workspace`);
       } else {
         add('run-set', isDirectory(casesRoot) || writableParent(casesRoot), casesRoot);
       }
diff --git b/packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs a/packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs
index f2d87b7..e8a67ba 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs
+++ a/packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs
@@ -20,7 +20,7 @@ import {
   ensureRunsDir,
   writeRunSetMarker,
 } from '../../../src/lib/case-create.mjs';
-import { assertWorkspace, runSetDir } from '../workspace.mjs';
+import { assertWorkspace } from '../workspace.mjs';
 
 export const init = {
   usage: 'bsim init --workspace <dir> [--slug <s>] --bp <path> --type <quick_review|stress_test|decision_review> [--language <zh|en>] [--question <text>]',
@@ -66,7 +66,7 @@ export const init = {
     if (typeof question !== 'string' || question.trim() === '' || /[\r\n]/.test(question)) {
       throw new Error('question must be a non-empty single line');
     }
-    const runs = runSetDir(workspace);
+    const runs = path.join(workspace, 'runs');
     const runDir = path.join(runs, `case-${slug}`);
     if (fs.existsSync(runDir)) throw new Error(`case-${slug} already exists in ${runs}; choose another --slug`);
     ensureRunsDir(workspace);
diff --git b/packages/bizsim-pack/scripts/bsim/commands/runs.mjs a/packages/bizsim-pack/scripts/bsim/commands/runs.mjs
index c51cde7..cf8d131 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/runs.mjs
+++ a/packages/bizsim-pack/scripts/bsim/commands/runs.mjs
@@ -7,7 +7,7 @@ import { readQuestion } from '../../../src/lib/navigation.mjs';
 import { assertCaseRoot } from '../../../src/lib/paths.mjs';
 import { readState } from '../../../src/lib/state.mjs';
 import { expandHome, readSetup, setupProfiles } from '../env.mjs';
-import { qualifiesAsWorkspace, runSetDir, workspaceOfInput } from '../workspace.mjs';
+import { qualifiesAsWorkspace, workspaceOfInput } from '../workspace.mjs';
 
 const COLUMNS = ['case', 'run_type', 'phase', 'status', 'schema', 'updated_at', 'question'];
 
@@ -49,9 +49,8 @@ export function resolveWorkspace({ explicit = null } = {}) {
   }
   let dir = path.resolve(process.cwd());
   for (;;) {
-    const runSet = runSetDir(dir);
     if (qualifiesAsWorkspace(dir)) {
-      return { workspace: dir, root: runSet, source: 'ancestor' };
+      return { workspace: dir, root: path.join(dir, 'runs'), source: 'ancestor' };
     }
     const parent = path.dirname(dir);
     if (parent === dir) break;
diff --git b/packages/bizsim-pack/src/cockpit/cases.mjs a/packages/bizsim-pack/src/cockpit/cases.mjs
index c488955..417567c 100644
--- b/packages/bizsim-pack/src/cockpit/cases.mjs
+++ a/packages/bizsim-pack/src/cockpit/cases.mjs
@@ -3,7 +3,6 @@ import path from 'node:path';
 import { briefStatus } from '../lib/brief.mjs';
 import { readQuestionSafe } from '../lib/navigation.mjs';
 import { readState } from '../lib/state.mjs';
-import { runSetDir } from '../lib/workspace.mjs';
 import { isRunDir, pendingHitl } from './projection.mjs';
 
 /** The client-side workspace bound the cases route accepts. */
@@ -87,9 +86,7 @@ function readWorkspace(pathValue) {
   if (isRunDir(dir)) {
     return { path: dir, isWorkspace: false, runs: [], legacyRun: true };
   }
-  // The run set is a real directory inside the workspace; `runSetDir` refuses a
-  // symlink or non-directory, and `readCases` lets that refusal reach the route.
-  const runsDir = runSetDir(dir);
+  const runsDir = path.join(dir, 'runs');
   let entries = [];
   try {
     entries = fs.readdirSync(runsDir, { withFileTypes: true });
diff --git b/packages/bizsim-pack/src/cockpit/routes.mjs a/packages/bizsim-pack/src/cockpit/routes.mjs
index 4ee9825..71e6564 100644
--- b/packages/bizsim-pack/src/cockpit/routes.mjs
+++ a/packages/bizsim-pack/src/cockpit/routes.mjs
@@ -192,17 +192,9 @@ async function casesRoute(req, res) {
     send(res, 400, { error: `at most ${MAX_CASE_PATHS} paths` });
     return;
   }
-  // `readCase` degrades one bad bundle as a row and never throws. A workspace
-  // whose `runs` is a symlink or a non-directory is a payload refusal: answer
-  // 400 rather than listing runs from outside the workspace.
-  let cases;
-  try {
-    cases = readCases(payload.paths);
-  } catch (error) {
-    send(res, 400, { error: error.message, code: error.code ?? 'cases-unreadable' });
-    return;
-  }
-  send(res, 200, { cases });
+  // `readCase` degrades one bad bundle as a row and never throws, so the route
+  // has no separate backstop: malformed payloads above are already a 400.
+  send(res, 200, { cases: readCases(payload.paths) });
 }
 
 /**
diff --git b/packages/bizsim-pack/src/host/workspace.mjs a/packages/bizsim-pack/src/host/workspace.mjs
index 37c9568..9c326b0 100644
--- b/packages/bizsim-pack/src/host/workspace.mjs
+++ a/packages/bizsim-pack/src/host/workspace.mjs
@@ -1,7 +1,6 @@
 import fs from 'node:fs';
 import path from 'node:path';
 import { canonicalPath, insidePath } from '../lib/paths.mjs';
-import { runSetDir } from '../lib/workspace.mjs';
 
 /** A directory is a run bundle when it carries the machine state. */
 export function isRunDir(dir) {
@@ -15,8 +14,8 @@ export function isRunDir(dir) {
 /** Every run directly under `<workspace>/runs/`, dot and `_*` entries excluded. */
 function runsIn(workspace) {
   if (typeof workspace !== 'string' || workspace.trim() === '') return [];
+  const root = path.join(workspace, 'runs');
   try {
-    const root = runSetDir(workspace);
     return fs.readdirSync(root, { withFileTypes: true })
       .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.') && !entry.name.startsWith('_'))
       .map((entry) => path.join(root, entry.name))
@@ -91,12 +90,7 @@ export function resolveRunForSession(session, { workingDirectory = null, bound =
  * adds only the domain rule that the run set itself is not a run.
  */
 function runInsideWorkspace(run, workspace) {
-  let root;
-  try {
-    root = runSetDir(workspace);
-  } catch {
-    return false;
-  }
+  const root = path.join(workspace, 'runs');
   if (canonicalPath(root) === canonicalPath(run)) return false;
   return insidePath(root, run);
 }
diff --git b/packages/bizsim-pack/src/lib/case-create.mjs a/packages/bizsim-pack/src/lib/case-create.mjs
index 4f7c962..a329967 100644
--- b/packages/bizsim-pack/src/lib/case-create.mjs
+++ a/packages/bizsim-pack/src/lib/case-create.mjs
@@ -2,7 +2,6 @@ import fs from 'node:fs';
 import path from 'node:path';
 import { RUN_SET_MARKER, packRoot } from './paths.mjs';
 import { RUN_TYPES } from './state.mjs';
-import { runSetDir } from './workspace.mjs';
 
 /**
  * The input rules every case-creation path shares: a slug, a run type, and the
@@ -33,7 +32,7 @@ export function assertRunType(runType) {
 
 /** Create `runs/` and its one-shot `*` gitignore; never touches an existing file. */
 export function ensureRunsDir(workspace) {
-  const runs = runSetDir(workspace);
+  const runs = path.join(workspace, 'runs');
   fs.mkdirSync(runs, { recursive: true, mode: 0o700 });
   const gitignore = path.join(runs, '.gitignore');
   if (!fs.existsSync(gitignore)) {
diff --git b/packages/bizsim-pack/src/lib/run-settings.mjs a/packages/bizsim-pack/src/lib/run-settings.mjs
index 97fffdb..c72bd27 100644
--- b/packages/bizsim-pack/src/lib/run-settings.mjs
+++ a/packages/bizsim-pack/src/lib/run-settings.mjs
@@ -1,7 +1,6 @@
 import fs from 'node:fs';
 import path from 'node:path';
 import { DEFAULT_LANGUAGE, assertLanguage } from './state.mjs';
-import { runSetDir } from './workspace.mjs';
 
 /** The workspace default settings file; `_*` is run-set meta. */
 export const RUN_SETTINGS_FILE = '_run-settings.json';
@@ -164,7 +163,7 @@ export function postureFromSettings(input) {
 }
 
 export function runSettingsPath(workspace) {
-  return path.join(runSetDir(workspace), RUN_SETTINGS_FILE);
+  return path.join(workspace, 'runs', RUN_SETTINGS_FILE);
 }
 
 /** Read the workspace default; a missing or malformed file is the default. */
@@ -185,7 +184,7 @@ export function readRunSettings(workspace) {
  */
 export function writeRunSettings(workspace, input) {
   validateRunSettingsInput(input);
-  const dir = runSetDir(workspace);
+  const dir = path.join(workspace, 'runs');
   fs.mkdirSync(dir, { recursive: true });
   const recorded = readRunSettings(workspace).locale;
   const requested = input !== null && typeof input === 'object' && 'locale' in input ? input.locale : undefined;
diff --git b/packages/bizsim-pack/src/lib/workspace.mjs a/packages/bizsim-pack/src/lib/workspace.mjs
index f1cdc12..8f4a589 100644
--- b/packages/bizsim-pack/src/lib/workspace.mjs
+++ a/packages/bizsim-pack/src/lib/workspace.mjs
@@ -23,54 +23,6 @@ export function qualifiesAsWorkspace(dir) {
   return qualifiesAsRunSet(path.join(dir, 'runs'));
 }
 
-/** A typed refusal: `code` is what the routes and doctor report. */
-function runSetRefusal(code, message) {
-  return Object.assign(new Error(message), { code });
-}
-
-/**
- * The one owner of the run-set path: `<workspace>/runs` is a real directory
- * inside the workspace. Missing is legal (the caller may create it); a directory
- * is legal; a symlink or a non-directory is refused with the link and target
- * named, so no consumer follows it to write or read outside the workspace.
- *
- * `lstat`, not `stat`: the point is the directory entry, not what it resolves to.
- */
-export function runSetDir(workspace) {
-  const root = path.resolve(workspace);
-  const runs = path.join(root, 'runs');
-  let stat = null;
-  try {
-    stat = fs.lstatSync(runs);
-  } catch {
-    stat = null;
-  }
-  if (stat === null) return runs;
-  if (stat.isSymbolicLink()) {
-    let target = '';
-    try {
-      target = canonicalPath(runs);
-    } catch {
-      target = '';
-    }
-    throw runSetRefusal(
-      'symlink-runs',
-      `workspace ${root} has a symlinked runs directory (${runs} -> ${target || 'unresolved'}); `
-      + 'move the real run set into the workspace and pass the project directory',
-    );
-  }
-  if (!stat.isDirectory()) {
-    throw runSetRefusal(
-      'runs-not-directory',
-      stat.isFile()
-        ? `workspace ${root}: ${runs} is a file, not a run set directory; move it or choose another workspace`
-        : `workspace ${root} has a runs path that is not a directory (${runs}); `
-          + 'remove it or pass a project whose runs/ is a real directory',
-    );
-  }
-  return runs;
-}
-
 /**
  * The run-set refusal, shared by the read resolver and the write guard.
  *
@@ -107,11 +59,9 @@ export function workspaceOfInput(value, source = 'argument') {
   }
   if (!stat.isDirectory()) throw new Error(`workspace ${value} is not a directory`);
   // Keep the caller's spelling in the answer: a read path must not rewrite the
-  // directory a user typed. The run-set path is validated before `refuseRunSet`
-  // reads it, so even that predicate cannot follow a link.
-  const runSet = runSetDir(resolved);
+  // directory a user typed.
   refuseRunSet(resolved, value);
-  return { workspace: resolved, runSet, source };
+  return { workspace: resolved, runSet: path.join(resolved, 'runs'), source };
 }
 
 function requireDirectory(value, label) {
@@ -148,14 +98,13 @@ export function resolveTarget({
       return { kind: 'run', run: resolved, runSet: path.dirname(resolved), source };
     }
     if (qualifiesAsRunSet(resolved)) return { kind: 'runSet', runSet: resolved, source };
-    return { kind: 'workspace', workspace: resolved, runSet: runSetDir(resolved), source };
+    return { kind: 'workspace', workspace: resolved, runSet: path.join(resolved, 'runs'), source };
   }
 
   let dir = canonicalPath(cwd);
   for (;;) {
-    const runSet = runSetDir(dir);
     if (qualifiesAsWorkspace(dir)) {
-      return { kind: 'workspace', workspace: dir, runSet, source: 'ancestor' };
+      return { kind: 'workspace', workspace: dir, runSet: path.join(dir, 'runs'), source: 'ancestor' };
     }
     const parent = path.dirname(dir);
     if (parent === dir) break;
@@ -226,7 +175,6 @@ export function assertWorkspace(dir, { packRoot, home, create = false } = {}) {
       `workspace ${target} is a run bundle, not a project directory; pass ${project} as the workspace`,
     );
   }
-  runSetDir(target);
   refuseRunSet(target, dir);
   refuseProtected(target, { packRoot, home });
   return target;
```

## 修复关联

- owner: `packages/bizsim-pack/src/lib/workspace.mjs`（`runSetDir`；`assertWorkspace`、
  `workspaceOfInput`、`resolveTarget` 全部经它，`runSetDir` 是唯一的 `runs` 路径拼接者）
- 写路径: `packages/bizsim-pack/src/lib/case-create.mjs`（`ensureRunsDir`）、
  `packages/bizsim-pack/src/lib/run-settings.mjs`（`runSettingsPath`/`writeRunSettings`）、
  `packages/bizsim-pack/scripts/bsim/commands/adopt.mjs`、`packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs`
- 读路径: `packages/bizsim-pack/src/cockpit/cases.mjs`（`readWorkspace`；拒绝经
  `packages/bizsim-pack/src/cockpit/routes.mjs` 回 400 `symlink-runs`）、
  `packages/bizsim-pack/src/host/workspace.mjs`（`runsIn`/`runInsideWorkspace`）、
  `packages/bizsim-pack/scripts/bsim/commands/runs.mjs`、`packages/bizsim-pack/scripts/bsim/commands/doctor.mjs`
- 扫尾: 全仓只剩 `runSetDir` 与 `qualifiesAsWorkspace`（所有者 + 谓词）两处 `runs` 拼接；
  其余消费者不再自拼。`doctor` 仍以 `run-set` 检查报告坏路径，不吞进 workspace 错误。
- change: `workspace-runset-containment`
- 本地证据: `runtime/e2e-quality/write-leak/`、`runtime/e2e-quality/write-leak-outside/`、
  `runtime/e2e-quality/cli-write-leak/`（gitignored，历史观察）
