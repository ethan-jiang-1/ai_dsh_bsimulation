# Proposal: ci-canary-determinism

## Why

`master` 的 `release-canary` 自 2026-11-15 起每次运行都是 failure（最近 15 次连续红）。其中两个 job
不是产品行为错，而是**接线错**：

- `dom-smoke`（BUG-714）缺 vendored 构建前置，`dom-replay.ts` 在模块解析阶段就死：
  `Failed to resolve entry for package "@deepseek-ai/dsh-client-ui-primitives"`。
  [evaluation.md](../../../docs/engineering/evaluation.md) 规定 `ui` 面要声明 `deterministic test` 只能靠这个 job，
  所以该声明目前不成立。
- `whole-client`（BUG-715）先 root install 再 `--dir vendor/dsh install`，后一次把 vendored 包依赖改指
  vendor 自己的 store，测试树出现两份 React，`useRef` 读到 null dispatcher；同一命令在本机（root store 接线）42/42 通过。

后果：push 之后拿不到可信信号，回归与既有噪音无法区分。本 change 让 canary 回到「声明什么就执行什么」。

## 可观察断言

- 入口: 推送一个 commit 到 `fix/ci-canary-determinism` 分支后，GitHub Actions 的 `release-canary` 运行。
- 看到: `dom-smoke` 与 `whole-client` 两个 job success（修复前均为 failure），且 `keyless` 越过 `pnpm verify --strict-warnings`；`keyless` 在随后的 `pnpm test:coverage` 仍红，但那是在 CI 环境下 22 个用例失败（本地 node 24 全绿），已独立立卡 BUG-718，不在本 change 的验收范围。
- 反例: 把 `keyless`/`whole-client`/`dom-smoke` 里的 root install 移回 vendored install **之前**，
  `tests/checks/release/canary-job-prerequisites.test.ts` 的 `BUG-715` 用例必须变红（已实测：旧工作流下 2 个用例全红）。

## What Changes

- `dom-smoke`：补 `CI=true pnpm --dir vendor/dsh install ...` + vendored 构建（复用 `vendor-build-<os>-<hash>` 缓存）。
- `keyless` / `whole-client` / `dom-smoke`：把 root `pnpm install --frozen-lockfile` 移到 vendored install 与构建**之后**，
  使测试树只解析到根 store 的一份 React。
- 新增 `tests/checks/release/canary-job-prerequisites.test.ts`：断言每个需要 vendored 产物的 job 都先装、先构建，
  且 root install 在 vendored install 之后；登记进 `checks/test/suite-census.json`。
- 明确不做：不改 `vendor/dsh`（R-001）；不改任何产品代码、spec 或 gate 的接受条件；不引入 YAML 依赖（保持零新增依赖）；
  不把 `windows` canary 从 `continue-on-error` 改成阻塞。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none: `skip_specs` —— 纯 CI 接线与测试基建，产品可观察行为零变化。

## Impact

- Owner files: `.github/workflows/release-canary.yml`、`tests/checks/release/canary-job-prerequisites.test.ts`、
  `checks/test/suite-census.json`。
- Compatibility: 纯 CI；本地 `tools/dev/hooks/pre-push` 与 `pnpm verify`/`pnpm test` 的语义不变。
  步骤顺序变化只影响 CI runner 的安装结果，不影响任何发布产物。
- Acceptance: `dom-smoke` 与 `whole-client` 在分支上 success、`keyless` 越过 `verify` 闸；本地 `pnpm verify:fast` 与 `pnpm test:client:whole` 保持绿。

## Decomposition

- source_issue: `BUG-714-canary-dom-smoke-missing-vendor-build`
- change_count: 1
- this_change: ci-canary-determinism
- carried_issues: `BUG-715-canary-whole-client-dual-react`、`BUG-716-canary-shallow-clone-gates`
- why_this_many: 一条契约家族——「canary 每个 job 在正确的树上按声明执行自己的命令」；三个卡是同一族的三个症状（缺前置、双份 React、浅历史），一次接线修复即可同时成立。
  两个卡是同一族的两个症状，一次接线修复即可同时成立。
- not_split_because: 三个 job 的前置、顺序与历史深度必须一起看——它们共同决定「这个 job 到底在什么样的树上执行它声明的 gate」；拆开会让 `keyless` 继续跑在双 React 或浅历史上。
- landing_order: 1/1

## Change Focus

- primary owner: `.github/workflows/release-canary.yml`（`dom-smoke` 的前置与三个 job 的安装顺序）
- seam: gate
- bounded question: 同一个 commit 上，canary 能不能在干净 checkout 里执行它声明的命令，并让测试树只解析到一份 React？
- adjacent contracts: `platform/host-boundary`（不编辑 `vendor/dsh`，R-001）、`docs/engineering/dev-loop.md`（push 层证明的组成）、`docs/engineering/evaluation.md`（`ui` 面的 deterministic test 由 `dom-smoke` 提供）
- evidence seam: `tests/checks/release/canary-job-prerequisites.test.ts`（对 workflow 的步骤顺序做确定性断言），外加远端 `release-canary` 运行本身
- not in scope: 产品代码与 spec；`keyless` 被取消的排队/人工原因；把 `windows` 改成阻塞
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface (CI 接线与测试基建，无 spec delta)

## Routing

- class: contract
- single home: 本 change 目录（CI 步骤顺序没有对应的 spec requirement；`docs/engineering/dev-loop.md` 的推送层清单已描述该行为，本次不改它）
- discovery entry: `AGENTS.md` → Commands/`pnpm verify`；缺陷卡 `BUG-714`、`BUG-715`。
- earliest capture layer: `checks` lane 的 `tests/checks/release/canary-job-prerequisites.test.ts`。
