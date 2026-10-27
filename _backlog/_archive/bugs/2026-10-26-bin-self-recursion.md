# BUG-010: case 的 `bin` 在 PATH 上时 `bin/bsim` 递归调用自身

> 严重级别: P2 | 发现: 2026-10-26 | 状态: 已修 
> 修复: none

## 症状

用户把 case 的 `bin` 目录加入 `PATH`（很常见的本地便捷做法）后：

```sh
PATH="$PWD/bin:$PATH" ./bin/bsim status .
```

不会返回，而是不断 `exec bsim` 自己；命令超时/占满一个核。

## 根因

shell wrapper 先 `command -v bsim`，命中 case 自己的 `bin/bsim`，再 `exec bsim`，
形成无界递归。`bin/bsim.mjs` 的 Node 分支排除了 `here`，但 shell 入口没有。

## 复现

```sh
bsim init /tmp/case --bp sample.md --type quick_review
PATH="/tmp/case/bin:$PATH" /tmp/case/bin/bsim status /tmp/case
# 旧行为：不会返回
```

## 修好判据

- shell 入口逐项扫描 PATH，跳过自身路径，然后执行下一个 `bsim`；
- 没有下一个 `bsim` 时干净地报 “no pack found” 并 exit 127；
- 回归测试覆盖“case bin 在 PATH 首位 + 后面有外部 bsim”；
- Node 入口保持相同的 skip-self 行为。

## 修复关联

- none (0-change direct edit, 2026-10-26):
  `src/lib/init.mjs` 的 sh wrapper 改为遍历 PATH、解析绝对路径、跳过 `self`；
  `tests/lib/portability.test.mjs` 增加 self-recursion 回归用例。
  修复落在 0.1.2 release candidate。
