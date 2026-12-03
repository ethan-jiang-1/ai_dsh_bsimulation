---
status: 已结
opened: 2026-12-03
type: Task
review: agent
reviewed: 2026-12-03
reviewer: agent:owner
review_note: Added pack-source warning in doctor.mjs and remove-before-add recovery docs across manual, contract, and pack README; 39/39 doctor+setup tests pass.
---

# Issue: 本地 tarball 升级在旧 .tgz 删除后以 ENOENT 失败，手册与 doctor 未覆盖

> 来源：探索第二轮 C9（`runtime/explore/c9-r2-2026-12-02/`）。

## 问题与期望结果

按 `_dist/安装手册.md` §4.2 安装本地 tarball 后，`profiles/bizsim/package.json` 记录绝对路径 `file:...dsh-bizsim-pack-0.5.5.tgz`。当用户清理下载目录删掉旧 `.tgz` 后，`bsim doctor` 与 `dsh --dump-config` 均报 PASS；但按手册 §八 执行升级命令 `dsh plugin --profile bizsim add <new.tgz>` 时，DSH/pnpm 以 **exit 254** 失败：

```text
[ENOENT] ENOENT: no such file or directory, open '.../dsh-bizsim-pack-0.5.5.tgz'
dsh: plugin command failed; diagnostics: .../pnpm.log
```

实测恢复路径为先 `dsh plugin --profile bizsim remove dsh-bizsim-pack`（exit 0），再 `add <new.tgz>`（exit 0）。

期望结果：虽然直接触发点在 DSH/pnpm（`vendor/dsh` 只读），但 BizSim 拥有升级文档与 `bsim doctor` 诊断（见 `docs/distribution/contract.md` §What the distributor owns），应明确该场景的升级步骤与前置诊断提示。

## 当前情况

- `_dist/安装手册.md` §八已在 `6f7e610c`（`BUG-361..367`）补充“升级前保留旧 tarball 与 run 备份。”，但 `_dist/安装手册.md`、`docs/distribution/contract.md`、`packages/bizsim-pack/README.md` 仍未给出“旧本地 `.tgz` 已被删除时需先 `remove` 再 `add`”的恢复步骤。
- `bsim doctor` 未检查 `profiles/<profile>/package.json` 中 `file:` 指向的本地 `.tgz` 是否仍存在。
- 复现脚本：`runtime/explore/c9-r2-2026-12-02/repro/07-deleted-old-tarball-upgrade-fail.sh`；证据：`runtime/explore/c9-r2-2026-12-02/evidence/repro-07-deleted-old-tarball-upgrade-fail.sh.log`。

## 未决问题

1. 已裁定：保留“升级前保留旧 tarball”建议同时，补充“旧本地 `.tgz` 已删时先 `dsh plugin --profile <p> remove dsh-bizsim-pack` 再 `add <new.tgz>`”的恢复步骤；并由 `bsim doctor` 对缺失的 `file:`/`link:` tarball 源输出非阻断 `warning`（`pack-source`）与该恢复命令。

## 下一步

- [x] 通过 OpenSpec change `deleted-tarball-upgrade-recovery` 落地文档恢复指引、`doctor.mjs` `pack-source` 预警、`platform/deployment` spec 增量与 CLI 回归测试。

## 方案与取舍

- **选择：文档补恢复分支 + `bsim doctor` 提前 WARN 提示**。理由：运行时已安装进 `node_modules` 的 pack 仍能正常工作，因此 `doctor` 报 `warning` 不阻断使用，但在用户执行升级前给出明确恢复指令；同时在 `_dist/安装手册.md`、`docs/distribution/contract.md` 和 `packages/bizsim-pack/README.md` 说明 `remove` → `add` 恢复路径。
- **不选：将缺失旧 `.tgz` 判为 `doctor` error，或修改 `vendor/dsh`**。`vendor/dsh` 严格只读，且运行时不需要旧 `.tgz` 即可运行。

## 验收标准

- AC1：`_dist/安装手册.md` §八、`docs/distribution/contract.md` 与 `packages/bizsim-pack/README.md` 均明确写出旧本地 `.tgz` 被删除时先 `dsh plugin --profile <profile> remove dsh-bizsim-pack` 再 `add <new.tgz>` 的恢复命令。
- AC2：`bsim doctor` 在 profile `package.json` 的 `dependencies['dsh-bizsim-pack']` 指向不存在的本地 `file:`/`link:` 路径时输出 `WARN`（`pack-source`，含 `remove` 恢复提示）而不误判运行时 FAIL，当路径存在时输出 `PASS`（`tests/cli/doctor-checks.e2e.mjs`）。

## Change map
- change_count: 1
- changes: deleted-tarball-upgrade-recovery
- why_this_many: 单一能力 `platform/deployment`（`Doctor reports environment readiness and data inventory`）及配套分发/升级文档。
- not_split_because: `doctor` 前置预警与手册恢复指引共同解决同一“本地 tarball 已被删导致升级 ENOENT”缺口。
- landing_order: deleted-tarball-upgrade-recovery

## 落地关联

- change: `deleted-tarball-upgrade-recovery` (archived 2026-12-03)
- AC1: `_dist/安装手册.md` (§八) + `docs/distribution/contract.md` + `packages/bizsim-pack/README.md` (`dsh plugin --profile <p> remove dsh-bizsim-pack` then `add`)
- AC2: `tests/cli/doctor-checks.e2e.mjs` (`doctor warns with remove-before-add guidance when file: tarball dependency is missing on disk`)
