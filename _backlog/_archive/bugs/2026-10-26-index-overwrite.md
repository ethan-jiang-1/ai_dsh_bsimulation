# BUG-007: `bsim index` 会静默覆盖用户已有的 INDEX.md

> 严重级别: P2 | 发现: 2026-10-26 | 状态: 已修 
> 修复: none

## 症状

cases root 里已有一个用户文件 `INDEX.md` 时，`bsim index <root>` 不提示、直接覆盖。
如果同名是目录，则报 `EISDIR`；如果是指向别处的 symlink，写入会跟随 symlink。

## 根因

`bsim index` 无条件 `fs.writeFileSync(path.join(runsRoot, 'INDEX.md'))`，没有确认目标
是它自己生成的派生索引。

## 复现

```sh
mkdir -p /tmp/cases
printf 'my notes\n' > /tmp/cases/INDEX.md
bsim index /tmp/cases
cat /tmp/cases/INDEX.md   # 旧行为：被替换成 # Cases (derived)
```

## 修好判据

- 目标存在且不是普通文件（目录/symlink）时拒绝；
- 目标存在且不以 `# Cases (derived)` 开头时拒绝，并提示移动文件或换 root；
- 拒绝时原文件内容不变；
- 已生成的索引仍可重复刷新。

## 修复关联

- none (0-change direct edit, 2026-10-26):
  `scripts/bsim/commands/runs.mjs` 的 `index` 写前用 `lstat` + 派生 header 检查；
  `tests/cli/runs.test.mjs` 增加“不覆盖用户 INDEX.md”回归用例。
  修复落在 0.1.2 release candidate。
