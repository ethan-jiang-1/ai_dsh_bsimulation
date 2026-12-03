---
status: 推敲中
opened: 2026-12-03
type: Task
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

1. 权威契约取哪边：A）按 `deployment/spec.md` 将 `setup.mjs` 改为先过 profile/pack 检查再 `--create` 并同步更新 `setup-boundaries.e2e.mjs`；还是 B）修订 `deployment/spec.md` 放宽该条款？

## 下一步

- [ ] 由人裁定契约方向（A 或 B），随后走 OpenSpec change 对齐代码、测试与 spec。

## 方案与取舍

待分诊定夺。

## 验收标准

- 待 `待落地` 阶段补全 `AC1..ACn`。
