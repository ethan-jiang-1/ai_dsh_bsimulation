---
status: 已修
opened: 2026-11-19
severity: P2
fix: cli-route-boundaries
review: agent
reviewed: 2026-11-19
reviewer: subagent:8808f4fa-e251-40b6-a3ed-f4a846229ea4
review_note: backlog:prove-red BUG-170-boolean-flag-eats-positional RED then GREEN (its own named regression, one-file reverse patch)
---

# BUG-170: the flag parser gives a boolean flag the next positional

## 症状

从当前 run 里运行 `bsim adopt --move "$WANTED" --workspace "$W2"`。exit 0，
`source` 是当前 run 而不是 `$WANTED`，`target` 是当前 run 的 copy，
`moved:false`；`$WANTED` 没被动。`--move` 是 valueless boolean，却把
`$WANTED` 当成自己的值吃掉，adopt 再回退到 cwd。

## 根因

[args.mjs](../../packages/bizsim-pack/scripts/bsim/args.mjs) 的 parse 给每个
`--flag` 消费后面任意非 `--` token，即使该 flag 是 boolean；
[adopt.mjs](../../packages/bizsim-pack/scripts/bsim/commands/adopt.mjs) 的
`flags.move === true` 因此为 false，positional 也变成 `$WANTED`（被吞）。
owner：`packages/bizsim-pack/scripts/bsim/args.mjs`。boundary：需要值的
`--workspace/--profile/--home` 仍消费下一个 token；boolean 的 `--move/--yes/
--json` 不消费；缺值 usage error。证伪：`adopt --move <case>` 的 source 是
`<case>`，这个观察就不成立。

## 复现

`runtime/tmp/explore/contract-first-2/case-cli-routes/README.md` §3：
`cd $CURRENT; bsim adopt --move $WANTED --workspace $W2` → exit 0，source 是
`$CURRENT`，`$WANTED` untouched。

## 本该红的检查

CLI 的 boolean/valued flag 解析。现有
[adopt.e2e.mjs](../../tests/cli/adopt.e2e.mjs) 和
[commands-errors.e2e.mjs](../../tests/cli/commands-errors.e2e.mjs) 只测缺值
text flag 和未知 flag，没有 boolean 在 positional 前。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/cli/commands-errors.e2e.mjs` :: `a boolean flag does not consume the next positional`
  同时保持 `--workspace/--profile/--home` 的取值、缺值错误、`--json/--yes`。

## 红绿证据

- 先红: `node --test --test-name-pattern="a boolean flag does not consume the next positional" tests/cli/commands-errors.e2e.mjs` -> 见卡内先红行
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-170-boolean-flag-eats-positional`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/scripts/bsim/args.mjs a/packages/bizsim-pack/scripts/bsim/args.mjs
index 1d14919..5b739c4 100644
--- b/packages/bizsim-pack/scripts/bsim/args.mjs
+++ a/packages/bizsim-pack/scripts/bsim/args.mjs
@@ -1,11 +1,4 @@
 import path from 'node:path';
 
-/** Flags that never carry a value; a valueless form must not eat a positional. */
-export const BOOLEAN_FLAGS = new Set([
-  'move', 'yes', 'json', 'force', 'create', 'allow-global', 'no-port', 'no-history',
-  'authorize-candidates', 'dry-run', 'legacy-rows', 'orphans', 'write', 'no-open',
-  'install', 'link', 'from-tarball', 'profile-mode', 'confine-workspace', 'data',
-]);
-
 export function parse(argv) {
   const positional = [];
@@ -16,5 +9,5 @@ export function parse(argv) {
       const key = arg.slice(2);
       const next = argv[i + 1];
-      if (BOOLEAN_FLAGS.has(key) || !next || next.startsWith('--')) {
+      if (!next || next.startsWith('--')) {
         flags[key] = true;
       } else {
```

## 修复关联

fixed by `cli-route-boundaries`；owner `packages/bizsim-pack/scripts/bsim/args.mjs`，回归在 `tests/cli/commands-errors.e2e.mjs`。本卡补丁只回退该文件的边界检查。
