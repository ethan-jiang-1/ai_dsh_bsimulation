---
status: 已结
opened: 2026-12-03
type: Task
review: agent
reviewed: 2026-12-03
reviewer: agent:owner
review_note: Aligned setup.mjs --create ordering and setup-boundaries.e2e.mjs with platform/deployment/spec.md; 38/38 setup tests pass.
---

# Issue: bsim setup --create 在缺失 pack 时建目录的 spec 与测试直接矛盾

> 来源：探索第二轮 C9（`runtime/explore/c9-r2-2026-12-02/`）。

## 问题与期望结果

`openspec/specs/platform/deployment/spec.md` 与当前实现 + 回归测试之间存在**直接矛盾**：
- **Spec 要求**（`openspec/specs/platform/deployment/spec.md:11, 18-21`）："It SHALL NOT ... leave a created workspace on failure" / "WHEN the profile lacks `dsh-bizsim-pack` ... THEN setup exits non-zero naming the condition and writes no record or workspace"。
- **实际实现与现有测试**（`packages/bizsim-pack/scripts/bsim/commands/setup.mjs:159` + `tests/cli/setup-boundaries.e2e.mjs:24-36`）：在 profile/pack 检查（164–203 行）之前就调用 `assertWorkspace(candidate, { ..., create: true })` 创建了 workspace 目录，且 `setup-boundaries.e2e.mjs` 的测试 `an allowed --create creates the workspace before the profile check` 反向把"先建目录再失败"固化为预期。

实测在未装 `dsh-bizsim-pack` 的干净 `web` profile 上执行 `bsim setup --home <h> --profile bizsim --workspace <new-ws> --create --dsh <valid-dsh>`：`SETUP_EXIT=2`、`setup_json_exists=false`，但 **`workspace_exists=true`**。

## 当前情况

- 历史卡 `BUG-048` 仅修了受保护根目录、`BUG-150` 仅修了缺失 `dsh` 并在当时将 "profile 检查失败是否保留目录" 留给实现者；但后续 `deployment/spec.md` 明确写成了禁止遗留 workspace。
- 复现脚本：`runtime/explore/c9-r2-2026-12-02/repro/08-setup-create-missing-pack-residue.sh`；证据：`runtime/explore/c9-r2-2026-12-02/evidence/repro-08-setup-create-missing-pack-residue.sh.log`。

## 未决问题

1. 已裁定取 **方案 A**（以 `openspec/specs/platform/deployment/spec.md` 为准）：`bsim setup --create` 仅在全部 preflight（含 profile 与 `dsh-bizsim-pack` 校验）通过后创建 workspace 目录；失败时不得遗留新建的 workspace 目录。

## 下一步

- [x] 通过 OpenSpec change `setup-create-after-preflight` 对齐 `setup.mjs` 与 `tests/cli/setup-boundaries.e2e.mjs`。

## 落地关联

- change: `setup-create-after-preflight` (archived 2026-12-03)
- AC1: `tests/cli/setup-boundaries.e2e.mjs` (`a failed profile or missing-pack check leaves no created workspace`, `setup.mjs` defers `assertWorkspace(..., { create: true })` past pack/CLI/skill preflight)
- AC2: `tests/cli/setup-boundaries.e2e.mjs` + `tests/cli/setup.e2e.mjs` (`a refused --create leaves the protected root untouched`, 38/38 pass; `pnpm verify:fast`)

## 方案与取舍

- **选择：A（按 `deployment/spec.md` 推迟 `--create` 目录创建到 preflight 之后）**。理由：失败的 `setup` 在磁盘留下空项目目录违背 fail-before-write 语义，且 spec 本身已明确禁止；先用 `assertWorkspaceBoundary` 做只读边界校验，待 `ensureWebProfile`、pack、CLI 与 `SKILL.md` 全部通过后再 `assertWorkspace(..., { create: true })`，既不提前写目标目录，也保留受保护根目录拒写不碰 `home` 的既有不变量。
- **不选：B（放宽 `deployment/spec.md`）**。没有理由为迎合旧测试而把半成品空目录合法化。

## 验收标准

- AC1：`bsim setup --create` 在 profile 缺失 `dsh-bizsim-pack`（或其他 preflight 失败）时退出非零，且不创建也不遗留 `--workspace` 目录（`tests/cli/setup-boundaries.e2e.mjs` 负例与正例）。
- AC2：受保护根目录（`home`、`pack` 等）被拒绝时仍先于 `ensureDirectory(home)` 失败且不触碰 `home`；`tests/cli/setup-boundaries.e2e.mjs`、`tests/cli/setup.e2e.mjs` 与 `pnpm verify:fast` 通过。

## Change map
- change_count: 1
- changes: setup-create-after-preflight
- why_this_many: 单一能力 `platform/deployment` 内的契约对齐（现有 spec 已规定行为，只需代码与测试符合 spec）。
- not_split_because: `setup.mjs` 调整创建时机与 `setup-boundaries.e2e.mjs` 同步更新属于同一原子契约修复。
- landing_order: setup-create-after-preflight

## 落地关联

- change: `setup-create-after-preflight` (proposed)
