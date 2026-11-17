---
status: 已修
opened: 2026-11-17
severity: P2
fix: gate-observation-integrity
review: agent
reviewed: 2026-11-17
reviewer: subagent:bde57df3-6a3c-4daf-a4f2-65ca40d3f70e
review_note: backlog:prove-red BUG-096 RED then GREEN (not ok 1 - a missing maintenance scan root is a gate error, not an empty pass); independent review found 1 blocker (stale census) + 3 should-fix/notes, all addressed: census re-recorded (repo-gates 38 cases), pnpm test:checks 393 pass, BUG-104 recorded as a non-member and the walk() sweep enumerated, repro/user-facing wording corrected; verify:fast PASS at 0fba85b
---

# BUG-096: dev-isolation passes when a maintenance scan root is missing

## 症状

`checkDevIsolation` 的代码扫描根是 `['tools','probes','checks']`，但门禁没有“至少扫到一个文件”的断言。
在一次性副本里把 `probes/`（或 `checks/`）移走，`checkDevIsolation(root)` 返回 `{ ok: true, errors: [] }`。
这违反 [docs/surface-contract.md](../../docs/surface-contract.md) 的迁移教训：
“an input is missing or empty, which must fail rather than pass by scanning nothing — the lesson
`dev-isolation` taught during this migration”；[static-shapes](../../checks/gates/static-shapes.mjs) 也已有
同样的空输入断言（“an empty input proves nothing”）。

## 根因

`checks/gates/dev-isolation.mjs` 用 `walk()` 收集 `['tools','probes','checks']` 的 `codeFiles`；
`walk` 对不存在的目录返回 `[]`（`checks/gates/lib.mjs`），而 `for (const file of codeFiles)` 没有
`codeFiles.length === 0` 检查。其余检查（`tools/dev/env.sh`、`docs/guides/63-dev-environment.md`、
`AGENTS.md`、`tools/dev/README.md`、`package.json` 的 `dsh` 脚本）都是独立文件，所以移走
`probes`/`checks` 仍全部满足。owner：`checks/gates/dev-isolation.mjs`。boundary：`tools` 缺失会被
`tools/dev/env.sh` 检查间接抓到，但那是另一个输入；三个扫描根各自的“非空”没有被任何断言覆盖。
证伪：任一扫描根缺失或扫到 0 个代码文件时门禁红，这个观察就不成立。

## 复现

一次性副本（`git worktree` 给出干净树，不会把 `runtime/`、`runs/`、`node_modules/`
带进来；`mv` 只发生在副本里）：

```sh
git worktree add --detach /tmp/dev-isolation-probe HEAD
cd /tmp/dev-isolation-probe
mv probes probes.off          # 或：mv checks checks.off
node --input-type=module -e "import { checkDevIsolation } from './checks/gates/dev-isolation.mjs'; console.log(checkDevIsolation(process.cwd()))"
cd - >/dev/null && git worktree remove --force /tmp/dev-isolation-probe
```

Observed: `{ ok: true, errors: [] }`。Expected: 红，错误命名缺失/空的扫描根。
完整矩阵：`runtime/tmp/explore/tree-audit/probe-empty-inputs.mjs` 的
`N1-dev-isolation-probes-missing` / `N1-dev-isolation-checks-missing`，结果在
`runtime/tmp/explore/tree-audit/r32-probes.json`。

## 本该红的检查

`dev-isolation` 自己。它应该像 `static-shapes` 一样，在 `codeFiles.length === 0` 时红；
这正是 2026-11-16 `054833c` 的 commit message 点名的失败模式（“a green gate over nothing”）。

## 修复编组

- 编组: cluster
- 共同契约: a gate must observe what it claims to judge: a match must be a file, and a scan root that yields nothing is red, not green.
- 同组: BUG-097, BUG-098, BUG-103
- 不并组: BUG-099/100/102 是"范围"族（清单漏项，见 BUG-099）；BUG-101 是"身份"族（redirect 指向哪个产品）。

## 修好判据

- 永久回归: `tests/checks/gates/repo-gates.test.mjs` :: `a missing maintenance scan root is a gate error, not an empty pass`
  同时保持 `tools/dev/env.sh`、`docs/guides/63-dev-environment.md`、`AGENTS.md`、
  `tools/dev/README.md`、`package.json` 的 `dsh` 路径检查绿；三个扫描根 `tools`/`probes`/`checks`
  各自至少扫到一个代码文件，否则红。

## 红绿证据

- 先红: `node --test --test-name-pattern="a missing maintenance scan root is a gate error, not an empty pass" tests/checks/gates/repo-gates.test.mjs` -> empty scan root must go red / true !== false（门禁在零文件上返回 ok）
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-096-dev-isolation-empty-scan`（反向补丁见下）

```diff
diff --git b/checks/gates/dev-isolation.mjs a/checks/gates/dev-isolation.mjs
index f971c1d..a842116 100644
--- b/checks/gates/dev-isolation.mjs
+++ a/checks/gates/dev-isolation.mjs
@@ -26,16 +26,8 @@ export function checkDevIsolation(root) {
   const pkg = readJson(path.join(root, 'package.json'));
   const dshScript = pkg.scripts?.dsh ?? '';
   if (!dshScript.includes('vendor/dsh')) errors.push('package.json dsh script does not use vendor/dsh');
-  const codeFiles = [];
-  for (const dir of ['tools', 'probes', 'checks']) {
-    const found = walk(path.join(root, dir)).filter((file) => /\.(sh|mjs|js|ts)$/.test(file));
-    // An empty root is not a clean root: the forbidden-literal scan observed
-    // nothing, so it cannot report that nothing broke the rule.
-    if (found.length === 0) {
-      errors.push(`${dir}/: no code files found (a missing or empty scan root must fail, not pass)`);
-    }
-    codeFiles.push(...found);
-  }
+  const codeFiles = ['tools', 'probes', 'checks'].flatMap((dir) => walk(path.join(root, dir)))
+    .filter((file) => /\.(sh|mjs|js|ts)$/.test(file));
   // Build the forbidden literals by concatenation so this gate does not match itself.
   const globalHome = ['~', '.dsh'].join('/');
   const homeHome = ['$HOME', '.dsh'].join('/');
```

## 修复关联

fixed by `gate-observation-integrity`；落地 `checks/gates/dev-isolation.mjs`（三个扫描根各自的 witness）。同类位置：`checks/gates/host-boundary.mjs`（BUG-103，同一原语）、`checks/gates/lib.mjs` 的 `globFiles`（BUG-097/098）。
