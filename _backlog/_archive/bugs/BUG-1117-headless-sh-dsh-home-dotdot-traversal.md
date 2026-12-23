---
status: 已修
opened: 2026-12-23
severity: P1
source: toolchain
fix: round7-harness-gates-and-runners
family: none
review: agent
reviewed: 2026-12-23
reviewer: subagent:1b481974-33d8-4bde-8521-c5dcdcda4b61
review_note: backlog:prove-red BUG-1117-headless-sh-dsh-home-dotdot-traversal RED -> GREEN; APPROVED by subagent:1b481974-33d8-4bde-8521-c5dcdcda4b61
---

# BUG-1117: tools/dev/headless.sh runtime/* guard bypassed by .. path traversal

## 症状

Setting `BSIM_DSH_HOME="$repo/runtime/../../escaped"` passes the `case "$DSH_HOME" in "$repo"/runtime/*)` guard and runs `headless-store.ts` + `dsh` against a directory outside `runtime/`.

## 根因

`tools/dev/headless.sh` matches the raw un-canonicalized string prefix instead of resolving `..` / symlinks first. Boundary: valid canonical paths inside `<repo>/runtime/` remain allowed.

## 复现

`BSIM_DSH_HOME="$TMP/repo/runtime/../../escaped"` matches `"$TMP/repo"/runtime/*` → resolves to `.../escaped` outside `runtime/`.

## 本该红的检查

`headless.sh` 隔离测试未覆盖含 `..` 或软链逃逸的 `BSIM_DSH_HOME`。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/checks/dev/dev-headless.test.ts` :: `rejects dotdot and symlink escapes in BSIM_DSH_HOME`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "rejects dotdot and symlink escapes in BSIM_DSH_HOME" tests/checks/dev/dev-headless.test.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1117-headless-sh-dsh-home-dotdot-traversal`（反向补丁见下）

```diff
diff --git b/tools/dev/headless.sh a/tools/dev/headless.sh
index acd22490..db967d9a 100755
--- b/tools/dev/headless.sh
+++ a/tools/dev/headless.sh
@@ -7,39 +7,10 @@ repo="$(cd "$here/../.." && pwd)"
 # Never inherit a global DSH_HOME: this wrapper always uses the isolated home
 # unless BSIM_DSH_HOME names another directory under the repo runtime.
 export DSH_HOME="${BSIM_DSH_HOME:-$repo/runtime/harness-home}"
-# Canonicalize (including dangling symlinks) before checking containment so `..` or symlinks cannot escape runtime/.
-canon_runtime="$(node -e 'const fs=require("node:fs"),p=require("node:path");const r=p.resolve(process.argv[1]);console.log(fs.existsSync(r)?fs.realpathSync(r):r)' "$repo/runtime")"
-canon_home="$(node -e '
-const fs = require("node:fs"), p = require("node:path");
-function canon(target, depth = 0) {
-  if (depth > 40) process.exit(2);
-  let cur = p.resolve(target);
-  const parts = [];
-  while (true) {
-    let st = null;
-    try { st = fs.lstatSync(cur); } catch {}
-    if (st && st.isSymbolicLink()) {
-      const link = fs.readlinkSync(cur);
-      const next = p.isAbsolute(link) ? link : p.resolve(p.dirname(cur), link);
-      return canon(parts.length ? p.join(next, ...parts) : next, depth + 1);
-    }
-    if (st) {
-      const base = fs.realpathSync(cur);
-      return parts.length ? p.join(base, ...parts) : base;
-    }
-    const parent = p.dirname(cur);
-    if (parent === cur) return parts.length ? p.join(cur, ...parts) : cur;
-    parts.unshift(p.basename(cur));
-    cur = parent;
-  }
-}
-console.log(canon(process.argv[1]));
-' "$DSH_HOME")"
-case "$canon_home" in
-  "$canon_runtime"/*) ;;
+case "$DSH_HOME" in
+  "$repo"/runtime/*) ;;
   *) echo "tools/dev/headless.sh: refusing DSH_HOME=$DSH_HOME (must be under $repo/runtime)" >&2; exit 2 ;;
 esac
-export DSH_HOME="$canon_home"
 cd "$repo"
 # This machine's outer sandbox cannot host a nested seatbelt, so the default
 # workspace-write would fail closed on the first bash call and ask for
```

## 修复关联

- `tests/checks/dev/dev-headless.test.ts`
- fix change: `round7-harness-gates-and-runners`
- `tools/dev/headless.sh`
- 来源：Round 7 Hunter #5。
