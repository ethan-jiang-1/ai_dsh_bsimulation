---
status: 已结
opened: 2026-12-31
type: Task
review: agent
reviewed: 2026-12-31
reviewer: subagent:final-closeout-review
review_note: Final review APPROVED. AC1: package.json/pnpm-lock.yaml; AC2: openspec/config.yaml; AC3: tests/checks/openspec/lifecycle-guards.test.ts; AC4: openspec/AGENTS.md; AC5: runtime/reports/verify/2026-12-31T08-38-51-780Z.json
---

# Issue: OpenSpec CLI 2.5 对齐：devDep bump + lifecycle 路由守卫

## 问题与期望结果

本机 PATH 上的 OpenSpec CLI 已是 2.5.0，`.agents/skills/` 也已按 2.5.0 刷新（`openspec-explore` 哈希 `4855701395ca`）；但仓库声明面仍钉在 2.1.1（`package.json` devDep `@fission-ai/openspec: "2.1.1"`）。由此产生三层问题：

1. **双 CLI 口径漂移**：门禁与 `openspec:new/archive` 走 `node_modules/.bin/openspec`（2.1.1），agent 侧写工件用 2.5.0 语义。当前树上两版校验结论碰巧一致（`validate --all --strict` 逐行相同），但口径没有机制保证；`cliVersionWarning` 因"一致地旧"而失效。
2. **fresh clone 分叉**：`.agents/` 被 gitignore，`openspec/AGENTS.md` 规定 fresh clone 跑 `openspec update` 重建技能——用 2.1.1 devDep 生成的是 2.1.1 形态技能，与本机已消化的 2.5.0 状态结构性分叉。
3. **绕过 wrapper 的路径没有确定性守卫**：裸 `openspec new change` 创建的 change 无 `x-schema-rev: 4`，门禁按 rev 1 处理，静默逃掉三组检查（`Checked rejected` 强制 `openspec.ts:527`、supersedes 双占守卫 `:334`、Delivery Record 删除项 `:1354`）；裸 `openspec archive` 会同步主 specs 但跳过卡片关闭/ledger/STATUS.md 机器，违反 no-second-tracker。R-049 已把"绕过 `pnpm openspec:new` / `openspec:archive`"列为 rejected，但没有执行机制在技能/裸路径上拦截。

期望：仓库全链路单一 CLI 版本 2.5.0；2.3.0 引入的 `lifecycle:` 钩子把"走 wrapper"变成所有创建/归档路径在动作发生时刻收到的指令（`mode: auto`，符合 zero-approval 原则）；`openspec/AGENTS.md` 注记 `openspec update --force` 会把它当 legacy artifact 删除的陷阱；守卫有先红后绿的 policy 测试。

## 当前情况

- 全部适配事实已由双版本对照实验确认（临时目录隔离，未动仓库文件）：
  - 内置 `schemas/spec-driven/schema.yaml` 2.1.1↔2.5.0 逐字节相同；bizsim schema 2.5.0 下 `schema validate` 通过、`apply.tracks: tasks.md` 正确投递 `trackingFiles`——**`openspec/schemas/bizsim` 零迁移**。
  - `operations.apply/archive.guidance` 在 2.5.0 仍正常投递（`operationGuidance` 字段实测存在），与 `lifecycle:` 并存不冲突。
  - 2.1.1 CLI 对 config.yaml 中未知顶层键 `lifecycle:` 完全容忍（`list`/`validate --all` 不报错）；2.5.0 对 hook 名写错 fail-closed（`validate --all` 报 `config/lifecycle` ERROR）。
  - 工具链子命令参数（`new change --schema`、`archive --yes --skip-specs`）在 2.5.0 不变。
  - `openspec update --dry-run --force` 唯一要清理的 legacy artifact 是被 git 跟踪的 `openspec/AGENTS.md`；无 `--force` 时 `asks: true` 不动它。
- 当前 `pnpm openspec:check` 红的 8 个错误全部来自进行中的 change `repo-harness-audit-closeout` 的未填占位符，与本 issue 无关。
- 本 issue 的调查在会话中完成，未开 research 线程；结论已定性，直接立卡。

## 未决问题

- 无。唯一的环境依赖是 npm registry 可达（`npm view @fission-ai/openspec` 已确认 latest = 2.5.0）。

## 下一步

1. 创建且只创建一个 change：`openspec-25-lifecycle-guards`（`skip_specs`，`--domain repo`）。
2. 先写 red：`tests/checks/openspec/lifecycle-guards.test.ts` 断言 devDep 版本、`lifecycle actions --json` 两个守卫、`instructions create/archive --json` 的 `lifecycle.before` 投递。
3. 实现：bump devDep + `pnpm install`；`openspec/config.yaml` 加 `lifecycle:` 两守卫；`openspec/AGENTS.md` 注记。
4. 绿后跑 `pnpm test:checks`、`pnpm openspec:check`（余留错误仅应为 `repo-harness-audit-closeout` 的既有项）、`pnpm verify:fast`。

<!-- 需要预研/调研/实验时先在 _backlog/research/ 开题；结论清楚后，把要做的事显式立成这张 issue，并双向链接。 -->

## 方案与取舍

<!-- 立卡/定性前先查相关域禁区与挂起条件：`pnpm openspec:rejected --domain <domain>` 与 `openspec/triggers.md`；记录命中/排查过的 `R-NNN` 或说明为何未命中。 -->

- 已核对 `openspec/rejected/repo.md`：**R-049** 明确 rejected "bypassing `pnpm openspec:new` / `openspec:archive`"——本卡是对该禁区的执行机制补齐，不是新规；R-047（单权威，不加平行 ledger——lifecycle 指令写在 config.yaml 单一住址）；R-051（verbs——测试放 `tests/checks/`，不改 checks/probes/tools 动词归属）；R-052（lane 语法——`tests/checks/**/*.test.ts`）；R-030（不碰 strictNullChecks 棘轮）。`openspec/triggers.md` 的 T-001..T-008 均为产品面，无命中。
- **选 `lifecycle:` 而非迁移 `operations:`**：`operations.*.guidance` 仍受支持且已在 apply/archive 投递；lifecycle 只做 operations 做不到的事（create 时刻守卫、archive 路由拦截），不迁移避免无收益 churn。守卫文案是"改道指令"不是实质指导，放 `mode: auto` 直接执行、无人工往返。
- **不改 `schemas/bizsim`**：上游 schema 契约面四个版本无新字段；模板无已知陷阱（无归档 checkbox、Purpose/MODIFIED-first/500 字符纪律已内嵌）；lifecycle 是 config 层能力，写进 schema instruction 会形成双源头。
- **不引入** presets / stores（单仓无需求）、`custom.*` 钩子（无第二消费者，违反 admission 纪律）。
- **不删 `openspec/AGENTS.md`**：它是被根 AGENTS.md 与 config.yaml 引用的本地生命周期权威（项目自有文档），upstream 的 legacy 判定不适用；只加"update 不加 `--force`"注记。

## OpenSpec 落点

- capability: none: skip_specs——纯仓库工具链/配置对齐，不改变任何外部可观察产品行为（`openspec/specs/` 五域均不涉及）
- 入口: `pnpm openspec:check`、`openspec lifecycle actions --json`、`openspec instructions create --json`
- 看到: devDep 2.5.0；两个守卫以 `mode: auto` 列出并在 create/archive instructions 中投递；版本告警为空
- 反例: 删掉 `lifecycle:` 块或改错 hook 名 → `lifecycle-guards.test.ts` 红 / `validate --all` 的 `config/lifecycle` 失败；devDep 回退 2.1.1 → 版本断言红
- 证据面: `tests/checks/openspec/lifecycle-guards.test.ts`（先红后绿）+ `pnpm test:checks` + `pnpm openspec:check` + `pnpm verify:fast`
- 明确不做: 不迁移/删除 `operations.*.guidance`；不改 `openspec/schemas/bizsim`；不引入 presets/stores/`custom.*` 钩子；不动 `checks/gates/openspec.ts` 的校验逻辑；不在本轮归档 `repo-harness-audit-closeout`

## 验收标准

- AC1: `package.json` devDep `@fission-ai/openspec` 为 `2.5.0`，lockfile 与 node_modules 同步，`cliVersionWarning` 为空（门禁不再报版本漂移）。
- AC2: `openspec lifecycle actions --json` 列出 `change.create.before` / `change.archive.before` 两个守卫（`mode: auto`）；`openspec validate --all` 含通过的 `config/lifecycle` 项。
- AC3: `tests/checks/openspec/lifecycle-guards.test.ts` 先红后绿：断言 devDep 版本、两个守卫存在、`instructions create/archive --json` 的 `lifecycle.before` 含对应守卫文案。
- AC4: `openspec/AGENTS.md` 记录 lifecycle 守卫的存在与 `openspec update --force` 的 legacy-artifact 陷阱（文件保留）。
- AC5: `pnpm test:checks`、`pnpm openspec:check`（余留错误仅 `repo-harness-audit-closeout` 既有项）、`pnpm verify:fast` 全部通过；Delivery Record 记录 2.1.1→2.5.0 同树校验结论一致的对照证据。

## Change map

- change_count: 1
- changes: openspec-25-lifecycle-guards
- why_this_many: 版本 bump、config 守卫、AGENTS.md 注记、守卫测试是同一契约家族（"OpenSpec 2.5 单一口径 + wrapper 路由强制"）的四件套，拆开任何一个都无法独立验证或独立落地
- not_split_because: 全部四件在同一个 `pnpm test:checks` + `pnpm openspec:check` 扫描里验证；无独立的 capability/landing/approval 边界
- landing_order: 单 change 一次落地

## 落地关联

- change: `openspec-25-lifecycle-guards` (archived 2026-12-31)
- review coordinates: AC1: `package.json`/`pnpm-lock.yaml`; AC2: `openspec/config.yaml`; AC3: `tests/checks/openspec/lifecycle-guards.test.ts`; AC4: `openspec/AGENTS.md`; AC5: `runtime/reports/verify/2026-12-31T08-38-51-780Z.json`
