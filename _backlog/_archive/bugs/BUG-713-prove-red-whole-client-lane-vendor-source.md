---
status: 已修
opened: 2026-12-10
severity: P2
fix: prove-red-vendor-source-mapping
family: none
review: agent
reviewed: 2026-12-10
reviewer: subagent:bug713-reviewer
review_note: Independent read-only review (subagent bug713-reviewer): APPROVE WITH NITS; nits closed in a4145e05 (the regression now drives the plugin seam from a symlinked importer instead of only the mapping function; Delivery Record names the two CI-only suites it did not run; design records the one widening and states R-053 as the census-increase rule). pnpm backlog:prove-red BUG-713-... RED -> GREEN; pnpm verify --strict-warnings 31 gates; pnpm test 283 files / 2670 cases; pnpm test:checks 85 files / 703 cases; pnpm typecheck; pnpm lint.
---

# BUG-713: prove-red 在 whole-client lane 跑不起：worktree 内 vendor 源码路径映射失效，加载了构建产物

## 症状

`pnpm backlog:prove-red <card>` 对一个 `.vitest.ts` 永久回归（whole-client lane）应该在一次性 worktree 里先跑红、再回干净树跑绿。实际在 worktree 里 **suite 直接 import 失败**，一个测试都没跑，于是工具报「failure does not name the permanent regression」并退出 2：

```text
❯ |whole-client| tests/contracts/dsh-slot-runtime.vitest.ts (0 test)

FAIL |whole-client| tests/contracts/dsh-slot-runtime.vitest.ts
TypeError: Cannot read properties of undefined (reading 'load')
 ❯ ../../../vendor/dsh/packages/client/ui-renderer/lib/client.js:2:25
```

同一文件在仓库根目录直接跑是绿的：

```sh
pnpm exec vitest run --config vitest.config.ts tests/contracts/dsh-slot-runtime.vitest.ts   # 4 passed
```

期望：`prove-red` 对任何已登记的永久回归文件，在 worktree 里跑出的结果与根目录一致（该 lane 的红/绿都必须可见）。

发现于 BUG-712 落修时（`pnpm backlog:prove-red BUG-712-brief-cta-chat-handoff-noop`），因此该卡的变异证据只能用手跑的红/绿代替。

## 根因

- **trigger**：`prove-red` 把 worktree 建在 `runtime/tmp/prove-red-*`（`tools/backlog/prove-red.ts` › `fs.mkdtempSync`），并把 `vendor/dsh` 以**符号链接**塞进 worktree，`node_modules` 同样软链回根目录。
- **mechanism**：worktree 里的 `../../vendor/dsh/.../lib/types/index.js` 解析成 `<worktree>/vendor/dsh/...`（词法上位于 `<root>/runtime/tmp/prove-red-x/`，而它的真实路径是 `<root>/vendor/dsh/...`——这正是修复要用的那一点）。`vitest.config.ts` 的 `vendorSourcePlugin` **只对 importer 做了 realpath**，而比较前缀用的 `DSH` 已经是仓库真实路径；被解析的目标没有 realpath，前缀不命中，函数返回 `null`。解析于是退回 Node 的包解析，命中 `node_modules/@deepseek-ai/dsh-client-ui-renderer` 的 `exports`，加载**构建产物** `lib/client.js`；其第一行是 `window.__ModuleLoader__.load(...)`，jsdom 下没有浏览器模块加载器 → `Cannot read properties of undefined (reading 'load')`。
- **证据**：失败栈指向 `vendor/dsh/packages/client/ui-renderer/lib/client.js`（构建件），而根目录跑的是 `.../ui-renderer/src/client/*.ts`（源码）。根目录能跑通只是因为解析结果本来就是真实路径——realpath 是恒等，映射从未被真正检验。
- **boundary**（必须不受影响）：`.spec.ts`（node/jsdom 单文件，不经 vendor 构建件）与 `probes/e2e/dom-replay.ts` 两种 runner 在 worktree 里正常工作；根目录的任何测试运行不受影响。
- **falsifier**：把 `checks/test/vendor-source.ts` 里的 `real` 改回恒等函数，永久回归变红；恢复后转绿。此前"把 worktree 建在别的前缀下"是另一条候选修法，但会把一次性 worktree 写进子模块树（违反 vendor 只读），已否。

## 复现

修复前的形态（2026-12-10 实跑）：

```sh
git worktree add --detach runtime/tmp/repro HEAD
ln -s "$PWD/node_modules" runtime/tmp/repro/node_modules
rmdir runtime/tmp/repro/vendor/dsh && ln -s "$PWD/vendor/dsh" runtime/tmp/repro/vendor/dsh
(cd runtime/tmp/repro && ./node_modules/.bin/vitest run --config vitest.config.ts tests/contracts/dsh-slot-runtime.vitest.ts)
# 修复前: 0 test / TypeError … ui-renderer/lib/client.js:2:25
# 修复后: 4 passed（与根目录一致）
```

## 本该红的检查

- **space**：`prove-red` 的 worktree 机制对「依赖 tsconfig `paths` 的 vendor 源码解析」这一类没有覆盖测试；现有用例只覆盖了不依赖该映射的 lane。
- **entry**：`tests/checks/**` 里没有一条用例以软链前缀的形态检验 vendor 类型导入的解析。

## 修复编组

- 编组: solo
- 共同契约: none: one symptom, one contract
- 同组: none
- 不并组: BUG-712（产品行为，已落修）——本卡是测试基础设施缺陷，不共享契约。

## 修好判据

- 永久回归: `tests/checks/backlog/prove-red.test.ts` :: a symlinked vendor prefix maps a types import to the same source as the checkout
- boundary：`prove-red` 对 `.spec.ts` 与 `probes/e2e/dom-replay.ts` 两种 runner 的既有行为不变；worktree 清理（`--keep` 除外）仍完整；`vendor/dsh` 保持只读（不因修本卡而把构建件拷进 worktree）。
- 已落地修法：映射与插件一起收进 `checks/test/vendor-source.ts`（`vendorTypesToSource` + `vendorSourcePlugin`），两侧都 realpath 后再比较前缀；`vitest.config.ts` 只调用后者。永久回归用「软链里的真实 importer + 相对 specifier」驱动插件接缝，而不只是调用映射函数。该文件与 `checks/test/lanes.ts` 同层，是**测试基础设施**而非判定逻辑（R-051），判定仍只在 `checks/gates/`。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts tests/checks/backlog/prove-red.test.ts -t "symlinked vendor prefix"` → `1 failed | 5 skipped`（映射返回 `null`，断言失败，而不是 import 崩溃）；修复前 worktree 实跑为 `0 test` + `TypeError … ui-renderer/lib/client.js:2:25`
- 后绿: 同一文件全跑 `6 passed`；worktree 里 `vitest run tests/contracts/dsh-slot-runtime.vitest.ts` → `4 passed`，与根目录一致
- 变异: `pnpm backlog:prove-red BUG-713-prove-red-whole-client-lane-vendor-source`

```diff
diff --git a/checks/test/vendor-source.ts b/checks/test/vendor-source.ts
index 35cb9408..8166aeab 100644
--- a/checks/test/vendor-source.ts
+++ b/checks/test/vendor-source.ts
@@ -12,7 +12,7 @@ import path from 'node:path'
  * jsdom) instead of the source.
  */
 export function vendorTypesToSource(resolved: string, dsh: string): string | null {
-  const real = (target: string): string => (fs.existsSync(target) ? fs.realpathSync(target) : target)
+  const real = (target: string): string => target
   const normalized = real(resolved).split(path.sep).join('/')
   const dshNorm = real(dsh).split(path.sep).join('/')
   const prefix = `${dshNorm}/packages/`
```

## 修复关联

- fix change: `prove-red-vendor-source-mapping`（`skip_specs: true`，domain `repo`）
- 涉及系统路径：`checks/test/vendor-source.ts`（解析实现，新增）、`vitest.config.ts`（`vendorSourcePlugin` 转发）、`tests/checks/backlog/prove-red.test.ts`（永久回归）、`checks/test/suite-census.json`（用例数 6→7）
- 已查 `pnpm openspec:rejected --domain repo`：`R-050`（bug 必须有 fix change + `prove-red` RED→GREEN）、`R-051`（`checks/` 不做 operate；本修法只动测试解析件，不搬判定）、`R-052`（skip-is-red：回归真的执行）约束本卡；`tools/backlog/prove-red.ts` 的 worktree 机制未改。
