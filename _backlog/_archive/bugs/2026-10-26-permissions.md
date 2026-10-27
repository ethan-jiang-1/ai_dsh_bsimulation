# BUG-009: setup/index 产生的 home 与索引对同机其他用户可读

> 严重级别: P1 | 发现: 2026-10-26 | 状态: 已修 
> 修复: none

## 症状

`bsim setup` 在 umask 022 下创建：

- home / cases root / workspace-documents 0755；
- `$DSH_HOME/bizsim/setup.json` 0644；
- `bsim index` 的 `INDEX.md` 0644，位于 0755 的 cases root。

`INDEX.md` 含 case 名和 question，同机其他用户可读；home 和 setup 元数据也可列举。
case 目录本身是 0700，`input/BP.md` 通常 0600，但索引绕过了这层边界。

## 根因

`setup`/`ensureWorkspaceDocuments`/`bsim index` 直接用默认 mode；没有为“新建的
私有部署目录/index”指定 0700/0600。

## 复现

```sh
umask 022
bsim setup --home /tmp/h --data /tmp/cases --from-tarball pack.tgz
bsim index /tmp/cases
stat -f '%Sp %N' /tmp/h /tmp/h/bizsim/setup.json /tmp/cases/INDEX.md
# 旧行为：0755 / 0644 / 0644
```

## 修好判据

- `setup` 新建的 home、data root、workspace-documents 为 0700；
- 新建的 `$DSH_HOME/bizsim` 为 0700，`setup.json` 为 0600；
- `bsim index` 写出的 `INDEX.md` 为 0600；
- 已存在的用户目录不被强行改 mode；
- POSIX 回归测试断言上述 mode。

## 修复关联

- none (0-change direct edit, 2026-10-26):
  `scripts/bsim/commands/setup.mjs`：`ensureDirectory` 支持 mode 并用于新 home/data；
  `workspace-documents` 与 `bizsim` 目录 0700，`setup.json` 0600；
  `scripts/bsim/commands/runs.mjs`：`INDEX.md` 0600；
  `tests/cli/setup.test.mjs`、`tests/cli/runs.test.mjs`、`tests/lib/permissions.test.mjs`
  增加 mode 断言。修复落在 0.1.2 release candidate。
