# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-713 | `pnpm backlog:prove-red <card>` on a whole-client `.vitest.ts` regression | the throwaway worktree dies at import (`Cannot read properties of undefined (reading 'load')`, 0 tests) instead of showing a red assertion | `tests/checks/backlog/prove-red.test.ts` :: a symlinked vendor prefix maps a types import to the same source as the checkout |

## Context

- 平面: deterministic software plane（测试基础设施）。不触碰 model-visible agent plane，不改 `packages/bizsim-pack/**`。
- 现有 owner: `vitest.config.ts` 的 `vendorSourcePlugin` 是 vendor `lib/types → src` 的唯一映射；`prove-red`
  在 `runtime/tmp/prove-red-*` 建 worktree，并把 `vendor/dsh` 与 `node_modules` 以软链塞进去
  （`tools/backlog/prove-red.ts` › `linkWorktreeSupport`）。
- Checked rejected: `R-050`（bug 必须走 fix change + prove-red）、`R-051`（`tools/` 只做 operate，判定不进
  `checks/`；本 change 改的是测试配置的解析件，不是判定）、`R-052`（skip-is-red；回归必须真的执行）、
  `R-053`（`suite-census.json` 不得被静默放宽——本 change 的 6→7 是随新增用例的一次真实增加，不是放宽）。均不冲突。

## Goals / Non-Goals

- Goals: 经软链到达的 vendor 路径与真实路径映射到同一份源码；prove-red 的 worktree 对 whole-client lane
  与根目录跑出同一结果；失败面是断言而不是 import 崩溃。
- Non-Goals: 不重构 worktree 机制；不引入 `window.__ModuleLoader__` 桩；不改 vendor 树；不动 `.spec.ts` 与
  `probes/e2e/dom-replay.ts` 两种 runner 的既有行为。

## Decisions

- **两侧都 realpath 再比较。** `vendorTypesToSource(resolved, dsh)` 先 `fs.realpathSync`（文件不存在时保持原样），
  再判 `<dsh>/packages/` 前缀。根目录下 realpath 是恒等，行为不变；worktree 下 `<worktree>/vendor/dsh/...`
  归一到真实 checkout，前缀命中，映射回 `src/`。
- **把映射与插件一起收进一个模块。** `vitest.config.ts` 的五个 project 共用同一个 `vendorSourcePlugin`，内联时
  插件本体的解析行为无法被单测覆盖；把它与 `vendorTypesToSource` 一起放进 `checks/test/vendor-source.ts` 后，
  配置与回归测试消费同一实现（single home），回归可以按 Vitest 的方式用「软链里的 importer + 相对 specifier」
  驱动真正的接缝，而不只是调用映射函数。
- **永久回归用临时目录里的软链，而不是真 worktree。** 真 worktree 会写 `.git/worktrees` 且依赖 node_modules，
  在 policy test 里成本与副作用都过高；软链前缀与被解析目标的形状才是缺陷本体，用两个临时目录即可复现
  （RED 时是断言失败，不是 import 崩溃）。

## Alternatives

- **把 worktree 建进能被前缀命中的目录（如 `<root>/vendor/…`）**：会把一次性 worktree 写进子模块树，违反
  vendor 只读；且仍依赖"路径恰好落在某前缀下"的偶然性。否。
- **给 worktree 生成一份 base 指向 worktree 的 tsconfig**：需要在一次性 worktree 里复刻一份 vendor 视图，
  与 vendor 只读、以及"映射只有一份实现"冲突。否。
- **在 worktree 里注入 `window.__ModuleLoader__` 桩**：会让"加载了构建件"这个真实缺陷隐身，测试变成对桩的
  验证；且只修 jsdom 形态。否。
- Promote to openspec/rejected/: no: local resolver fix — the failure surface and the decision are already carried by BUG-713 and it admits no new general trap

## Risks / Trade-offs

- 行为增量: 任何**穿过软链落到** `<checkout>/packages/<pkg>/lib/types/*.js` 的路径（例如指向 vendored 包的
  `node_modules` 链接）现在会映射到源码，此前不会；这正是插件的意图，也是 `design` 必须写明的一处放宽。
  反方向仍然 fail-closed：真实路径不在 `<checkout>/packages/` 之下时不映射。
- 风险: 每次命中都多一次 `existsSync` + `realpathSync`；映射只发生在 `/lib/types/` 的 `.js` 导入上，量小。
- Trade-off: 单测覆盖的是解析函数而不是真实 vitest 解析链；worktree 的真实链路由本轮手工实跑与 prove-red 补齐。

## Migration Plan

none: 无 run/ profile / 主 spec 身份变化；根目录运行不变。

## Open Questions

none
