---
status: 已修
opened: 2026-11-18
severity: P2
fix: redirect-declared-targets
review: agent
reviewed: 2026-11-18
reviewer: subagent:ab0c2aef-de81-4c72-98a8-700feadad489
review_note: backlog:prove-red BUG-136 RED then GREEN (not ok 1 - a same-basename redirect target must be the current product); independent review PASS WITH FINDINGS (missing-entry untested, no map agreement, short fixture chain) — all fixed; the repository's rows stay green; verify:fast PASS
---

# BUG-136: surface accepts a same-basename redirect target that is the wrong product

## 症状

把 redirect 表的 `checks/release/<market-index>.mjs` 行改成
`| ... | tools/dev/<market-index>.mjs |`（目标是一个同 basename 的假文件），
`checkSurface` 仍 `ok:true`。BUG-101/127/128 的修复要求“目标存在/kind 对/不同
basename 要有 successor 命令”，但 basename 相同时直接返回，不验证目标是不是
这个 entry 的当前产品。

## 根因

[surface.mjs](../../checks/gates/surface.mjs) 的 `redirectTargetErrors`：
`if (path.basename(from) === path.basename(target)) return [];`——同名的另一个文件
被当作 product。owner：`checks/gates/surface.mjs`。boundary：directory row 的
directory 检查、不同 basename 的 retired/script 检查、`RETIRED_PREFIXES` 双向
一致不变；same-basename 的错误产品要红。证伪：same-basename 假目标让 gate 红，
这个观察就不成立。

## 复现

一次性副本；把 `tools/release/market-index.mjs` 的目标改成
`tools/dev/<market-index>.mjs`，并在副本里创建这个假文件；`checkSurface`。
Observed：`{ok:true}`；Expected：红，说明目标不是该 retired entry 的产品。
完整探针：`runtime/tmp/explore/low-confidence-2/probe-round38b.mjs` 的
`surface-same-basename-wrong-target`。

## 本该红的检查

surface 的 redirect ledger。BUG-101 的 contract 是“names the current product”；
basename 相同不等于 product 相同。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/checks/gates/surface.test.mjs` :: `a same-basename redirect target must be the current product`
  同时保持不同 basename 的 retired/script 检查、directory row 检查。

## 红绿证据

- 先红: `node --test --test-name-pattern="a same-basename redirect target must be the current product" tests/checks/gates/surface.test.mjs` -> 同 basename 的假目标（`tools/dev/<market-index>.mjs`）仍 `ok:true`
- 后绿: 同一命令 -> pass；`node --test tests/checks/gates/surface.test.mjs` 54 tests pass；真树 `checkSurface` 绿
- 变异: `pnpm backlog:prove-red BUG-136-surface-same-basename-target`（反向补丁见下）

```diff
diff --git b/checks/gates/surface.mjs a/checks/gates/surface.mjs
index edea52f..1f1ce1e 100644
--- b/checks/gates/surface.mjs
+++ a/checks/gates/surface.mjs
@@ -305,18 +291,7 @@ function redirectTargetErrors(root, from, cell, dirRow, groups) {
     return [];
   }
   if (!stat.isFile()) return [`${from} redirects to a directory; a file row needs a file`];
-  if (path.basename(from) === path.basename(target)) {
-    // A name match is a coincidence; the row must name the declared product.
-    const declared = RETIRED_TARGETS[from];
-    const named = path.posix.normalize(String(target)).replace(/^\.\//, '');
-    if (!declared) {
-      return [`${from} keeps its name, but the gate declares no current product; add it to RETIRED_TARGETS`];
-    }
-    if (declared !== named) {
-      return [`${from} redirects to ${target}, which is not its declared current product (${declared})`];
-    }
-    return [];
-  }
+  if (path.basename(from) === path.basename(target)) return [];
   if (!/\b(retired|replaced)\b/i.test(note)) {
     return [`${from} redirects to ${target}, which does not keep its name; declare it retired/replaced and name the successor command`];
   }
```

## 修复关联

fixed by `redirect-declared-targets`；落地 `checks/gates/surface.mjs` 的 `RETIRED_TARGETS`（同 basename 的 7 条 file row 的声明目标）与 `redirectTargetErrors` 的同名分支（目标必须等于声明值；缺声明即报错），回归在 `tests/checks/gates/surface.test.mjs`。同类位置：目录行的 group 规则、不同 basename 的 script 闭包规则都不变。
