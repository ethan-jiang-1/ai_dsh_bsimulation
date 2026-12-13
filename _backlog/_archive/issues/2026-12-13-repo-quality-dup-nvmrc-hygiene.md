---
status: 已结
opened: 2026-12-13
type: Task
review: agent
reviewed: 2026-12-13
reviewer: subagent:1cf457e8-8ee0-434d-90e7-714e63da4089
review_note: APPROVED by independent subagent reviewer after verifying diff and checks; AC1: checks/gates/dup.ts + tests/checks/gates/lint-and-dup.test.ts (pnpm dup 0 clones); AC2: .nvmrc + docs/engineering/repo-hygiene.md#L150 + AGENTS.md#L32; AC3: checks/verify/{verify,typecheck}.ts --no-write + brief-not-ready.tsx briefFinalLinkProps + tests/checks/gates/static-shapes.test.ts; AC4: presets/lead/preset.patch.yml (5717B) + snapshots/surface/assembled.json + snapshots/session/lead-short/system-prompt.expected.md + docs/engineering/testing.md#L106 + runtime:status 0 orphans.
---

# Issue: Wire dup gate, fix 5 clones, add .nvmrc, --no-write verify, and preset headroom

## 问题与期望结果

只读体检暴露了以下可在本仓闭环消除的工程/文档/内环缺口：
1. `CHARTER.md` §15 与 `docs/engineering/code-discipline.md` 声称 `pnpm dup` 为结构守卫，但未接入 `checks/gates/`（`pnpm verify`）或 CI，且当前 `HEAD` 存在 5 处克隆（`static-shapes.ts`、`openspec.ts`、`pack.ts`、`brief-not-ready.tsx`）导致 `pnpm dup` 红灯。
2. 仓库缺少根 `.nvmrc`（尽管 `package.json#preinstall` 要求 `Node >=24.9.0` 并提示 `nvm use 24.23.0`），`AGENTS.md` 命令表未把 `nvm use` 置顶在 `pnpm bootstrap` 前。
3. `verify.ts` 与 `static-shapes.ts` 无 `--no-write` 只读模式，无法无副作用检查；`lead/preset.patch.yml` 字节余量仅剩 77 B（总 patch 余量 23 B）；`docs/engineering/testing.md` 对 Rung 5 已存在 `lead-bsim-init`（authored）的描述需更精确；`runtime/` 累积了 20 个未登记孤儿文件。

期望结果：消除 5 处克隆并将 `dup` 注册为 `GATE_LIST` 正式门禁（含红测试与 `gate-red-proofs.json`），补齐 `.nvmrc` 与冷启动引导，支持 `--no-write` 校验，扩充 `lead` 提示词余量并刷新 `snapshots/surface/assembled.json`，清理 `runtime/` 孤儿，全部门禁、测试、覆盖率与变异测试回到全绿。

## 当前情况

- `pnpm dup` 在 `HEAD` 报 5 处克隆并退出 1；
- 根部无 `.nvmrc`，默认 Node 22 壳执行 `pnpm lint` 直接退出 2；
- `lead.patchBytes` 为 6123 B（上限 6200 B），`totals.patchBytes` 为 16477 B（上限 16500 B）；
- `pnpm runtime:status` 显示 20 个 `ORPHAN`。

## 未决问题

- none（L4 `T-023` 人工走查与 live-recorded `T-027` 需外部人类/模型会话，不伪造；`T-030`/`T-032` 依赖上游 `vendor/dsh` 能力演进）。

## 下一步

落地单一 OpenSpec 维护变更 `2026-12-13-repo-quality-dup-nvmrc-hygiene`，经独立子代理复核后归档闭环。

## 方案与取舍

- 排查 `openspec/rejected/repo.md` 与 `openspec/triggers.md`：`R-030`..`R-058` 均未命中冲突；不放宽 `.jscpd.json` 阈值或添加 `jscpd:ignore` 逃逸（`static-shapes` 亦明令禁止），而是复用 `checks/gates/lib.ts#spawnCommandAsync`、抽取共享 helper 与 `<BriefFinalLink>` 组件真消重；将 `dup` 接入 `GATE_LIST` 与 `gate-red-proofs.json` 而非仅写进 prose。
- 根 `.nvmrc` 经用户授权（2026-12-13 明确指令弥补全部 GAP），同变更登记进 `docs/engineering/repo-hygiene.md#root-layout-registry`（`human:2026-12-13`）。
- 为 `verify.ts`、`typecheck.ts`、`static-shapes.ts`、`lint.ts` 增加 `--no-write` 只读旁路；在不改变任何契约语义和断言正则的前提下精简 `presets/lead/preset.patch.yml` 并重录 `snapshots/surface/assembled.json`。

## 验收标准

- AC1: `pnpm dup` 归零（0 clones，exit 0），且 `dup` 注册进 `checks/gates/index.ts`（`GATE_LIST` + `ASYNC_TWINS`）、`checks/quality/gate-red-proofs.json`、`checks/README.md`，并在 `tests/checks/gates/lint-and-dup.test.ts` 具备红灯反证。
- AC2: 根目录存在 `.nvmrc`（`24.23.0`）且 `docs/engineering/repo-hygiene.md` 已登记 `human:2026-12-13`，`AGENTS.md` 首屏命令置顶 `nvm use` 且保持在 100 非空行预算内。
- AC3: `pnpm verify -- --no-write` 与 `pnpm typecheck -- --no-write` 支持零写盘只读校验，且 `packages/bizsim-pack/src/client/decision/brief-not-ready.tsx` 消重后覆盖率达标。
- AC4: `presets/lead/preset.patch.yml` 打开安全字节余量，`snapshots/surface/assembled.json` 同步刷新且 `surface-source` / `presets.spec.ts` / `executive-language.spec.ts` / `surface.spec.ts` 全绿；`docs/engineering/testing.md` 准确区分 authored 与 live Rung 5；`runtime/` 孤儿清零；全量 `verify --strict-warnings`、`test:coverage`、`test:client:whole`、`test:mutants`、`openspec:check` 全绿。

## Change map

- change_count: 1
- changes: `2026-12-13-repo-quality-dup-nvmrc-hygiene`
- carried_by: none
- why_this_many: 单一维护收口变更，涵盖同一批门禁对齐、消重与冷启动/卫生改进，遵循 `skip_specs: true` + `--conforms-to`。
- not_split_because: 均属仓库质量与交付面一致性加固，可在同一原子提交内完成验证与独立审查。
- landing_order: `2026-12-13-repo-quality-dup-nvmrc-hygiene`

## 落地关联

- change: `2026-12-13-repo-quality-dup-nvmrc-hygiene` (archived 2026-12-13)
