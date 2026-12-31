# Proposal: openspec-25-lifecycle-guards

## Why

本机 PATH CLI 与 `.agents/skills/` 已是 OpenSpec 2.5.0（`openspec-explore` 哈希 `4855701395ca` = 2.5.0 形态；`openspec update --dry-run` 计划为空），仓库声明面仍钉 2.1.1（`package.json` devDep）。`resolveCli` 让门禁与 `openspec:new/archive` 走 `node_modules/.bin/openspec`（2.1.1），agent 侧却按 2.5.0 语义写工件：两套口径当前碰巧一致（同树 `validate --all --strict` 输出逐行相同），但没有机制保证；`cliVersionWarning` 因双侧一致地旧而失效。fresh clone 依 `openspec/AGENTS.md` 跑 `openspec update` 重建技能（`.agents/` gitignored），用 2.1.1 devDep 生成 2.1.1 形态技能，与本机已消化的 2.5.0 状态结构性分叉。

同时，绕过 wrapper 的路径只有 prompt-time 规则：上游 propose/new 技能与裸 `openspec new change` 创建的 change 无 `x-schema-rev: 4`，门禁按 rev 1 静默逃掉三组检查（`Checked rejected` 强制 `openspec.ts:527`、supersedes 双占守卫 `:334`、Delivery Record 删除项 `:1354`），且卡片绑定与 `--conforms-to` 全部缺失；裸 `openspec archive` 会同步主 specs 却跳过卡片关闭/ledger/STATUS 机器，违反 no-second-tracker。R-049 已把"绕过 `pnpm openspec:new` / `openspec:archive`"列为 rejected，但尚无在动作时刻投递的执行机制。2.3.0 引入的 `lifecycle:` 钩子正好补位。触发：[2026-12-31-openspec-25-lifecycle-guards](../../../_backlog/issues/2026-12-31-openspec-25-lifecycle-guards.md)。

## 可观察断言

- 入口: `pnpm openspec:check`；`openspec lifecycle actions --json`；`openspec instructions create --json` / `openspec instructions archive --json`
- 看到: devDep 与 node_modules CLI 同为 2.5.0、版本告警为空；`lifecycle actions` 列出 `change.create.before` / `change.archive.before` 两守卫（`mode: auto`）；`instructions create/archive` 的 `lifecycle.before` 投递对应守卫文案
- 反例: 删 `lifecycle:` 块或写错 hook 名 → `lifecycle-guards.test.ts` 红、`validate --all` 的 `config/lifecycle` 失败；devDep 回退 2.1.1 → 版本断言红

## What Changes

- `package.json` devDep `@fission-ai/openspec` 2.1.1 → 2.5.0（lockfile + node_modules 同步）：门禁、wrapper、fresh-clone `openspec update` 全链路单一口径。
- `openspec/config.yaml` 增 `lifecycle:`：`route-create-via-wrapper`（`change.create.before`）与 `route-archive-via-wrapper`（`change.archive.before`），`mode: auto`——把"创建/归档只走 `pnpm openspec:new` / `pnpm openspec:archive`（或 `pnpm closeout -- --apply`）；不裸跑 `openspec new change` / `openspec archive`；不手写 `.openspec.yaml`"投递到所有上游技能与裸 CLI 路径。
- `openspec/AGENTS.md` 增注记：lifecycle 守卫的存在，及 `openspec update --force` 会把该文件当 legacy artifact 删除的陷阱（文件保留）。
- 新增 `tests/checks/openspec/lifecycle-guards.test.ts`（policy lane，先红后绿）：断言 devDep/CLI 版本一致且为 2.5.0、两守卫存在且 `mode: auto`、`instructions create/archive` 投递守卫。
- 明确不做：不迁移/删除 `operations.apply/archive.guidance`（2.5.0 仍支持、照常投递）；不改 `openspec/schemas/bizsim`（上游 schema 契约面 2.1.1↔2.5.0 逐字节相同，`apply.tracks` 已对接 `trackingFiles`）；不引入 presets/stores/`custom.*` 钩子；不改 `checks/gates/openspec.ts` 校验逻辑；不在本轮归档 `repo-harness-audit-closeout`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `package.json`、`pnpm-lock.yaml`、`openspec/config.yaml`、`openspec/AGENTS.md`、`tests/checks/openspec/lifecycle-guards.test.ts`
- Compatibility: `operations.*.guidance` 投递不变（2.5.0 实测 `operationGuidance` 正常返回，与 `lifecycle` 字段并存）；wrapper 的 CLI 子命令参数不变（`new change --schema` / `archive --yes --skip-specs` 在 2.5.0 同形）；2.1.1 CLI 对 config.yaml 未知顶层键 `lifecycle:` 容忍（bump 前加配置不破门禁）；CLI 原生 `new change`/`archive` 从不执行钩子，wrapper 路径不会双触发
- Acceptance: `pnpm test:checks`（新套件先红后绿）、`pnpm openspec:check`（本 change 零新增错误；余留错误仅 `repo-harness-audit-closeout` 既有项）、`pnpm verify:fast`

## Decomposition

- source_issue: 2026-12-31-openspec-25-lifecycle-guards
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: 版本 bump、config 守卫、AGENTS.md 注记、守卫测试是同一契约家族（"OpenSpec 2.5 单一口径 + wrapper 路由强制"）的四件套，拆开任何一个都无法独立验证或独立落地
- not_split_because: 四件在同一个 `pnpm test:checks` + `pnpm openspec:check` 扫描里验证；无独立 capability/landing/approval 边界
- landing_order: 单 change 一次落地

## Change Focus

- primary owner: `openspec/config.yaml`（lifecycle 守卫）+ `package.json`（devDep 口径）
- seam: tooling
- bounded question: 如何让"走 wrapper"成为所有创建/归档路径在动作时刻收到的指令，而不新增门禁代码、不产生第二个权威源
- adjacent contracts: `checks/gates/openspec.ts`（rev 门控只读取、不修改）、`openspec/AGENTS.md`（fresh-clone bootstrap 说明）、`checks/gates/openspec.ts#cliVersionWarning`（bump 后恢复告警语义）
- evidence seam: `tests/checks/openspec/lifecycle-guards.test.ts`
- not in scope: 见 What Changes 明确不做
- triggered policies: R-049（本 change 是其执行机制补齐）；zero-approval runtime（`mode: auto`，无人工往返）

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/config.yaml`（lifecycle 归 config 单一住址；版本口径归 `package.json`；守卫断言归 `tests/checks/`）
- discovery entry: `openspec/AGENTS.md` skills 行 + 本 change
- earliest capture layer: config（prompt-time 投递）+ policy test（deterministic 守卫）
