# Tasks

## 1. Resolver

- [x] 1.1 先红: `tests/checks/backlog/prove-red.test.ts` 增加 "a symlinked vendor prefix maps a types import to the same source as the checkout"——软链前缀必须映射到最小仓库外的真实 checkout，目录外不映射；把 `real` 换回恒等函数时该用例变红
- [x] 1.2 实现: 新增 `checks/test/vendor-source.ts` 的 `vendorTypesToSource(resolved, dsh)`（两侧 realpath），`vitest.config.ts` 的 `vendorSourcePlugin` 改调它并删除内联映射
- [x] 1.3 文档/拒绝路线: 无（局部解析修复，不新增 `R-NNN`；`docs/` 无口径变化）

## 2. Sighting

- [x] 2.1 Real entry: reviewer 在真实 worktree 里跑 `vitest run tests/contracts/dsh-slot-runtime.vitest.ts`（前：0 test + `TypeError … ui-renderer/lib/client.js:2:25`；后：4 passed，与根目录一致）
- [x] 2.2 Falsifier: 把 `checks/test/vendor-source.ts` 的 `real` 改回恒等函数，永久回归变红（1 failed）；恢复后转绿

## Delivery Record

- 外部行为: 经软链到达的 vendor `lib/types/**.js` 导入映射到真实 checkout 的 `src/**.ts(x)`，因此 prove-red 的
  worktree 对 whole-client lane 跑出与根目录一致的 RED/GREEN，而不是 import 崩溃。
- 影响面: `checks/test/vendor-source.ts`（新增）、`vitest.config.ts`、`tests/checks/backlog/prove-red.test.ts`、`checks/test/suite-census.json`（census 计数 6→7，随新增用例）
- 验收面: L0
- 证据等级: deterministic test
- 失败类: 模块解析 / 测试基础设施（解析规则命中错误的产物；无 schema、prompt、持久化、浏览器面变化）
- 选层理由: 缺陷本体是"解析前缀比较漏了 realpath"，在临时目录里构造软链即可看见；上移一层到真 worktree
  的 whole-client 跑动（约数秒到数十秒、写 `.git/worktrees`）能看见同一断言但成本与副作用都更高，故只在本轮手工补齐。
- 台阶: n/a（工具链，不属 pack 证据台阶）
- 实际跑了什么: `pnpm exec vitest run tests/checks/backlog/prove-red.test.ts`（6 passed）、恒等 `real` 下的反向自证（1 failed）、worktree 内 `vitest run tests/contracts/dsh-slot-runtime.vitest.ts`（修复前 0 test / 修复后 4 passed）、`pnpm typecheck`、`pnpm lint`、`pnpm test:checks`（85 files / 703 cases）、`pnpm verify --strict-warnings`（31 gates）、`pnpm backlog:prove-red BUG-713-...`（RED → GREEN）、`pnpm test`（283 files / 2670 cases）
- 证据坐标: `tests/checks/backlog/prove-red.test.ts` :: a symlinked vendor prefix maps a types import to the same source as the checkout
- 先红检查: 恒等 `real` 下永久回归 `1 failed`；恢复后 `6 passed`
- 未执行的检查: `pnpm test:coverage`、`pnpm test:mutants` 未在本轮运行（本 change 不移动 `packages/bizsim-pack/**`，两者的覆盖面与基线 digest 不变；由 CI 在 push 后执行）

## Deviation Register

- none: 无偏差
