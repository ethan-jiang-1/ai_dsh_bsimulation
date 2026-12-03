---
status: 推敲中
opened: 2026-12-03
type: Task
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

1. 升级手册是否统一推荐本地 tarball 升级先 `remove` 再 `add`，还是仅在旧文件缺失时给出排障分支？
2. `bsim doctor` 是否应检测缺失的 `file:` tarball 并给出 WARN + 恢复命令？

## 下一步

- [ ] 人工确认文档与 `doctor` 预警范围，决定拆 change 落地或直接更新分发手册。

## 方案与取舍

待分诊定夺。

## 验收标准

- 待 `待落地` 阶段补全 `AC1..ACn`。
