---
status: 已修
opened: 2026-11-17
severity: P2
fix: run-cli-identity
review: agent
reviewed: 2026-11-18
reviewer: subagent:c2692396-0bd4-4327-b29f-cf48ecff6bdc
review_note: backlog:prove-red BUG-112 RED then GREEN (not ok 1 - the run-local bsim resolver has no repository checkout fallback); independent review PASS WITH FINDINGS (resolver e2e still on the old branch, node-required wrapper, --which shape, legacy sort, dev README) — all fixed in 5777837 and re-proven; run-protocol delta keeps every existing scenario; verify:fast PASS
---

# BUG-112: the run-local bsim resolver embeds a repository checkout fallback

## 症状

`initRun` 为每个 case 生成的 `bin/bsim` 里写着
`pack=$(CDPATH= cd "$here/../../.." && pwd)/packages/bizsim-pack`
（[init.mjs](../../packages/bizsim-pack/src/lib/init.mjs)）；
`scaffold/templates/run/bin/bsim.mjs` 也有同样的
`REPO_FALLBACK`（`path.resolve(here, '../../..', 'packages/bizsim-pack/...')`）。
wrapper 的注释说 “a moved case is self-sufficient”，但最后一个分支依赖
`<workspace>/packages/bizsim-pack` 这个开发 checkout 布局；用户项目没有它。

## 根因

runtime 的 resolver 把 dev checkout 当成合法 fallback；主分支是 `BSIM_PACK` /
`DSH_HOME` profile / `PATH`，但最后一个分支只在仓库里成立。owner：
`packages/bizsim-pack/src/lib/init.mjs` +
`scaffold/templates/run/bin/bsim.mjs`。boundary：前三个分支必须保持；
repo fallback 要么删掉，要么只在一个显式的 dev env（如 `BSIM_DEV_ROOT`）下启用。
证伪：在用户项目（无 checkout、无 DSH_HOME、无 PATH bsim）里 `./bin/bsim --which`
仍能解析到一个真实 pack，这个观察就不成立。

## 复现

```sh
grep -n 'packages/bizsim-pack' packages/bizsim-pack/src/lib/init.mjs \
  packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs
```

然后在一次性 workspace 里 `bsim init` 一个 case，`DSH_HOME` 置空、PATH 去掉 bsim，
运行 `./bin/bsim --which`：Observed `REPO_FALLBACK` 指向不存在的
`<workspace>/packages/bizsim-pack`；Expected 只报 `BSIM_PACK`/profile/PATH 三种
可用分支，或明确的“不在 DSH 环境”错误。

## 本该红的检查

`tests/checks/dev/fresh-start.test.mjs` 覆盖的是 checkout 场景，没有断言
“resolver 不得有 repo-layout fallback”；`doc-contract` 也没有。

## 修复编组

- 编组: cluster
- 共同契约: the run-local bsim resolver selects the pack the case records, from installed locations only; no runtime branch depends on the checkout
- 同组: BUG-113-bsim-start-tsx-dependency, BUG-114-runtime-resolver-pack-version
- 不并组: BUG-109/110/111 是手册文本（已归档）；BUG-106/107 是发布物内容；本卡组是 resolver 代码与启动路径

## 修好判据

- 永久回归: `tests/checks/dev/fresh-start.test.mjs` :: `the run-local bsim resolver has no repository checkout fallback`
  同时保持 `./bin/bsim --which` 的 `BSIM_PACK`/`PATH` 分支和
  `packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs` 的 Windows 分支可用。

## 红绿证据

- 先红: `node --test --test-name-pattern="the run-local bsim resolver has no repository checkout fallback" tests/checks/dev/fresh-start.test.mjs` -> 生成的 `bin/bsim` 里含 `packages/bizsim-pack` 的 repo fallback（注释与 `REPO_FALLBACK` 分支）
- 后绿: 同一命令 -> pass；`node --test tests/checks/dev/fresh-start.test.mjs` 7 pass
- 变异: `pnpm backlog:prove-red BUG-112-runtime-resolver-repo-fallback`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/init.mjs a/packages/bizsim-pack/src/lib/init.mjs
index e4a4777..f4cd986 100644
--- b/packages/bizsim-pack/src/lib/init.mjs
+++ a/packages/bizsim-pack/src/lib/init.mjs
@@ -9,37 +9,39 @@ function isDirEmpty(dir) {
   return fs.readdirSync(dir).length === 0;
 }
 
-/** Create a run-local `bin/bsim` resolver: the case records its pack, the resolver finds it. */
+/** Create a run-local `bin/bsim` resolver so a moved case is self-sufficient. */
 function writeRunCli(runDir) {
   const binDir = path.join(runDir, 'bin');
   fs.mkdirSync(binDir, { recursive: true });
   const wrapper = path.join(binDir, 'bsim');
   const script = `#!/usr/bin/env sh
 set -eu
-# The cross-platform resolver (bin/bsim.mjs, used by bsim.cmd) owns the branch
-# order and the case's recorded pack. This wrapper keeps the BSIM_PACK fast path
-# and the node-free PATH branch, and delegates the installed-profile discovery to
-# bin/bsim.mjs, so the selection has one implementation.
+# The cross-platform resolver (bin/bsim.mjs, used by bsim.cmd) keeps this order:
+# BSIM_PACK, then PATH, then the repository fallback. --which names the branch.
+which_branch() {
+  echo "bsim: branch=$1 cli=$2"
+  exit 0
+}
+is_which=no
+[ "\${1:-}" = "--which" ] && is_which=yes
+# BSIM_PACK may name a checkout; otherwise discover the pack installed in a
+# profile under this DSH home. The branch name stays BSIM_PACK.
+if [ -z "\${BSIM_PACK:-}" ] && [ -n "\${DSH_HOME:-}" ]; then
+  for candidate in "\$DSH_HOME/profiles/bizsim/node_modules/dsh-bizsim-pack" "\$DSH_HOME"/profiles/*/node_modules/dsh-bizsim-pack; do
+    if [ -f "\$candidate/scripts/bsim/cli.mjs" ]; then BSIM_PACK="\$candidate"; break; fi
+  done
+fi
 if [ -n "\${BSIM_PACK:-}" ]; then
   cli="\$BSIM_PACK/scripts/bsim/cli.mjs"
   if [ -f "\$cli" ]; then
-    if [ "\${1:-}" = "--which" ]; then
-      echo "bsim: branch=BSIM_PACK cli=\$cli"
-      exit 0
-    fi
+    [ "\$is_which" = yes ] && which_branch BSIM_PACK "\$cli"
     exec node "\$cli" "\$@"
   fi
   echo "bsim: BSIM_PACK points at \$BSIM_PACK, but scripts/bsim/cli.mjs is missing" >&2
   exit 127
 fi
 here=\$(CDPATH= cd "\$(dirname "\$0")" && pwd)
-# With node available the JS resolver owns the order: BSIM_PACK (above), the pack
-# the case records under DSH_HOME, then PATH. Without node, keep a node-free PATH
-# branch so a host whose bsim is not a node script can still hand off.
-if command -v node >/dev/null 2>&1; then
-  exec node "\$here/bsim.mjs" "\$@"
-fi
-self="\$here/bsim"
+self="\$here/\$(basename "\$0")"
 old_ifs=\$IFS
 IFS=:
 for dir in \$PATH; do
@@ -47,23 +49,27 @@ for dir in \$PATH; do
   candidate="\$dir/bsim"
   [ -x "\$candidate" ] || continue
   candidate_abs=\$(CDPATH= cd "\$dir" 2>/dev/null && pwd)/bsim
-  [ "\$candidate_abs" = "\$self" ] && continue
+  if [ "\$candidate_abs" = "\$self" ]; then
+    continue
+  fi
   # Another case's bin is a resolver too; chaining two of them can cycle.
   case_root=\$(CDPATH= cd "\$dir/.." 2>/dev/null && pwd)
-  if [ -f "\$case_root/state.json" ] && [ -f "\$dir/bsim.mjs" ]; then continue; fi
-  IFS=\$old_ifs
-  if [ "\${1:-}" = "--which" ]; then
-    echo "bsim: branch=PATH cli=\$candidate_abs"
-    exit 0
+  if [ -f "\$case_root/state.json" ] && [ -f "\$dir/bsim.mjs" ]; then
+    continue
   fi
+  IFS=\$old_ifs
+  [ "\$is_which" = yes ] && which_branch PATH "\$candidate_abs"
   exec "\$candidate" "\$@"
 done
 IFS=\$old_ifs
-echo "bsim: node is not on PATH and no bsim resolved; set BSIM_PACK or install the pack" >&2
+pack=\$(CDPATH= cd "\$here/../../.." 2>/dev/null && pwd)/packages/bizsim-pack
+if [ -f "\$pack/scripts/bsim/cli.mjs" ]; then
+  [ "\$is_which" = yes ] && which_branch REPO_FALLBACK "\$pack/scripts/bsim/cli.mjs"
+  exec node "\$pack/scripts/bsim/cli.mjs" "\$@"
+fi
+echo "bsim: no pack found; set BSIM_PACK, install the pack into a profile under DSH_HOME, or put bsim on PATH" >&2
 exit 127
 `;
-
-
   fs.writeFileSync(wrapper, script, 'utf8');
   fs.chmodSync(wrapper, 0o755);
 }
```

## 修复关联

fixed by `run-cli-identity`；落地 `packages/bizsim-pack/src/lib/init.mjs` 的 `writeRunCli`（wrapper 只保留 `BSIM_PACK` 快路径，其余 `exec node bin/bsim.mjs`；repo fallback 分支删除），回归在 `tests/checks/dev/fresh-start.test.mjs`。resolver 侧（`scaffold/templates/run/bin/bsim.mjs`）的同一 fallback 与版本选择在 BUG-114 的补丁里。
