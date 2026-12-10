# Proposal: prove-red-vendor-source-mapping

## Why

`pnpm backlog:prove-red` 在一个 `.vitest.ts`（whole-client lane）永久回归上，应该先在一次性 worktree 里跑红、
再回干净树跑绿。实际在 worktree 里 suite **import 阶段就崩**（0 test）：

```text
TypeError: Cannot read properties of undefined (reading 'load')
 ❯ ../../../vendor/dsh/packages/client/ui-renderer/lib/client.js:2:25
```

于是 BUG-712 的变异证据只能用手工反向 patch 代替（BUG-713）。

根因不是"worktree 没建在仓库根下"，而是 resolver **只 realpath 了 importer、没有 realpath 被解析的目标**：
worktree 里的 `../../vendor/dsh/.../lib/types/index.js` 解析成 `<worktree>/vendor/dsh/...`，而比较用的 `DSH`
已经是仓库真实路径，前缀不命中 → 退回 Node 包解析 → 命中 `node_modules` 里构建好的 `lib/client.js`，其首行
`window.__ModuleLoader__.load(...)` 在 jsdom 下没有对应的模块加载器。仓库根目录能跑通，只是因为解析结果本来就是
真实路径（realpath 是恒等），映射从未被真正检验过。

## 可观察断言

- 入口: `pnpm backlog:prove-red BUG-713-prove-red-whole-client-lane-vendor-source`（reviewer 的检查入口）；
  以及 worktree 里 `vitest run tests/contracts/dsh-slot-runtime.vitest.ts`。
- 看到: worktree 内该文件与根目录跑出同一结果（4 passed），反向 patch 下看到断言失败而不是 import 崩溃。
- 反例: 把 `checks/test/vendor-source.ts` 里的 `real` 改回恒等函数，`tests/checks/backlog/prove-red.test.ts`
  的 "a symlinked vendor prefix maps a types import to the same source as the checkout" 变红。

## What Changes

- 新增 `checks/test/vendor-source.ts`：`vendorTypesToSource(resolved, dsh)` 对**两侧**都 realpath 之后再做
  `packages/<pkg>/lib/types/**.js → packages/<pkg>/src/**.ts(x)` 映射。
- `vitest.config.ts`：`vendorSourcePlugin` 改为调用该函数，删掉内联映射（三个 project 共用）。
- `tests/checks/backlog/prove-red.test.ts`：增加永久回归——经软链的前缀与真实 checkout 映射到同一份源码，
  目录外路径不映射。
- 明确不做：不改 `vendor/dsh/`；不注入 `window.__ModuleLoader__` 桩（那会把"加载了构建件"这一事实藏起来）；
  不把 worktree 挪进别的路径前缀；不改 `tools/backlog/prove-red.ts` 的 worktree 机制。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

（本 change 只动测试基础设施：`skip_specs: true`。按 R-048，repo 侧解析规则不进 `openspec/specs/`。）

## Impact

- Owner files: `checks/test/vendor-source.ts`（新增）、`vitest.config.ts`、
  `tests/checks/backlog/prove-red.test.ts`
- Compatibility: 仓库根目录行为不变（真实路径 realpath 恒等）；只有经软链到达 vendor 的解析改为命中源码；
  `packages/bizsim-pack/**` 与 `vendor/dsh/` 零 diff。
- Acceptance: `pnpm typecheck`、`pnpm lint`、`pnpm verify --strict-warnings`、`pnpm test:checks`、
  `pnpm backlog:prove-red BUG-713-...`，以及 worktree 内 whole-client 文件实跑。

## Decomposition

- source_issue: `BUG-713-prove-red-whole-client-lane-vendor-source`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: 一个 resolver 契约、一个 owner（`checks/test/` + `vitest.config.ts`）
- not_split_because: 修法与回归是同一条断言；拆开会出现"映射改了但没有红证"的半截状态
- landing_order: 单一落地

## Change Focus

- primary owner: 测试基础设施——`vitest.config.ts` 的 vendor→源码映射（实现落在 `checks/test/vendor-source.ts`）
- seam: config
- bounded question: checkout 经软链到达（prove-red worktree）时，vendor 类型导入还映射到同一份源码吗？
- adjacent contracts: `tools/backlog/prove-red.ts` 的 worktree 机制（本 change 只消费，不修改）
- evidence seam: `tests/checks/backlog/prove-red.test.ts` 的永久回归 + worktree 内实跑
- not in scope: vendor 树、worktree 布局、`window.__ModuleLoader__` 桩
- triggered policies: R-050（bug 必须走 fix change + prove-red RED→GREEN）、R-051（`tools/` 只做 operate）、
  R-052（skip-is-red：本 change 的回归必须真的执行）

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `checks/test/vendor-source.ts`（唯一映射实现，config 与回归共用）
- discovery entry: `vitest.config.ts` → `vendorSourcePlugin.resolveId`
- earliest capture layer: 临时目录单测（一次 vitest 进程内构造软链，无需真实 worktree）
