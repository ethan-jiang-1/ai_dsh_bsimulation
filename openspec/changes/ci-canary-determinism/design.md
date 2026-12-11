# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-714 | `dom-smoke` job 缺 vendored install/build | `dom-replay.ts` 解析 `@deepseek-ai/dsh-client-ui-primitives` 失败 | `tests/checks/release/canary-job-prerequisites.test.ts :: BUG-714: every canary job that needs vendored artifacts builds them before its command` |
| BUG-715 | root install 先于 vendored install | 测试树两份 React，`useRef` 读到 null dispatcher | `tests/checks/release/canary-job-prerequisites.test.ts :: BUG-715: the canary installs the root workspace after the vendored tree` |

| BUG-716 | `keyless` 以浅克隆跑 `verify` | `surface`/`openspec` 在缺历史的树上误判 | `tests/checks/release/canary-job-prerequisites.test.ts :: BUG-716: every canary job that runs verify checks out full history` |

## Context

- 受影响 owner：`.github/workflows/release-canary.yml`（三个 job 的步骤顺序与前置）。
- 插件平面：确定性软件平面（CI 接线与测试基建），**不触碰** model-visible agent 平面。
- Checked rejected: R-001（`platform`）—— 本 change 不编辑 `vendor/dsh`，只调整仓库自己的工作流步骤；未复活任何已拒绝路线。
- 既有事实：根 [`pnpm-workspace.yaml`](../../../pnpm-workspace.yaml) 把 `vendor/dsh/packages/*/*` 纳入根工作区，
  所以 root install 会把 vendored 包的依赖链到**根**虚拟 store；`pnpm --dir vendor/dsh install` 则把同一批软链改指 vendor store。

## Goals / Non-Goals

- Goal: 三个 required job 在干净 checkout 上按各自声明执行到命令，且测试树只有一份 React。
- Goal: 顺序被一条仓库内测试永久守住（不是靠注释提醒）。
- Non-Goal: 修复 `keyless` 的取消（另查，属排队/人工取消而非接线）；不改产品代码与 spec。

## Decisions

**1. 让 root install 收尾，而不是让 harness 去兼容双份 React。**
先试过 harness 层：在 `vitest.config.ts` 的 `whole-client` 项目里 inline `use-sync-external-store`，
让它内部的 `require('react')` 走 `sharedResolve` 的 alias。**实测无效**——该 shim 由 Node 解析而非 vite 转换，
alias 管不到；失败计数仍是 23/42。因此改在安装顺序上，让「一份 React」成为树的属性，而不是某个 lane 的补丁。

**2. `dom-smoke` 补 vendored install + build，复用同一缓存键。**
顺序为 vendored install → （缓存命中则跳过）构建 → root install → `build:pack` → `dom-replay`。
root install 放在构建之后，避免改变已经验证可行的构建路径，只调整「谁最后写软链」。

**3. 守卫是仓库内测试，不是 workflow 注释。**
`tests/checks/release/canary-job-prerequisites.test.ts` 对 workflow 做逐行扫描（不引入 YAML 依赖），
断言「有 install、有 build、都在命令之前、root install 在 vendored install 之后」。
旧工作流下两个用例全红（已实测），修复后全绿。

## Alternatives

- harness inline / alias（见 Decisions 1）：实测无效，因为 vendored 依赖由 Node 解析。
- 在 CI 里删掉 `vendor/dsh/node_modules` 再跑：会让构建失去 devDependencies，且属于在 runner 上做软链手术，不可维护。
- 只在 `whole-client` 调顺序、放过 `keyless`：`keyless` 的主套件同样加载 vendored 源，会继续跑在双 React 接线上。
- 引入 `yaml` 解析器做守卫：仓库没有该依赖，且本守卫只需顺序语义；逐行扫描足够。
- Promote to openspec/rejected/: no (repo-local CI wiring has no product contract owner and fails no admission test)

## Risks / Trade-offs

- root install 现在跑在 vendored 构建之后：若 root install 需要 vendored 目录不存在才干净，会失败——实测本机树就是
  「vendored store 存在 + root 接线」，两者可共存。
- `dom-smoke` 增加一次 vendored 安装与构建：命中缓存后只多几秒；未命中时与 `whole-client` 同价。
- 守卫是文本级断言：若 workflow 改用非 `run:` 形式（例如 composite action）需同步更新守卫。

## Migration Plan

none

## Open Questions

none
