# BUG-006: setup/doctor 对损坏的部署元数据与路径输入不设防

> 严重级别: P1 | 发现: 2026-10-26 | 状态: 已修 
> 修复: none

## 症状

探索性测试发现同一类输入校验缺口：

- `setup.json` 是非法 JSON 时，`bsim doctor` 只打印原始 JSON parser 错误，不指出文件；
- `setup.json` 是合法 JSON 但字段类型错误时：`port: "abc"` 被报告为
  `PASS port: abc is free`；`casesRoot: 123`/`workspaceDocuments: 123` 走 fs 错误；
  `{"profile": 123}` 直接 `path` 类型异常；`{}` 被静默当作默认路径并 PASS；
- `--profile ../escape` 由 DSH 抛 stack trace，而不是 pack 先给出清晰错误；
- `--home`/`--data` 指向现有文件时，暴露原始 `EEXIST ... mkdir`。

## 根因

`readSetup()` 只做 `JSON.parse`，没有 schema/字段校验；`doctor` 对缺失字段回退到
默认路径，导致损坏记录被误判为 PASS。`profileDir()` 不做 profile 名边界检查，
依赖 DSH 的二次校验。`setup` 直接 `mkdirSync`，没有区分“已存在文件”。

## 复现

```sh
bsim setup --home /tmp/h --data /tmp/cases --from-tarball pack.tgz
printf '{"port":"abc"}\n' > /tmp/h/bizsim/setup.json
bsim doctor --home /tmp/h --profile bizsim
# 旧行为：PASS port: abc is free；doctor PASS

bsim setup --profile ../escape --home /tmp/h2 --data /tmp/c2 --from-tarball pack.tgz
# 旧行为：DSH stack trace

bsim setup --home /tmp/home-file --data /tmp/cases
# 旧行为：EEXIST ... mkdir
```

## 修好判据

- 非法/不完整/错误类型的 `setup.json` 以非零退出，stderr 含
  `invalid setup.json` 和具体字段；
- `port` 必须是 1–65535 的整数；`{}` 不再 PASS；
- 非法 profile 名在 pack 层以 `invalid profile name` 拒绝，不进入 DSH；
- `--home`/`--data` 指向文件时给出 `not a directory`，不暴露 `EEXIST`；
- 回归测试覆盖以上输入。

## 修复关联

- none (0-change direct edit, 2026-10-26):
  `scripts/bsim/env.mjs`：`readSetup` schema/字段校验、`profileDir` 名字边界；
  `scripts/bsim/commands/setup.mjs`：`ensureDirectory` 区分文件/目录；
  `tests/cli/setup.test.mjs`：corrupt/incomplete/port/profile/file-path 五组用例。
  修复落在 0.1.2 release candidate。
