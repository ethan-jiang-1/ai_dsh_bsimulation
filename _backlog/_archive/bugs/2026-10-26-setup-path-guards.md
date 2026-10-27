# BUG-002: bsim setup 的路径边界可被符号链接绕过，缺失 --home 值会写入 ./true

> 严重级别: P1 | 发现: 2026-10-26 | 状态: 已修 
> 修复: none

## 症状

两个同属 `bsim setup` 输入校验的边界问题：

1. 在 macOS 上，pack 解包在 `/tmp/...` 时，`packRoot()` 解析成
   `/private/tmp/...`；`--home /tmp/.../package/inside` 或
   `--data /tmp/.../package/cases` 没有被识别为“pack 内”，`setup` 会把 profile 或
   case root 写进 pack 目录，违反“pack 目录只读 / case 数据在 pack 外”的契约。
2. `bsim setup --home --data /tmp/cases ...`（漏掉 home 值）把 `--home` 解析成布尔
   `true`，`String(true)` 后写入当前目录下的 `true/`，并成功退出。

## 根因

- `inside(parent, child)` 用 `path.resolve` 比较路径，没有先解析符号链接；
  `packRoot()` 与用户传入的 `/tmp` 拼写不同，containment 判断失效。
- `resolveHome(flags)` 直接 `String(flags.home)`，没有拒绝布尔值/空值。

## 复现

```sh
# 1. 符号链接绕过
# pack 解包在 /tmp/.../package，目标写成同一条 /tmp 路径
node package/scripts/bsim/cli.mjs setup --home /tmp/.../package/inside --data /tmp/cases
# 旧行为：exit 0，profile 写进 pack

# 2. 缺失 --home 值
cd /tmp/empty
node <pack>/scripts/bsim/cli.mjs setup --home --data /tmp/cases
# 旧行为：exit 0，创建 ./true/ 并写入 setup.json
```

## 修好判据

- 目标路径与 pack root 使用不同符号链接拼写时，`setup` 仍以非零退出并说明
  “inside the pack”；
- `--home` 缺值/空串时 exit 2，且不创建任何目录；
- 单元测试覆盖 `inside()` 的符号链接、`resolveHome({ home: true })` 与空串；
- CLI 测试覆盖 `--home` 指向 pack 的符号链接路径。

## 修复关联

- none (0-change direct edit, 2026-10-26):
  `packages/bizsim-pack/scripts/bsim/env.mjs` 增加 canonical path 比较与 `--home` 值校验；
  `tests/cli/setup.test.mjs` 增加回归测试。修复落在工作树 `0.1.1`（未提交、未打 tag）。
