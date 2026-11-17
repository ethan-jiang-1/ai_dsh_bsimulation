---
status: 已修
opened: 2026-11-17
severity: P2
fix: run-cli-identity
review: agent
reviewed: 2026-11-18
reviewer: subagent:c2692396-0bd4-4327-b29f-cf48ecff6bdc
review_note: backlog:prove-red BUG-114-runtime-resolver-pack-version RED then GREEN (its own regression, see 红绿证据); review findings fixed in 5777837
---

# BUG-114: the run-local bsim resolver picks any profile pack, not the pack recorded in the case

## 症状

每个 case 的 `bin/bsim` 是 run-local resolver。`scaffold/templates/run/bin/bsim.mjs`
的 `installedPack()` 扫 `$DSH_HOME/profiles/*`，排序时只把 `bizsim` 提前，然后返回
**第一个**含 `scripts/bsim/cli.mjs` 的 `dsh-bizsim-pack`；`init.mjs` 生成的 POSIX
wrapper 也是先 `profiles/bizsim`、再 `profiles/*`，取第一个。两者都**不读** case 的
`state.json.created_with`。所以一个用 0.5.6 创建、记录在 profile A 的 case，只要
`$DSH_HOME` 里还有 profile B 的 0.5.5，`./bin/bsim` 可能用 0.5.5 执行 `status/check/
advance`；`accept-pack` 只能事后处理，检查本身已经用了另一个 pack 的 gates。

## 根因

resolver 的 pack 选择键是 **profile 名/顺序**，不是 case 记录的身份；`created_with`
只在 `bsim accept-pack`/`assertAgentPack` 里被读。owner：
`packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs` +
`packages/bizsim-pack/src/lib/init.mjs`。boundary：单 profile 的正常 case 不变；
`BSIM_PACK` 仍最高优先；`accept-pack` 的显式接受语义不变。证伪：resolver 先读
case 的 `state.json.created_with` 并选择匹配的 pack，或明确拒绝版本不匹配，这个观察
就不成立。

## 复现

静态：

```sh
grep -n "profiles\|created_with\|installedPack" \
  packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs \
  packages/bizsim-pack/src/lib/init.mjs
```

`installedPack()` 只排序/返回第一个；`init.mjs` 的 wrapper 只按 `profiles/bizsim`
然后 glob；`created_with` 出现在 `state.json`，但 resolver 不读它。
行为复现：在一个临时 `DSH_HOME` 里放两个 profile，各装一个不同版本的
`dsh-bizsim-pack`（或一个 `link:` 到不同 checkout）；用一个 profile 创建 case，
运行 `./bin/bsim --which`，观察 `cli` 指向另一个 profile 的 pack，而
`state.json.created_with` 是另一个版本。

## 本该红的检查

`fresh-start` 只测单 profile；没有 gate 断言 “run-local resolver 必须匹配 case 的
记录 pack”。`bsim accept-pack` 是事后确认，不是选择器。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-112（the recorded pack wins）
- 同组: BUG-112（primary）, BUG-113

## 修好判据

- 永久回归: `tests/checks/dev/fresh-start.test.mjs` :: `the run-local bsim resolver selects the pack recorded in the case`
  同时保持 `BSIM_PACK` 显式覆盖、单 profile、Windows `bsim.cmd` 的路径。

## 红绿证据

- 先红: `node --test --test-name-pattern="the run-local bsim resolver selects the pack recorded in the case" tests/checks/dev/fresh-start.test.mjs` -> resolver 按 profile 枚举顺序取第一个 pack，不读 `state.json.created_with`；两 profile 时可能用错版本
- 后绿: 同一命令 -> pass；`node --test tests/checks/dev/fresh-start.test.mjs` 7 pass
- 变异: `pnpm backlog:prove-red BUG-114-runtime-resolver-pack-version`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs a/packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs
index 6400799..5ab62a1 100644
--- b/packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs
+++ a/packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs
@@ -1,8 +1,6 @@
 #!/usr/bin/env node
-// Cross-platform run-local resolver. The POSIX `bin/bsim` wrapper keeps the
-// BSIM_PACK fast path and delegates here; Windows uses `bin\bsim.cmd`, which
-// calls this file. One resolver: select the pack the case records, from
-// installed locations only, and never a checkout layout.
+// Cross-platform run-local resolver. The POSIX `bin/bsim` shell wrapper stays
+// for direct `./bin/bsim`; Windows uses `bin\bsim.cmd`, which calls this file.
 import fs from 'node:fs';
 import path from 'node:path';
 import { spawnSync } from 'node:child_process';
@@ -14,79 +12,42 @@ const fail = (message) => {
   console.error(`bsim: ${message}`);
   process.exit(127);
 };
-const viaNode = (branch, cli, note = '') => {
+const viaNode = (branch, cli) => {
   if (args[0] === '--which') {
-    process.stdout.write(`bsim: branch=${branch}${note} cli=${cli}\n`);
+    process.stdout.write(`bsim: branch=${branch} cli=${cli}\n`);
     process.exit(0);
   }
   const result = spawnSync(process.execPath, [cli, ...args], { stdio: 'inherit' });
   process.exit(result.status ?? 1);
 };
 
-/** The pack version this case records in state.json (write-once). */
-function recordedVersion() {
-  try {
-    const state = JSON.parse(fs.readFileSync(path.resolve(here, '..', 'state.json'), 'utf8'));
-    const match = /^dsh-bizsim-pack@(\S+)$/.exec(String(state?.created_with ?? ''));
-    return match ? match[1] : null;
-  } catch {
-    return null;
-  }
-}
-
-/**
- * The packs installed in profiles under this DSH home. The case's recorded
- * version decides; profile enumeration order never does. A record no installed
- * pack matches is a refusal, not a silent downgrade.
- */
-function installedPacks() {
+// BSIM_PACK may name a checkout; otherwise discover the pack installed in a
+// profile under this DSH home. The branch name stays BSIM_PACK.
+function installedPack() {
   const home = process.env.DSH_HOME;
-  if (!home) return [];
+  if (!home) return null;
+  const profiles = path.join(home, 'profiles');
   let names = [];
   try {
-    names = fs.readdirSync(path.join(home, 'profiles'));
+    names = fs.readdirSync(profiles);
   } catch {
-    return [];
+    return null;
   }
-  const packs = [];
+  names.sort((a, b) => (a === 'bizsim' ? -1 : b === 'bizsim' ? 1 : a.localeCompare(b)));
   for (const name of names) {
-    const dir = path.join(home, 'profiles', name, 'node_modules', 'dsh-bizsim-pack');
-    if (!fs.existsSync(path.join(dir, 'scripts/bsim/cli.mjs'))) continue;
-    let version = null;
-    try {
-      version = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).version ?? null;
-    } catch {
-      version = null;
-    }
-    packs.push({ name, dir, version });
+    const dir = path.join(profiles, name, 'node_modules', 'dsh-bizsim-pack');
+    if (fs.existsSync(path.join(dir, 'scripts/bsim/cli.mjs'))) return dir;
   }
-  return packs;
+  return null;
 }
 
-const explicit = process.env.BSIM_PACK;
-if (explicit) {
-  const cli = path.join(explicit, 'scripts/bsim/cli.mjs');
-  if (!fs.existsSync(cli)) fail(`BSIM_PACK points at ${explicit}, but scripts/bsim/cli.mjs is missing`);
+const requested = process.env.BSIM_PACK ?? installedPack();
+if (requested) {
+  const cli = path.join(requested, 'scripts/bsim/cli.mjs');
+  if (!fs.existsSync(cli)) fail(`BSIM_PACK points at ${requested}, but scripts/bsim/cli.mjs is missing`);
   viaNode('BSIM_PACK', cli);
 }
 
-const recorded = recordedVersion();
-const packs = installedPacks();
-if (recorded) {
-  const exact = packs.find((pack) => pack.version === recorded);
-  if (exact) {
-    viaNode('INSTALLED_PACK', path.join(exact.dir, 'scripts/bsim/cli.mjs'), ` recorded=dsh-bizsim-pack@${recorded}`);
-  } else if (packs.length > 0) {
-    const found = packs.map((pack) => `${pack.name}@${pack.version ?? 'unknown'}`).join(', ');
-    fail(`case records dsh-bizsim-pack@${recorded}, but DSH_HOME has ${found}; install the recorded pack or set BSIM_PACK`);
-  }
-} else if (packs.length > 0) {
-  // A legacy/imported case records no version: `bizsim` first, then by name.
-  packs.sort((a, b) => (a.name === 'bizsim' ? -1 : b.name === 'bizsim' ? 1 : a.name.localeCompare(b.name)));
-  const preferred = packs[0];
-  viaNode('INSTALLED_PACK', path.join(preferred.dir, 'scripts/bsim/cli.mjs'));
-}
-
 const extensions = process.platform === 'win32' ? ['.cmd', '.exe', ''] : [''];
 const isCaseBin = (dir) => fs.existsSync(path.join(dir, '..', 'state.json'))
   && fs.existsSync(path.join(dir, 'bsim.mjs'));
@@ -112,4 +73,9 @@ for (const dir of String(process.env.PATH ?? '').split(path.delimiter)) {
   }
 }
 
+// Last resort, and only after PATH: a moved run inside a checkout that holds the
+// pack. The POSIX wrapper has the same order; keep the two in step.
+const repoCli = path.resolve(here, '../../..', 'packages/bizsim-pack/scripts/bsim/cli.mjs');
+if (fs.existsSync(repoCli)) viaNode('REPO_FALLBACK', repoCli);
+
 fail('no pack found; set BSIM_PACK, install the pack into a profile under DSH_HOME, or put bsim on PATH');
```

## 修复关联

fixed by `run-cli-identity`；落地 `packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs`（`recordedVersion` + `installedPacks` + 精确版本选择；不匹配时拒绝并点名版本；`--which` 报 `BSIM_PACK`/`INSTALLED_PACK`/`PATH`；repo fallback 删除），回归在 `tests/checks/dev/fresh-start.test.mjs`。单 profile 与 `BSIM_PACK` 覆盖不变；无版本记录的 legacy case 保留 `bizsim` 优先。
