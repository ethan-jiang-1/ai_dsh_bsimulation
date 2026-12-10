---
status: 修就绪
opened: 2026-12-10
severity: P2
fix: prove-red-vendor-source-mapping
family: none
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
pnpm exec vitest run --config vitest.config.ts tests/contracts/dsh-slot-runtime.vitest.ts   # 5 passed
```

期望：`prove-red` 对任何已登记的永久回归文件，在 worktree 里跑出的结果与根目录一致（该 lane 的红/绿都必须可见）。

发现于 BUG-712 落修时（`pnpm backlog:prove-red BUG-712-brief-cta-chat-handoff-noop`），因此该卡的变异证据只能用手跑的红/绿代替。

## 根因

- **trigger**：`prove-red` 把 worktree 建在 `runtime/tmp/prove-red-*`（`tools/backlog/prove-red.ts` › `fs.mkdtempSync`），并把 `vendor/dsh` 以**符号链接**塞进 worktree，`node_modules` 同样软链回根目录。
- **mechanism**：worktree 里的文件真实路径是 `<root>/runtime/tmp/prove-red-x/vendor/dsh/...`，不在 `<root>` 之下。`vitest.config.ts` 的 vendor→src 映射（`vendorSourcePlugin` / tsconfig `paths`）以**仓库根为基准**匹配，这些路径不命中；解析于是退回 Node 的包解析，命中 `node_modules/@deepseek-ai/dsh-client-ui-renderer` 的 `exports`，加载**构建产物** `lib/client.js`。构建产物第一行就是 `window.__ModuleLoader__.load(...)`，测试运行时没有浏览器模块加载器 → `Cannot read properties of undefined (reading 'load')`。
- **证据**：失败栈指向 `vendor/dsh/packages/client/ui-renderer/lib/client.js`（构建件），而根目录跑的是 `.../ui-renderer/src/client/*.ts`（源码）。根目录跑通说明映射本身没问题，**只有 worktree 的路径前缀让它失效**。
- **boundary**（必须不受影响）：`.spec.ts`（node/jsdom 单文件，不经 vendor 构建件）与 `probes/e2e/dom-replay.ts` 两种 runner 在 worktree 里正常工作；根目录的任何测试运行不受影响。
- **falsifier**：若把 worktree 建在仓库根之下（例如 `<root>/runtime/tmp` 内的相对映射能命中），应当转绿——这同时也是一条候选修法的判据。若在 worktree 里跑一个只 import pack 源码、不碰 vendor 构建件的测试也失败，则本诊断不成立。

## 复现

```sh
pnpm backlog:prove-red BUG-712-brief-cta-chat-handoff-noop --keep
# 观察：0 test / TypeError ... ui-renderer/lib/client.js:2:25
# 保留的 worktree 里确认 vendor 是软链：
#   runtime/tmp/prove-red-*/vendor/dsh -> <root>/vendor/dsh
```

诊断依据（2026-12-10 实跑）：在保留的 worktree 中 `vendor/dsh` 与 `node_modules` 均为指向仓库根的符号链接，`lib/client.js` 的 `window.__ModuleLoader__` 在 jsdom 环境下不存在。

## 本该红的检查

- **space**：`prove-red` 的 worktree 机制对「依赖 tsconfig `paths` 的 vendor 源码解析」这一类没有覆盖测试；现有用例只覆盖了不依赖该映射的 lane。
- **entry**：`tests/checks/**` 里没有一条用例以 worktree 形态跑某个 whole-client 测试文件。

## 修复编组

- 编组: solo
- 共同契约: none: one symptom, one contract
- 同组: none
- 不并组: BUG-712（产品行为，已落修）——本卡是 `tools/` 侧工具链缺陷，不共享契约。

## 修好判据

- 永久回归: `tests/checks/backlog/prove-red.test.ts` :: worktree 内的 whole-client 永久回归与根目录跑出一致结果（RED 时看到断言失败而不是 import 崩溃）
- boundary：`prove-red` 对 `.spec.ts` 与 `probes/e2e/dom-replay.ts` 两种 runner 的既有行为不变；worktree 清理（`--keep` 除外）仍完整；`vendor/dsh` 保持只读（不因修本卡而把构建件拷进 worktree）。
- 候选修法（未定，需要一次设计选择）：① 把 worktree 建在能被映射命中的前缀下；② 给 worktree 生成一份 base 指向 worktree 的 tsconfig；③ 在 worktree 里注入 `window.__ModuleLoader__` 桩。三条各有代价，落修前先定性。

## 红绿证据

- 先红: 本卡尚未修复；症状在 BUG-712 落修时实跑记录（见上「复现」）。
- 后绿: 待修复。
- 变异: 待修复后 `pnpm backlog:prove-red BUG-713-prove-red-whole-client-lane-vendor-source`。

## 修复关联

- fix change: 待开（`tools/` 侧，预计 `skip_specs: true`）。
- 涉及系统路径：`tools/backlog/prove-red.ts`（`linkWorktreeSupport` / `selectRunner`）。
- 已查 `pnpm openspec:rejected --domain repo`：`R-050`（每个 bug 必须走 fix change + `prove-red` RED→GREEN）与 `R-051`（`tools/` 只做 operate，不得混入 judge/show）直接约束本卡——修法只能改 `tools/backlog/prove-red.ts`，不得把判定逻辑搬进 `checks/`。
